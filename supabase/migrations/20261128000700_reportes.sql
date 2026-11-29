-- Reportes para el encargado. Rango inclusivo en días argentinos (America/Argentina/Buenos_Aires).
-- Todas las funciones exigen es_encargado() y excluyen ventas anuladas salvo donde se indica.

create function reporte_balance(p_desde date, p_hasta date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_resultado jsonb;
begin
  if not es_encargado() then raise exception 'NO_AUTORIZADO'; end if;
  select jsonb_build_object(
    'total_ventas', coalesce(sum(v.total) filter (where v.estado = 'registrada'), 0),
    'cantidad_ventas', count(*) filter (where v.estado = 'registrada'),
    'ticket_promedio', coalesce(round(avg(v.total) filter (where v.estado = 'registrada'), 2), 0),
    'total_descuentos', coalesce(sum(v.descuento_monto) filter (where v.estado = 'registrada'), 0),
    'por_medio', coalesce((
      select jsonb_agg(jsonb_build_object('nombre', x.nombre, 'total', x.total, 'cantidad', x.cantidad) order by x.nombre)
      from (
        select m.nombre, sum(v2.total) as total, count(*)::int as cantidad
        from ventas v2 join medios_pago m on m.id = v2.medio_pago_id
        where v2.estado = 'registrada'
          and (v2.creado_en at time zone 'America/Argentina/Buenos_Aires')::date between p_desde and p_hasta
        group by m.nombre
      ) x), '[]'::jsonb),
    'anuladas', jsonb_build_object(
      'cantidad', count(*) filter (where v.estado = 'anulada'),
      'total', coalesce(sum(v.total) filter (where v.estado = 'anulada'), 0)))
  into v_resultado
  from ventas v
  where (v.creado_en at time zone 'America/Argentina/Buenos_Aires')::date between p_desde and p_hasta;
  return v_resultado;
end $$;

create function reporte_productos(p_desde date, p_hasta date)
returns table(producto_id uuid, nombre text, cantidad bigint, facturacion numeric)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  if not es_encargado() then raise exception 'NO_AUTORIZADO'; end if;
  return query
  select p.id, p.nombre, sum(l.cantidad)::bigint, sum(l.subtotal)
  from venta_lineas l
  join ventas v on v.id = l.venta_id
  join productos p on p.id = l.producto_id
  where v.estado = 'registrada'
    and (v.creado_en at time zone 'America/Argentina/Buenos_Aires')::date between p_desde and p_hasta
  group by p.id, p.nombre
  order by 3 desc, 2;
end $$;

-- Productos simples vendidos, incluidas las unidades dentro de combos
create function reporte_unidades(p_desde date, p_hasta date)
returns table(producto_id uuid, nombre text, unidades bigint)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  if not es_encargado() then raise exception 'NO_AUTORIZADO'; end if;
  return query
  select p.id, p.nombre, sum(u.unidades)::bigint
  from (
    select l.producto_id, l.cantidad::bigint as unidades
    from venta_lineas l join ventas v on v.id = l.venta_id
    where v.estado = 'registrada'
      and (v.creado_en at time zone 'America/Argentina/Buenos_Aires')::date between p_desde and p_hasta
    union all
    select cc.producto_id, (l.cantidad * cc.cantidad)::bigint
    from venta_lineas l
    join ventas v on v.id = l.venta_id
    join combo_componentes cc on cc.combo_id = l.producto_id
    where v.estado = 'registrada'
      and (v.creado_en at time zone 'America/Argentina/Buenos_Aires')::date between p_desde and p_hasta
  ) u
  join productos p on p.id = u.producto_id and p.tipo = 'simple'
  group by p.id, p.nombre
  order by 3 desc, 2;
end $$;

create function reporte_cajeros(p_desde date, p_hasta date)
returns table(usuario_id uuid, nombre text, cantidad bigint, total numeric)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  if not es_encargado() then raise exception 'NO_AUTORIZADO'; end if;
  return query
  select v.usuario_id, pf.nombre, count(*)::bigint, sum(v.total)
  from ventas v left join perfiles pf on pf.id = v.usuario_id
  where v.estado = 'registrada'
    and (v.creado_en at time zone 'America/Argentina/Buenos_Aires')::date between p_desde and p_hasta
  group by v.usuario_id, pf.nombre
  order by 4 desc, 2;
end $$;

-- Cajas abiertas en el rango. Cerrada: esperado congelado en el cierre. Abierta: se calcula y no hay diferencia.
create function reporte_cajas(p_desde date, p_hasta date)
returns table(caja_id uuid, abierta_por text, abierta_en timestamptz, cerrada_por text, cerrada_en timestamptz,
              efectivo_esperado numeric, efectivo_contado numeric, diferencia numeric, modificada_post_cierre boolean)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  if not es_encargado() then raise exception 'NO_AUTORIZADO'; end if;
  return query
  select c.id, nombre_perfil(c.abierta_por), c.abierta_en, nombre_perfil(c.cerrada_por), c.cerrada_en,
         case when c.cerrada_en is null then (resumen_caja(c.id)->>'efectivo_esperado')::numeric
              else (c.resumen_cierre->>'efectivo_esperado')::numeric end,
         c.efectivo_contado,
         case when c.cerrada_en is null then null
              else c.efectivo_contado - (c.resumen_cierre->>'efectivo_esperado')::numeric end,
         c.modificada_post_cierre
  from cajas c
  where (c.abierta_en at time zone 'America/Argentina/Buenos_Aires')::date between p_desde and p_hasta
  order by c.abierta_en desc;
end $$;

create function reporte_descuentos(p_desde date, p_hasta date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_cupones jsonb; v_excepcionales jsonb;
begin
  if not es_encargado() then raise exception 'NO_AUTORIZADO'; end if;

  select coalesce(jsonb_agg(jsonb_build_object('codigo', x.codigo, 'usos', x.usos, 'total', x.total)
                            order by x.usos desc, x.codigo), '[]'::jsonb)
  into v_cupones
  from (
    select cu.codigo, count(*)::int as usos, sum(v.descuento_monto) as total
    from ventas v join cupones cu on cu.id = v.cupon_id
    where v.estado = 'registrada' and v.descuento_tipo = 'cupon'
      and (v.creado_en at time zone 'America/Argentina/Buenos_Aires')::date between p_desde and p_hasta
    group by cu.codigo
  ) x;

  select coalesce(jsonb_agg(jsonb_build_object(
           'venta_id', v.id, 'numero', v.numero, 'creado_en', v.creado_en,
           'usuario', nombre_perfil(v.usuario_id), 'monto', v.descuento_monto, 'motivo', v.descuento_motivo)
         order by v.creado_en), '[]'::jsonb)
  into v_excepcionales
  from ventas v
  where v.estado = 'registrada' and v.descuento_tipo = 'excepcional'
    and (v.creado_en at time zone 'America/Argentina/Buenos_Aires')::date between p_desde and p_hasta;

  return jsonb_build_object('cupones', v_cupones, 'excepcionales', v_excepcionales);
end $$;

create function reporte_desperdicio(p_desde date, p_hasta date)
returns table(producto_id uuid, nombre text, unidades bigint)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  if not es_encargado() then raise exception 'NO_AUTORIZADO'; end if;
  return query
  select p.id, p.nombre, (-sum(m.cantidad))::bigint
  from movimientos_preparado m join productos p on p.id = m.producto_id
  where m.tipo = 'desperdicio'
    and (m.creado_en at time zone 'America/Argentina/Buenos_Aires')::date between p_desde and p_hasta
  group by p.id, p.nombre
  order by 3 desc, 2;
end $$;

create function reporte_clientes()
returns table(cliente_id uuid, nombre text, telefono text, compras bigint, total numeric, ultima_compra timestamptz)
language plpgsql stable security definer set search_path = public as $$
#variable_conflict use_column
begin
  if not es_encargado() then raise exception 'NO_AUTORIZADO'; end if;
  return query
  select c.id, c.nombre, c.telefono, count(*)::bigint, sum(v.total), max(v.creado_en)
  from clientes c join ventas v on v.cliente_id = c.id and v.estado = 'registrada'
  group by c.id, c.nombre, c.telefono
  order by 5 desc, 2;
end $$;

create function panel_hoy() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_hoy date := (now() at time zone 'America/Argentina/Buenos_Aires')::date; v_resultado jsonb;
begin
  if not es_encargado() then raise exception 'NO_AUTORIZADO'; end if;
  select jsonb_build_object(
    'total_hoy', coalesce(sum(v.total), 0),
    'cantidad_hoy', count(*),
    'caja', (select jsonb_build_object('abierta_por', nombre_perfil(c.abierta_por), 'abierta_en', c.abierta_en)
             from cajas c where c.cerrada_en is null),
    'alertas_stock', (
      select count(*)::int
      from insumos i
      left join (select insumo_id, sum(cantidad) as stock from movimientos_insumo group by insumo_id) m
        on m.insumo_id = i.id
      where i.activo and (coalesce(m.stock, 0) < i.stock_minimo or coalesce(m.stock, 0) < 0)))
  into v_resultado
  from ventas v
  where v.estado = 'registrada'
    and (v.creado_en at time zone 'America/Argentina/Buenos_Aires')::date = v_hoy;
  return v_resultado;
end $$;

revoke execute on function reporte_balance(date, date), reporte_productos(date, date), reporte_unidades(date, date),
  reporte_cajeros(date, date), reporte_cajas(date, date), reporte_descuentos(date, date),
  reporte_desperdicio(date, date), reporte_clientes(), panel_hoy() from public, anon;
grant execute on function reporte_balance(date, date), reporte_productos(date, date), reporte_unidades(date, date),
  reporte_cajeros(date, date), reporte_cajas(date, date), reporte_descuentos(date, date),
  reporte_desperdicio(date, date), reporte_clientes(), panel_hoy() to authenticated;
