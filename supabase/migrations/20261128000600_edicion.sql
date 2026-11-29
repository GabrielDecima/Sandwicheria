-- Edición y anulación de ventas con auditoría.
-- Códigos adicionales usados acá: VENTA_ANULADA, VENTA_NO_ENCONTRADA.

create table auditoria (
  id uuid primary key default gen_random_uuid(),
  tabla text not null,
  registro_id uuid not null,
  accion text not null check (accion in ('editar','anular')),
  usuario_id uuid default auth.uid() references perfiles(id),
  antes jsonb null,
  despues jsonb null,
  creado_en timestamptz not null default now()
);
create index auditoria_registro_idx on auditoria (tabla, registro_id);

alter table auditoria enable row level security;
revoke all on auditoria from anon, authenticated;
create policy auditoria_select on auditoria for select to authenticated using (es_encargado());
grant select on auditoria to authenticated;

-- La venta con sus líneas (y mods) y los nombres de producto, insumo y extra.
create function venta_detalle(p_venta_id uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_resultado jsonb;
begin
  if rol_actual() is null then raise exception 'NO_AUTORIZADO'; end if;
  select to_jsonb(v) || jsonb_build_object(
    'cliente_nombre', (select c.nombre from clientes c where c.id = v.cliente_id),
    'medio_pago_nombre', (select m.nombre from medios_pago m where m.id = v.medio_pago_id),
    'lineas', coalesce((
      select jsonb_agg(to_jsonb(l) || jsonb_build_object(
        'producto_nombre', p.nombre,
        'mods', coalesce((
          select jsonb_agg(to_jsonb(m) || jsonb_build_object(
            'producto_nombre', pm.nombre, 'insumo_nombre', i.nombre, 'extra_nombre', e.nombre)
            order by m.id)
          from venta_linea_mods m
          join productos pm on pm.id = m.producto_id
          left join insumos i on i.id = m.insumo_id
          left join extras e on e.id = m.extra_id
          where m.linea_id = l.id), '[]'::jsonb))
        order by l.id)
      from venta_lineas l join productos p on p.id = l.producto_id
      where l.venta_id = v.id), '[]'::jsonb))
  into v_resultado
  from ventas v where v.id = p_venta_id;
  if v_resultado is null then raise exception 'VENTA_NO_ENCONTRADA'; end if;
  return v_resultado;
end $$;

-- Medio de pago activo del payload. Interno: lo usan registrar_venta y editar_venta.
create function validar_medio_pago(p jsonb) returns medios_pago
language plpgsql stable security definer set search_path = public as $$
declare v_medio medios_pago;
begin
  select * into v_medio from medios_pago where id = (p->>'medio_pago_id')::uuid and activo;
  if not found then raise exception 'MEDIO_PAGO_INVALIDO'; end if;
  return v_medio;
end $$;

-- Guarda líneas, calcula descuento y total, valida total esperado y pago, y deja la venta calculada.
-- Interno: lo usan registrar_venta y editar_venta. Devuelve el total.
create function calcular_y_guardar_venta(p_venta_id uuid, p jsonb, p_medio medios_pago) returns numeric
language plpgsql security definer set search_path = public as $$
declare
  v_subtotal numeric; v_total numeric;
  v_paga_con numeric := (p->>'paga_con')::numeric;
  d record;
begin
  v_subtotal := guardar_lineas_venta(p_venta_id, p->'lineas');
  select * into d from calcular_descuento(v_subtotal, p->'descuento');
  v_total := v_subtotal - d.o_monto;

  if p->>'total_esperado' is not null and v_total <> (p->>'total_esperado')::numeric then
    raise exception 'TOTAL_CAMBIO';
  end if;
  if p_medio.es_efectivo and v_paga_con is not null and v_paga_con < v_total then
    raise exception 'PAGO_INSUFICIENTE';
  end if;

  update ventas
  set subtotal = v_subtotal, total = v_total,
      descuento_tipo = d.o_tipo, cupon_id = d.o_cupon_id, descuento_modo = d.o_modo,
      descuento_valor = d.o_valor, descuento_monto = d.o_monto, descuento_motivo = d.o_motivo
  where id = p_venta_id;
  return v_total;
end $$;

-- Si la caja ya cerró, la marca como modificada (sin tocar resumen_cierre). Interno.
create function marcar_caja_modificada(p_caja_id uuid) returns void
language sql security definer set search_path = public as $$
  update cajas set modificada_post_cierre = true where id = p_caja_id and cerrada_en is not null
$$;

-- registrar_venta: mismo comportamiento; delega el cálculo en calcular_y_guardar_venta.
create or replace function registrar_venta(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_client_uuid uuid := (p->>'client_uuid')::uuid;
  v_existente ventas; v_caja uuid; v_medio medios_pago;
  v_venta_id uuid; v_numero bigint; v_total numeric;
begin
  if rol_actual() is null then raise exception 'NO_AUTORIZADO'; end if;

  -- Idempotencia: misma venta si el client_uuid ya existe
  select * into v_existente from ventas where client_uuid = v_client_uuid;
  if found then
    return jsonb_build_object('id', v_existente.id, 'numero', v_existente.numero, 'total', v_existente.total);
  end if;

  select id into v_caja from cajas where cerrada_en is null for share;
  if v_caja is null then raise exception 'SIN_CAJA_ABIERTA'; end if;
  v_medio := validar_medio_pago(p);

  begin
    insert into ventas(caja_id, client_uuid, cliente_id, medio_pago_id, paga_con)
    values (v_caja, v_client_uuid, resolver_cliente(p->'cliente'), v_medio.id, (p->>'paga_con')::numeric)
    returning id, numero into v_venta_id, v_numero;
  exception when unique_violation then
    select * into v_existente from ventas where client_uuid = v_client_uuid;
    return jsonb_build_object('id', v_existente.id, 'numero', v_existente.numero, 'total', v_existente.total);
  end;

  v_total := calcular_y_guardar_venta(v_venta_id, p, v_medio);
  perform aplicar_stock_venta(v_venta_id);

  return jsonb_build_object('id', v_venta_id, 'numero', v_numero, 'total', v_total);
end $$;

create function anular_venta(p_venta_id uuid, p_motivo text) returns void
language plpgsql security definer set search_path = public as $$
declare v_venta ventas; v_motivo text := nullif(btrim(coalesce(p_motivo, '')), ''); v_antes jsonb;
begin
  if not es_encargado() then raise exception 'NO_AUTORIZADO'; end if;
  if v_motivo is null then raise exception 'MOTIVO_REQUERIDO'; end if;
  select * into v_venta from ventas where id = p_venta_id for update;
  if not found then raise exception 'VENTA_NO_ENCONTRADA'; end if;
  if v_venta.estado = 'anulada' then raise exception 'VENTA_ANULADA'; end if;
  perform 1 from cajas where id = v_venta.caja_id for share;

  v_antes := venta_detalle(p_venta_id);
  perform revertir_stock_venta(p_venta_id);
  update ventas
  set estado = 'anulada', anulada_por = auth.uid(), anulada_en = now(), motivo_anulacion = v_motivo
  where id = p_venta_id;
  insert into auditoria(tabla, registro_id, accion, antes, despues)
  values ('ventas', p_venta_id, 'anular', v_antes, venta_detalle(p_venta_id));
  perform marcar_caja_modificada(v_venta.caja_id);
end $$;

create function editar_venta(p_venta_id uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_venta ventas; v_medio medios_pago; v_antes jsonb; v_total numeric;
begin
  if not es_encargado() then raise exception 'NO_AUTORIZADO'; end if;
  select * into v_venta from ventas where id = p_venta_id for update;
  if not found then raise exception 'VENTA_NO_ENCONTRADA'; end if;
  if v_venta.estado = 'anulada' then raise exception 'VENTA_ANULADA'; end if;
  perform 1 from cajas where id = v_venta.caja_id for share;
  v_medio := validar_medio_pago(p);

  v_antes := venta_detalle(p_venta_id);
  perform revertir_stock_venta(p_venta_id);
  -- Las filas viejas quedan preservadas en auditoria.antes
  delete from venta_linea_mods where linea_id in (select id from venta_lineas where venta_id = p_venta_id);
  delete from venta_lineas where venta_id = p_venta_id;
  update ventas
  set cliente_id = resolver_cliente(p->'cliente'), medio_pago_id = v_medio.id,
      paga_con = (p->>'paga_con')::numeric, editada = true
  where id = p_venta_id;

  v_total := calcular_y_guardar_venta(p_venta_id, p, v_medio);
  perform aplicar_stock_venta(p_venta_id);

  insert into auditoria(tabla, registro_id, accion, antes, despues)
  values ('ventas', p_venta_id, 'editar', v_antes, venta_detalle(p_venta_id));
  perform marcar_caja_modificada(v_venta.caja_id);

  return jsonb_build_object('id', p_venta_id, 'numero', v_venta.numero, 'total', v_total);
end $$;

revoke execute on function venta_detalle(uuid), validar_medio_pago(jsonb),
  calcular_y_guardar_venta(uuid, jsonb, medios_pago), marcar_caja_modificada(uuid),
  registrar_venta(jsonb), anular_venta(uuid, text), editar_venta(uuid, jsonb)
  from public, anon, authenticated;
grant execute on function venta_detalle(uuid), registrar_venta(jsonb),
  anular_venta(uuid, text), editar_venta(uuid, jsonb) to authenticated;
