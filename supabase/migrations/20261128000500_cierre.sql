-- Cierre de caja: resumen, conteo de efectivo y sobrantes de preparados.

create function resumen_caja(p_caja_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_caja cajas; v_resultado jsonb;
begin
  if rol_actual() is null then raise exception 'NO_AUTORIZADO'; end if;
  select * into v_caja from cajas where id = p_caja_id;
  if not found then raise exception 'CAJA_NO_ABIERTA'; end if;

  select jsonb_build_object(
    'efectivo_inicial', v_caja.efectivo_inicial,
    'ventas_efectivo', coalesce(sum(v.total) filter (where m.es_efectivo), 0),
    'efectivo_esperado', v_caja.efectivo_inicial + coalesce(sum(v.total) filter (where m.es_efectivo), 0),
    'total_ventas', coalesce(sum(v.total), 0),
    'cantidad_ventas', count(v.id),
    'total_descuentos', coalesce(sum(v.descuento_monto), 0),
    'por_medio', coalesce((
      select jsonb_agg(jsonb_build_object('medio_pago_id', x.medio_pago_id, 'nombre', x.nombre,
                                          'total', x.total, 'cantidad', x.cantidad) order by x.nombre)
      from (
        select v2.medio_pago_id, m2.nombre, sum(v2.total) as total, count(*)::int as cantidad
        from ventas v2 join medios_pago m2 on m2.id = v2.medio_pago_id
        where v2.caja_id = p_caja_id and v2.estado <> 'anulada'
        group by v2.medio_pago_id, m2.nombre
      ) x
    ), '[]'::jsonb))
  into v_resultado
  from ventas v join medios_pago m on m.id = v.medio_pago_id
  where v.caja_id = p_caja_id and v.estado <> 'anulada';

  return v_resultado;
end $$;

create function cerrar_caja(p_caja_id uuid, p_efectivo_contado numeric, p_sobrantes jsonb)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_caja cajas; v_resumen jsonb; s record; v_disponibles int;
begin
  if rol_actual() is null then raise exception 'NO_AUTORIZADO'; end if;
  if p_efectivo_contado is null or p_efectivo_contado < 0 then raise exception 'CANTIDAD_INVALIDA'; end if;

  -- Bloquea la caja: espera a las ventas en curso y frena las nuevas
  select * into v_caja from cajas where id = p_caja_id and cerrada_en is null for update;
  if not found then raise exception 'CAJA_NO_ABIERTA'; end if;

  for s in
    select (e->>'producto_id')::uuid as producto_id, (e->>'cantidad_real')::int as cantidad_real, e->>'accion' as accion
    from jsonb_array_elements(coalesce(p_sobrantes, '[]'::jsonb)) e
    order by 1
  loop
    if s.cantidad_real is null or s.cantidad_real < 0 or s.accion not in ('descartar', 'conservar') then
      raise exception 'CANTIDAD_INVALIDA';
    end if;
    perform pg_advisory_xact_lock(hashtext(s.producto_id::text));
    select coalesce(sum(cantidad), 0) into v_disponibles
    from movimientos_preparado where producto_id = s.producto_id;
    if s.cantidad_real <> v_disponibles then
      insert into movimientos_preparado(producto_id, cantidad, tipo, caja_id)
      values (s.producto_id, s.cantidad_real - v_disponibles, 'ajuste', p_caja_id);
    end if;
    if s.accion = 'descartar' and s.cantidad_real > 0 then
      insert into movimientos_preparado(producto_id, cantidad, tipo, caja_id)
      values (s.producto_id, -s.cantidad_real, 'desperdicio', p_caja_id);
    end if;
  end loop;

  v_resumen := resumen_caja(p_caja_id);
  v_resumen := v_resumen || jsonb_build_object(
    'efectivo_contado', p_efectivo_contado,
    'diferencia', p_efectivo_contado - (v_resumen->>'efectivo_esperado')::numeric);

  update cajas
  set cerrada_por = auth.uid(), cerrada_en = now(), efectivo_contado = p_efectivo_contado, resumen_cierre = v_resumen
  where id = p_caja_id;

  return v_resumen;
end $$;

revoke execute on function resumen_caja(uuid), cerrar_caja(uuid, numeric, jsonb) from public, anon;
grant execute on function resumen_caja(uuid), cerrar_caja(uuid, numeric, jsonb) to authenticated;

-- registrar_venta: el lookup de la caja abierta toma "for share" para serializarse con cerrar_caja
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

  select id into v_caja from cajas where cerrada_en is null for share;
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

revoke execute on function registrar_venta(jsonb) from public, anon, authenticated;
grant execute on function registrar_venta(jsonb) to authenticated;
