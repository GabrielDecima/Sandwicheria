-- Los productos "de antemano" solo se venden si hay preparados suficientes (también dentro de combos).
-- Ya no se arman al momento con la receta: si faltan, la venta (o su edición) se rechaza con SIN_PREPARADOS.
-- Un preparado vendido con un ingrediente quitado sale igual de los preparados.

create or replace function aplicar_stock_venta(p_venta_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  l record; u record; m record;
  v_quitados uuid[]; v_disponibles int;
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
      if u.de_antemano then
        select coalesce(sum(cantidad), 0) into v_disponibles
        from movimientos_preparado where producto_id = u.producto_id;
        if v_disponibles < u.n then
          raise exception 'SIN_PREPARADOS';
        end if;
        insert into movimientos_preparado(producto_id, cantidad, tipo, venta_id)
        values (u.producto_id, -u.n, 'venta', p_venta_id);
      else
        select coalesce(array_agg(insumo_id), '{}') into v_quitados
        from venta_linea_mods
        where linea_id = l.id and tipo = 'quitar' and producto_id = u.producto_id;

        insert into movimientos_insumo(insumo_id, cantidad, tipo, venta_id)
        select r.insumo_id, -r.cantidad * u.n, 'venta', p_venta_id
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

revoke all on function aplicar_stock_venta(uuid) from public, anon, authenticated;
