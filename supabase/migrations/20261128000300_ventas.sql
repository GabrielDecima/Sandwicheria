-- Cajas y ventas: precios, descuentos, clientes e idempotencia.
-- Nadie escribe directo: solo las funciones security definer.
-- Códigos adicionales usados acá: MEDIO_PAGO_INVALIDO, DESCUENTO_INVALIDO.

create table cajas (
  id uuid primary key default gen_random_uuid(),
  abierta_por uuid not null default auth.uid() references perfiles(id),
  abierta_en timestamptz not null default now(),
  efectivo_inicial numeric(12,2) not null check (efectivo_inicial >= 0),
  cerrada_por uuid null references perfiles(id),
  cerrada_en timestamptz null,
  efectivo_contado numeric(12,2) null,
  resumen_cierre jsonb null,
  modificada_post_cierre boolean not null default false
);
-- Una sola caja abierta a la vez
create unique index cajas_una_abierta_uq on cajas ((true)) where cerrada_en is null;

create table ventas (
  id uuid primary key default gen_random_uuid(),
  numero bigint generated always as identity unique,
  caja_id uuid not null references cajas(id),
  client_uuid uuid unique not null,
  usuario_id uuid default auth.uid() references perfiles(id),
  cliente_id uuid null references clientes(id),
  medio_pago_id uuid not null references medios_pago(id),
  subtotal numeric(12,2) not null default 0,
  descuento_tipo text null check (descuento_tipo in ('cupon','excepcional')),
  cupon_id uuid null references cupones(id),
  descuento_modo text null check (descuento_modo in ('porcentaje','monto')),
  descuento_valor numeric(12,2) null,
  descuento_monto numeric(12,2) not null default 0,
  descuento_motivo text null,
  total numeric(12,2) not null default 0,
  paga_con numeric(12,2) null,
  estado text not null default 'registrada' check (estado in ('registrada','anulada')),
  editada boolean not null default false,
  creado_en timestamptz not null default now(),
  anulada_por uuid null references perfiles(id),
  anulada_en timestamptz null,
  motivo_anulacion text null
);
create index ventas_caja_idx on ventas (caja_id);
create index ventas_creado_en_idx on ventas (creado_en);

create table venta_lineas (
  id uuid primary key default gen_random_uuid(),
  venta_id uuid not null references ventas(id),
  producto_id uuid not null references productos(id),
  cantidad int not null check (cantidad > 0),
  precio_unitario numeric(12,2) not null,
  extras_unitario numeric(12,2) not null default 0,
  subtotal numeric(12,2) not null
);
create index venta_lineas_venta_idx on venta_lineas (venta_id);

create table venta_linea_mods (
  id uuid primary key default gen_random_uuid(),
  linea_id uuid not null references venta_lineas(id),
  producto_id uuid not null references productos(id),
  tipo text not null check (tipo in ('quitar','extra')),
  insumo_id uuid null references insumos(id),
  extra_id uuid null references extras(id),
  cantidad int not null default 1 check (cantidad > 0),
  precio numeric(12,2) not null default 0
);
create index venta_linea_mods_linea_idx on venta_linea_mods (linea_id);

alter table cajas enable row level security;
alter table ventas enable row level security;
alter table venta_lineas enable row level security;
alter table venta_linea_mods enable row level security;

revoke all on cajas, ventas, venta_lineas, venta_linea_mods from anon, authenticated;

create policy cajas_select on cajas for select to authenticated using (rol_actual() is not null);
create policy ventas_select on ventas for select to authenticated using (rol_actual() is not null);
create policy venta_lineas_select on venta_lineas for select to authenticated using (rol_actual() is not null);
create policy venta_linea_mods_select on venta_linea_mods for select to authenticated using (rol_actual() is not null);
grant select on cajas, ventas, venta_lineas, venta_linea_mods to authenticated;

-- Nombre de un perfil (perfiles solo los lee el propio usuario o el encargado)
create function nombre_perfil(p_id uuid) returns text
language sql stable security definer set search_path = public as $$
  select nombre from perfiles where id = p_id and rol_actual() is not null
$$;

create view caja_actual with (security_invoker = true) as
select c.id, c.abierta_por, nombre_perfil(c.abierta_por) as abierta_por_nombre,
       c.abierta_en, c.efectivo_inicial
from cajas c
where c.cerrada_en is null;
grant select on caja_actual to authenticated;

create function abrir_caja(p_efectivo_inicial numeric) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if rol_actual() is null then raise exception 'NO_AUTORIZADO'; end if;
  if p_efectivo_inicial is null or p_efectivo_inicial < 0 then raise exception 'CANTIDAD_INVALIDA'; end if;
  if exists (select 1 from cajas where cerrada_en is null) then raise exception 'CAJA_YA_ABIERTA'; end if;
  begin
    insert into cajas(efectivo_inicial) values (p_efectivo_inicial) returning id into v_id;
  exception when unique_violation then
    raise exception 'CAJA_YA_ABIERTA';
  end;
  return v_id;
end $$;

-- Cupón vigente por código (sin distinguir mayúsculas). Interno: lo usan validar_cupon y calcular_descuento.
create function cupon_vigente(p_codigo text) returns cupones
language plpgsql stable security definer set search_path = public as $$
declare v cupones;
begin
  select * into v from cupones where lower(codigo) = lower(btrim(coalesce(p_codigo, ''))) and activo;
  if not found then raise exception 'CUPON_INVALIDO'; end if;
  if v.vence_el is not null
     and v.vence_el < (now() at time zone 'America/Argentina/Buenos_Aires')::date then
    raise exception 'CUPON_VENCIDO';
  end if;
  return v;
end $$;

create function validar_cupon(p_codigo text)
returns table(id uuid, codigo text, tipo text, valor numeric)
language plpgsql security definer set search_path = public as $$
declare v cupones;
begin
  if rol_actual() is null then raise exception 'NO_AUTORIZADO'; end if;
  v := cupon_vigente(p_codigo);
  return query select v.id, v.codigo, v.tipo, v.valor;
end $$;

-- Descuento sobre un subtotal: valida el payload y calcula el monto. Reutilizable (registrar/editar venta).
create function calcular_descuento(
  p_subtotal numeric, p_descuento jsonb,
  out o_tipo text, out o_cupon_id uuid, out o_modo text,
  out o_valor numeric, out o_monto numeric, out o_motivo text)
language plpgsql security definer set search_path = public as $$
declare v_cupon cupones; v_bruto numeric;
begin
  o_monto := 0;
  if p_descuento is null or jsonb_typeof(p_descuento) = 'null' then return; end if;
  o_tipo := p_descuento->>'tipo';
  if o_tipo = 'cupon' then
    v_cupon := cupon_vigente(p_descuento->>'codigo');
    if v_cupon.tipo is null or v_cupon.valor is null then raise exception 'CUPON_INVALIDO'; end if;
    o_cupon_id := v_cupon.id; o_modo := v_cupon.tipo; o_valor := v_cupon.valor;
  elsif o_tipo = 'excepcional' then
    o_motivo := nullif(btrim(coalesce(p_descuento->>'motivo', '')), '');
    if o_motivo is null then raise exception 'MOTIVO_REQUERIDO'; end if;
    o_modo := p_descuento->>'modo';
    o_valor := (p_descuento->>'valor')::numeric;
    if o_modo is null or o_modo not in ('porcentaje','monto') or o_valor is null or o_valor <= 0
       or (o_modo = 'porcentaje' and o_valor > 100) then
      raise exception 'DESCUENTO_INVALIDO';
    end if;
  else
    raise exception 'DESCUENTO_INVALIDO';
  end if;
  v_bruto := case o_modo when 'porcentaje' then round(p_subtotal * o_valor / 100, 2) else o_valor end;
  o_monto := least(v_bruto, p_subtotal);
end $$;

-- Cliente por teléfono (solo dígitos) o por nombre. Devuelve null si no hay datos.
create function resolver_cliente(p_cliente jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_tel text; v_nombre text; v_id uuid;
begin
  if p_cliente is null or jsonb_typeof(p_cliente) <> 'object' then return null; end if;
  v_tel := nullif(regexp_replace(coalesce(p_cliente->>'telefono', ''), '\D', '', 'g'), '');
  v_nombre := nullif(btrim(coalesce(p_cliente->>'nombre', '')), '');
  if v_tel is not null then
    insert into clientes(nombre, telefono) values (v_nombre, v_tel)
    on conflict (telefono) do update set nombre = coalesce(excluded.nombre, clientes.nombre)
    returning id into v_id;
    return v_id;
  elsif v_nombre is not null then
    insert into clientes(nombre) values (v_nombre) returning id into v_id;
    return v_id;
  end if;
  return null;
end $$;

create function buscar_cliente(p_telefono text)
returns table(id uuid, nombre text)
language plpgsql stable security definer set search_path = public as $$
declare v_tel text := nullif(regexp_replace(coalesce(p_telefono, ''), '\D', '', 'g'), '');
begin
  if rol_actual() is null then raise exception 'NO_AUTORIZADO'; end if;
  if v_tel is null then return; end if;
  return query select c.id, c.nombre from clientes c where c.telefono = v_tel;
end $$;

-- Valida y guarda las líneas (con sus mods) de una venta ya creada; devuelve el subtotal.
-- Interno: no se otorga a authenticated. Lo reutiliza editar_venta (Task 7).
create function guardar_lineas_venta(p_venta_id uuid, p_lineas jsonb) returns numeric
language plpgsql security definer set search_path = public as $$
declare
  v_linea jsonb; v_mod jsonb;
  v_producto productos; v_linea_id uuid; v_cantidad int;
  v_mod_producto uuid; v_tipo text; v_insumo uuid; v_extra_id uuid; v_extra extras; v_cant_mod int;
  v_extras_unit numeric; v_subtotal numeric := 0;
begin
  if p_lineas is null or jsonb_typeof(p_lineas) <> 'array' or jsonb_array_length(p_lineas) = 0 then
    raise exception 'PEDIDO_VACIO';
  end if;
  for v_linea in select * from jsonb_array_elements(p_lineas) loop
    select * into v_producto from productos where id = (v_linea->>'producto_id')::uuid;
    if not found or not v_producto.activo then raise exception 'PRODUCTO_INACTIVO'; end if;
    v_cantidad := (v_linea->>'cantidad')::int;
    if v_cantidad is null or v_cantidad <= 0 then raise exception 'CANTIDAD_INVALIDA'; end if;

    insert into venta_lineas(venta_id, producto_id, cantidad, precio_unitario, extras_unitario, subtotal)
    values (p_venta_id, v_producto.id, v_cantidad, v_producto.precio, 0, 0)
    returning id into v_linea_id;

    for v_mod in select * from jsonb_array_elements(coalesce(v_linea->'mods', '[]'::jsonb)) loop
      v_mod_producto := (v_mod->>'producto_id')::uuid;
      v_tipo := v_mod->>'tipo';
      if v_mod_producto is null
         or not (v_mod_producto = v_producto.id
                 or exists (select 1 from combo_componentes
                            where combo_id = v_producto.id and producto_id = v_mod_producto)) then
        raise exception 'MOD_INVALIDA';
      end if;
      if v_tipo = 'quitar' then
        v_insumo := (v_mod->>'insumo_id')::uuid;
        if not exists (select 1 from receta_items
                       where producto_id = v_mod_producto and insumo_id = v_insumo and removible) then
          raise exception 'MOD_INVALIDA';
        end if;
        insert into venta_linea_mods(linea_id, producto_id, tipo, insumo_id)
        values (v_linea_id, v_mod_producto, 'quitar', v_insumo);
      elsif v_tipo = 'extra' then
        v_extra_id := (v_mod->>'extra_id')::uuid;
        v_cant_mod := coalesce((v_mod->>'cantidad')::int, 1);
        select e.* into v_extra from extras e
        join producto_extras pe on pe.extra_id = e.id and pe.producto_id = v_mod_producto
        where e.id = v_extra_id and e.activo;
        if not found or v_cant_mod <= 0 then raise exception 'MOD_INVALIDA'; end if;
        insert into venta_linea_mods(linea_id, producto_id, tipo, extra_id, cantidad, precio)
        values (v_linea_id, v_mod_producto, 'extra', v_extra_id, v_cant_mod, v_extra.precio);
      else
        raise exception 'MOD_INVALIDA';
      end if;
    end loop;

    select coalesce(sum(precio * cantidad), 0) into v_extras_unit
    from venta_linea_mods where linea_id = v_linea_id and tipo = 'extra';
    update venta_lineas
    set extras_unitario = v_extras_unit,
        subtotal = (precio_unitario + v_extras_unit) * cantidad
    where id = v_linea_id;
    v_subtotal := v_subtotal + (v_producto.precio + v_extras_unit) * v_cantidad;
  end loop;
  return v_subtotal;
end $$;

create function registrar_venta(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_client_uuid uuid := (p->>'client_uuid')::uuid;
  v_existente ventas; v_caja uuid; v_medio medios_pago;
  v_venta_id uuid; v_numero bigint; v_subtotal numeric; v_total numeric;
  v_paga_con numeric := (p->>'paga_con')::numeric;
  d record;
begin
  if rol_actual() is null then raise exception 'NO_AUTORIZADO'; end if;

  -- Idempotencia: misma venta si el client_uuid ya existe
  select * into v_existente from ventas where client_uuid = v_client_uuid;
  if found then
    return jsonb_build_object('id', v_existente.id, 'numero', v_existente.numero, 'total', v_existente.total);
  end if;

  select id into v_caja from cajas where cerrada_en is null;
  if v_caja is null then raise exception 'SIN_CAJA_ABIERTA'; end if;
  select * into v_medio from medios_pago where id = (p->>'medio_pago_id')::uuid and activo;
  if not found then raise exception 'MEDIO_PAGO_INVALIDO'; end if;

  begin
    insert into ventas(caja_id, client_uuid, cliente_id, medio_pago_id, paga_con)
    values (v_caja, v_client_uuid, resolver_cliente(p->'cliente'), v_medio.id, v_paga_con)
    returning id, numero into v_venta_id, v_numero;
  exception when unique_violation then
    select * into v_existente from ventas where client_uuid = v_client_uuid;
    return jsonb_build_object('id', v_existente.id, 'numero', v_existente.numero, 'total', v_existente.total);
  end;

  v_subtotal := guardar_lineas_venta(v_venta_id, p->'lineas');
  select * into d from calcular_descuento(v_subtotal, p->'descuento');
  v_total := v_subtotal - d.o_monto;

  if p->>'total_esperado' is not null and v_total <> (p->>'total_esperado')::numeric then
    raise exception 'TOTAL_CAMBIO';
  end if;
  if v_medio.es_efectivo and v_paga_con is not null and v_paga_con < v_total then
    raise exception 'PAGO_INSUFICIENTE';
  end if;

  update ventas
  set subtotal = v_subtotal, total = v_total,
      descuento_tipo = d.o_tipo, cupon_id = d.o_cupon_id, descuento_modo = d.o_modo,
      descuento_valor = d.o_valor, descuento_monto = d.o_monto, descuento_motivo = d.o_motivo
  where id = v_venta_id;

  -- Task 5: acá se descuenta el stock (llamada a la función de stock tras guardar las líneas).

  return jsonb_build_object('id', v_venta_id, 'numero', v_numero, 'total', v_total);
end $$;

-- Permisos de ejecución: por defecto Supabase otorga execute a anon/authenticated.
revoke execute on function nombre_perfil(uuid), abrir_caja(numeric), cupon_vigente(text),
  validar_cupon(text), calcular_descuento(numeric, jsonb), resolver_cliente(jsonb),
  buscar_cliente(text), guardar_lineas_venta(uuid, jsonb), registrar_venta(jsonb)
  from public, anon, authenticated;
grant execute on function nombre_perfil(uuid), abrir_caja(numeric), validar_cupon(text),
  buscar_cliente(text), registrar_venta(jsonb) to authenticated;
