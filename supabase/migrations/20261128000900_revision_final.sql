-- Revisión final: editar_venta conserva el cliente, locks ordenados en el stock de ventas, reporte_cajas con esperado actual.

create or replace function aplicar_stock_venta(p_venta_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  l record; u record; m record;
  v_quitados uuid[]; v_desde_preparados int; v_resto int; v_disponibles int;
begin
  -- Locks de preparados en orden de producto_id para evitar deadlocks entre ventas concurrentes
  perform pg_advisory_xact_lock(hashtext(x.pid::text))
  from (
    select distinct p.id as pid
    from venta_lineas vl
    join productos p on p.de_antemano and (
      (vl.producto_id = p.id and p.tipo = 'simple')
      or p.id in (select c.producto_id from combo_componentes c where c.combo_id = vl.producto_id))
    where vl.venta_id = p_venta_id
    order by p.id
  ) x;

  for l in select id, producto_id, cantidad from venta_lineas where venta_id = p_venta_id loop
    for u in
      select p.id as producto_id, p.de_antemano, l.cantidad::int as n
      from productos p
      where p.id = l.producto_id and p.tipo = 'simple'
      union all
      select p.id, p.de_antemano, l.cantidad * c.cantidad
      from combo_componentes c
      join productos p on p.id = c.producto_id
      where c.combo_id = l.producto_id
    loop
      select coalesce(array_agg(insumo_id), '{}') into v_quitados
      from venta_linea_mods
      where linea_id = l.id and tipo = 'quitar' and producto_id = u.producto_id;

      v_desde_preparados := 0;
      if u.de_antemano and cardinality(v_quitados) = 0 then
        perform pg_advisory_xact_lock(hashtext(u.producto_id::text));
        select coalesce(sum(cantidad), 0) into v_disponibles
        from movimientos_preparado where producto_id = u.producto_id;
        v_desde_preparados := least(u.n, greatest(v_disponibles, 0));
        if v_desde_preparados > 0 then
          insert into movimientos_preparado(producto_id, cantidad, tipo, venta_id)
          values (u.producto_id, -v_desde_preparados, 'venta', p_venta_id);
        end if;
      end if;

      v_resto := u.n - v_desde_preparados;
      if v_resto > 0 then
        insert into movimientos_insumo(insumo_id, cantidad, tipo, venta_id)
        select r.insumo_id, -r.cantidad * v_resto, 'venta', p_venta_id
        from receta_items r
        where r.producto_id = u.producto_id and r.insumo_id <> all (v_quitados);
      end if;

      -- Los extras se descuentan siempre, aunque el sandwich salga de preparados
      for m in
        select e.insumo_id, e.cantidad_insumo * vm.cantidad as por_unidad
        from venta_linea_mods vm
        join extras e on e.id = vm.extra_id
        where vm.linea_id = l.id and vm.tipo = 'extra' and vm.producto_id = u.producto_id
          and e.insumo_id is not null
      loop
        insert into movimientos_insumo(insumo_id, cantidad, tipo, venta_id)
        values (m.insumo_id, -m.por_unidad * u.n, 'venta', p_venta_id);
      end loop;
    end loop;
  end loop;
end $$;

create or replace function editar_venta(p_venta_id uuid, p jsonb) returns jsonb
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
  set cliente_id = case when p ? 'cliente' and jsonb_typeof(p->'cliente') = 'object'
                        then resolver_cliente(p->'cliente') else cliente_id end,
      medio_pago_id = v_medio.id,
      paga_con = (p->>'paga_con')::numeric, editada = true
  where id = p_venta_id;

  v_total := calcular_y_guardar_venta(p_venta_id, p, v_medio);
  perform aplicar_stock_venta(p_venta_id);

  insert into auditoria(tabla, registro_id, accion, antes, despues)
  values ('ventas', p_venta_id, 'editar', v_antes, venta_detalle(p_venta_id));
  perform marcar_caja_modificada(v_venta.caja_id);

  return jsonb_build_object('id', p_venta_id, 'numero', v_venta.numero, 'total', v_total);
end $$;

drop function reporte_cajas(date, date);
create function reporte_cajas(p_desde date, p_hasta date)
returns table(caja_id uuid, abierta_por text, abierta_en timestamptz, cerrada_por text, cerrada_en timestamptz,
              efectivo_esperado numeric, efectivo_contado numeric, diferencia numeric, modificada_post_cierre boolean,
              esperado_actual numeric)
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
         c.modificada_post_cierre,
         case when c.modificada_post_cierre then (resumen_caja(c.id)->>'efectivo_esperado')::numeric end
  from cajas c
  where (c.abierta_en at time zone 'America/Argentina/Buenos_Aires')::date between p_desde and p_hasta
  order by c.abierta_en desc;
end $$;

revoke execute on function reporte_cajas(date, date) from public, anon;
grant execute on function reporte_cajas(date, date) to authenticated;
