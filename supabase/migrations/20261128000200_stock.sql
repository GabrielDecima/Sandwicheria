-- Movimientos de stock, preparaciones, compras y ajustes.
-- Las tablas de movimientos son solo lectura para el cliente; se escriben por funciones security definer.

create table preparaciones (
  id uuid primary key default gen_random_uuid(),
  producto_id uuid not null references productos(id),
  cantidad int not null check (cantidad > 0),
  usuario_id uuid default auth.uid() references perfiles(id),
  creado_en timestamptz not null default now()
);

create table movimientos_insumo (
  id uuid primary key default gen_random_uuid(),
  insumo_id uuid not null references insumos(id),
  cantidad numeric(12,3) not null,
  tipo text not null check (tipo in ('compra','venta','preparacion','ajuste','correccion')),
  motivo text null,
  venta_id uuid null,
  preparacion_id uuid null references preparaciones(id),
  usuario_id uuid default auth.uid() references perfiles(id),
  creado_en timestamptz not null default now()
);
create index movimientos_insumo_insumo_idx on movimientos_insumo (insumo_id);

create table movimientos_preparado (
  id uuid primary key default gen_random_uuid(),
  producto_id uuid not null references productos(id),
  cantidad int not null,
  tipo text not null check (tipo in ('preparacion','venta','desperdicio','ajuste','correccion')),
  venta_id uuid null,
  caja_id uuid null,
  usuario_id uuid default auth.uid() references perfiles(id),
  creado_en timestamptz not null default now()
);
create index movimientos_preparado_producto_idx on movimientos_preparado (producto_id);

alter table preparaciones enable row level security;
alter table movimientos_insumo enable row level security;
alter table movimientos_preparado enable row level security;

revoke all on preparaciones, movimientos_insumo, movimientos_preparado from anon, authenticated;

create policy preparaciones_select on preparaciones for select to authenticated
  using (rol_actual() is not null);
create policy movimientos_insumo_select on movimientos_insumo for select to authenticated
  using (rol_actual() is not null);
create policy movimientos_preparado_select on movimientos_preparado for select to authenticated
  using (rol_actual() is not null);
grant select on preparaciones, movimientos_insumo, movimientos_preparado to authenticated;

-- Vistas de stock (respetan RLS de quien consulta)
create view stock_insumos with (security_invoker = true) as
select i.id as insumo_id, i.nombre, i.unidad,
       coalesce(m.stock, 0)::numeric as stock,
       i.stock_minimo,
       coalesce(m.stock, 0) < i.stock_minimo as en_alerta,
       coalesce(m.stock, 0) < 0 as negativo
from insumos i
left join (select insumo_id, sum(cantidad) as stock from movimientos_insumo group by insumo_id) m
  on m.insumo_id = i.id
where i.activo;

create view stock_preparados with (security_invoker = true) as
select p.id as producto_id, p.nombre,
       coalesce(m.disponibles, 0)::int as disponibles
from productos p
left join (select producto_id, sum(cantidad) as disponibles from movimientos_preparado group by producto_id) m
  on m.producto_id = p.id
where p.activo and p.de_antemano;

grant select on stock_insumos, stock_preparados to authenticated;

-- Compra de insumo (cualquier rol)
create function registrar_compra(p_insumo_id uuid, p_cantidad numeric, p_motivo text default null)
returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if rol_actual() is null then raise exception 'NO_AUTORIZADO'; end if;
  if p_cantidad is null or p_cantidad <= 0 then raise exception 'CANTIDAD_INVALIDA'; end if;
  insert into movimientos_insumo(insumo_id, cantidad, tipo, motivo)
  values (p_insumo_id, p_cantidad, 'compra', p_motivo)
  returning id into v_id;
  return v_id;
end $$;

-- Ajuste por conteo físico (solo encargado): inserta la diferencia hasta llegar a lo contado
create function ajustar_stock(p_insumo_id uuid, p_stock_contado numeric, p_motivo text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_actual numeric;
begin
  if not es_encargado() then raise exception 'NO_AUTORIZADO'; end if;
  if p_motivo is null or btrim(p_motivo) = '' then raise exception 'MOTIVO_REQUERIDO'; end if;
  if p_stock_contado is null then raise exception 'CANTIDAD_INVALIDA'; end if;
  select coalesce(sum(cantidad), 0) into v_actual from movimientos_insumo where insumo_id = p_insumo_id;
  insert into movimientos_insumo(insumo_id, cantidad, tipo, motivo)
  values (p_insumo_id, p_stock_contado - v_actual, 'ajuste', p_motivo)
  returning id into v_id;
  return v_id;
end $$;

-- Preparación de productos de antemano (cualquier rol): descuenta la receta y suma preparados
create function registrar_preparacion(p_producto_id uuid, p_cantidad int)
returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if rol_actual() is null then raise exception 'NO_AUTORIZADO'; end if;
  if not exists (select 1 from productos where id = p_producto_id and de_antemano and activo) then
    raise exception 'PRODUCTO_NO_DE_ANTEMANO';
  end if;
  if p_cantidad is null or p_cantidad <= 0 then raise exception 'CANTIDAD_INVALIDA'; end if;
  insert into preparaciones(producto_id, cantidad) values (p_producto_id, p_cantidad)
  returning id into v_id;
  insert into movimientos_insumo(insumo_id, cantidad, tipo, preparacion_id)
  select insumo_id, -(cantidad * p_cantidad), 'preparacion', v_id
  from receta_items where producto_id = p_producto_id;
  insert into movimientos_preparado(producto_id, cantidad, tipo)
  values (p_producto_id, p_cantidad, 'preparacion');
  return v_id;
end $$;

revoke execute on function registrar_compra(uuid, numeric, text), ajustar_stock(uuid, numeric, text),
  registrar_preparacion(uuid, int) from public, anon;
grant execute on function registrar_compra(uuid, numeric, text), ajustar_stock(uuid, numeric, text),
  registrar_preparacion(uuid, int) to authenticated;
