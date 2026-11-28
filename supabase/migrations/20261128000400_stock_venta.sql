-- Descuento de stock por venta: preparados, receta, extras y combos.
-- aplicar_stock_venta / revertir_stock_venta son internas (las reutiliza editar/anular venta).

create function aplicar_stock_venta(p_venta_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  l record; u record; m record;
  v_quitados uuid[]; v_desde_preparados int; v_resto int; v_disponibles int;
begin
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

-- Deja la venta en neto cero por insumo y por producto, sin importar su historial previo.
create function revertir_stock_venta(p_venta_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into movimientos_insumo(insumo_id, cantidad, tipo, venta_id)
  select insumo_id, -sum(cantidad), 'correccion', p_venta_id
  from movimientos_insumo where venta_id = p_venta_id
  group by insumo_id having sum(cantidad) <> 0;

  insert into movimientos_preparado(producto_id, cantidad, tipo, venta_id)
  select producto_id, -sum(cantidad), 'correccion', p_venta_id
  from movimientos_preparado where venta_id = p_venta_id
  group by producto_id having sum(cantidad) <> 0;
end $$;

create or replace function registrar_venta(p jsonb) returns jsonb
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

  perform aplicar_stock_venta(v_venta_id);

  return jsonb_build_object('id', v_venta_id, 'numero', v_numero, 'total', v_total);
end $$;

revoke execute on function aplicar_stock_venta(uuid), revertir_stock_venta(uuid),
  registrar_venta(jsonb) from public, anon, authenticated;
grant execute on function registrar_venta(jsonb) to authenticated;
