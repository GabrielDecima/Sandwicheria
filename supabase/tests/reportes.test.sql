begin; \ir _helpers.psql
select plan(34);
grant usage on schema tests to authenticated;

select tests.crear_usuario('caje','cajero') as cajero \gset
select tests.crear_usuario('enca','encargado') as encargado \gset

insert into insumos(id,nombre,unidad,stock_minimo) values
  ('00000000-0000-0000-0000-0000000000a1','Pan','unidad',10),
  ('00000000-0000-0000-0000-0000000000a2','Jamón','g',0);
insert into movimientos_insumo(insumo_id,cantidad,tipo) values
  ('00000000-0000-0000-0000-0000000000a1',5,'compra'),
  ('00000000-0000-0000-0000-0000000000a2',-3,'ajuste');
insert into productos(id,nombre,precio,tipo,de_antemano) values
  ('00000000-0000-0000-0000-0000000000b1','JyQ',3000,'simple',false),
  ('00000000-0000-0000-0000-0000000000b2','Gaseosa',2000,'simple',false),
  ('00000000-0000-0000-0000-0000000000b3','Combo',4000,'combo',false);
insert into combo_componentes(combo_id,producto_id) values
  ('00000000-0000-0000-0000-0000000000b3','00000000-0000-0000-0000-0000000000b1'),
  ('00000000-0000-0000-0000-0000000000b3','00000000-0000-0000-0000-0000000000b2');
insert into medios_pago(id,nombre,es_efectivo) values
  ('00000000-0000-0000-0000-0000000000f1','Efec test',true),
  ('00000000-0000-0000-0000-0000000000f2','Tarj test',false);
insert into cupones(codigo,tipo,valor) values ('DESC10','porcentaje',10);

-- Ventas del día argentino 10/03/2026 (la primera a las 23:30 AR) y una del 11/03
select tests.login(:'cajero');
select abrir_caja(10000) as caja \gset
select registrar_venta('{"client_uuid":"00000000-0000-0000-0000-000000000301","medio_pago_id":"00000000-0000-0000-0000-0000000000f1","cliente":{"nombre":"Ana","telefono":"11 5555-1234"},"lineas":[{"producto_id":"00000000-0000-0000-0000-0000000000b1","cantidad":3}]}'::jsonb);
select registrar_venta('{"client_uuid":"00000000-0000-0000-0000-000000000302","medio_pago_id":"00000000-0000-0000-0000-0000000000f2","descuento":{"tipo":"cupon","codigo":"DESC10"},"lineas":[{"producto_id":"00000000-0000-0000-0000-0000000000b3","cantidad":2}]}'::jsonb);
select registrar_venta('{"client_uuid":"00000000-0000-0000-0000-000000000304","medio_pago_id":"00000000-0000-0000-0000-0000000000f1","lineas":[{"producto_id":"00000000-0000-0000-0000-0000000000b2","cantidad":1}]}'::jsonb);
select registrar_venta('{"client_uuid":"00000000-0000-0000-0000-000000000305","medio_pago_id":"00000000-0000-0000-0000-0000000000f2","lineas":[{"producto_id":"00000000-0000-0000-0000-0000000000b2","cantidad":1}]}'::jsonb);
select tests.login(:'encargado');
select registrar_venta('{"client_uuid":"00000000-0000-0000-0000-000000000303","medio_pago_id":"00000000-0000-0000-0000-0000000000f1","cliente":{"nombre":"Ana","telefono":"11 5555-1234"},"descuento":{"tipo":"excepcional","modo":"monto","valor":200,"motivo":"cliente frecuente"},"lineas":[{"producto_id":"00000000-0000-0000-0000-0000000000b2","cantidad":1}]}'::jsonb);
reset role;
update cajas set abierta_en = '2026-03-11 02:00:00+00' where id = :'caja';
update ventas set creado_en = '2026-03-11 02:30:00+00' where client_uuid = '00000000-0000-0000-0000-000000000301';
update ventas set creado_en = '2026-03-10 15:00:00+00' where client_uuid = '00000000-0000-0000-0000-000000000302';
update ventas set creado_en = '2026-03-10 16:00:00+00' where client_uuid = '00000000-0000-0000-0000-000000000303';
update ventas set creado_en = '2026-03-10 17:00:00+00', estado = 'anulada' where client_uuid = '00000000-0000-0000-0000-000000000304';
update ventas set creado_en = '2026-03-12 02:30:00+00' where client_uuid = '00000000-0000-0000-0000-000000000305';
insert into movimientos_preparado(producto_id,cantidad,tipo,creado_en) values
  ('00000000-0000-0000-0000-0000000000b1',-2,'desperdicio','2026-03-10 20:00:00+00'),
  ('00000000-0000-0000-0000-0000000000b1',-9,'desperdicio','2026-03-20 20:00:00+00');

-- Cierre: esperado = 10000 + 9000 + 1800 = 20800; se cuentan 20600
select tests.login(:'encargado');
select cerrar_caja(:'caja', 20600, '[]'::jsonb);

select is((reporte_balance('2026-03-10','2026-03-10')->>'cantidad_ventas')::int, 3, 'cuenta en el día argentino');
select is((reporte_balance('2026-03-11','2026-03-11')->>'cantidad_ventas')::int, 1, 'la venta de las 23:30 AR no cae en el día UTC siguiente');
select is((reporte_balance('2026-03-10','2026-03-10')->>'total_ventas')::numeric, 18000::numeric, 'total sin anuladas');
select is((reporte_balance('2026-03-10','2026-03-10')->>'ticket_promedio')::numeric, 6000::numeric, 'ticket promedio');
select is((reporte_balance('2026-03-10','2026-03-10')->>'total_descuentos')::numeric, 1000::numeric, 'descuentos 800 + 200');
select is((reporte_balance('2026-03-10','2026-03-10')->'anuladas'->>'cantidad')::int, 1, 'anuladas aparte');
select is((reporte_balance('2026-03-10','2026-03-10')->'anuladas'->>'total')::numeric, 2000::numeric, 'total anuladas');
select is((select (e->>'total')::numeric from jsonb_array_elements(reporte_balance('2026-03-10','2026-03-10')->'por_medio') e where e->>'nombre' = 'Tarj test'), 7200::numeric, 'por medio de pago');
select is((reporte_balance('2026-03-10','2026-03-11')->>'cantidad_ventas')::int, 4, 'rango inclusivo');
select results_eq($$select nombre, cantidad from reporte_productos('2026-03-10','2026-03-10') limit 1$$, $$values ('JyQ'::text, 3::bigint)$$, 'producto más vendido');
select is((select facturacion from reporte_productos('2026-03-10','2026-03-10') where nombre = 'Combo'), 8000::numeric, 'el combo es producto propio');
select is((select unidades from reporte_unidades('2026-03-10','2026-03-10') where nombre = 'JyQ'), 5::bigint, '3 sueltos + 2 en combos');
select is((select count(*)::int from reporte_unidades('2026-03-10','2026-03-10') where nombre = 'Combo'), 0, 'unidades no incluye combos');
select is((select cantidad from reporte_cajeros('2026-03-10','2026-03-10') where nombre = 'caje'), 2::bigint, 'ventas del cajero');
select is((select total from reporte_cajeros('2026-03-10','2026-03-10') where nombre = 'enca'), 1800::numeric, 'total del encargado');
select is((reporte_descuentos('2026-03-10','2026-03-10')->'excepcionales'->0->>'motivo'), 'cliente frecuente', 'descuento excepcional con motivo');
select is((reporte_descuentos('2026-03-10','2026-03-10')->'excepcionales'->0->>'usuario'), 'enca', 'descuento excepcional con usuario');
select is((reporte_descuentos('2026-03-10','2026-03-10')->'cupones'->0->>'total')::numeric, 800::numeric, 'total por cupón');
select is((select diferencia from reporte_cajas('2026-03-10','2026-03-10')), -200::numeric, 'diferencia de caja');
select is((select efectivo_esperado from reporte_cajas('2026-03-10','2026-03-10')), 20800::numeric, 'esperado congelado del cierre');
select is((select unidades from reporte_desperdicio('2026-03-10','2026-03-10')), 2::bigint, 'desperdicio dentro del rango');
select results_eq($$select nombre, compras, total from reporte_clientes()$$, $$values ('Ana'::text, 2::bigint, 10800::numeric)$$, 'clientes sin anuladas');

-- Panel de hoy: caja abierta y venta de hoy
select abrir_caja(500);
select registrar_venta('{"client_uuid":"00000000-0000-0000-0000-000000000306","medio_pago_id":"00000000-0000-0000-0000-0000000000f1","lineas":[{"producto_id":"00000000-0000-0000-0000-0000000000b2","cantidad":1}]}'::jsonb);
select is((panel_hoy()->>'total_hoy')::numeric, 2000::numeric, 'panel: total de hoy');
select is((panel_hoy()->>'cantidad_hoy')::int, 1, 'panel: cantidad de hoy');
select is(panel_hoy()->'caja'->>'abierta_por', 'enca', 'panel: caja abierta');
select is((panel_hoy()->>'alertas_stock')::int, 2, 'panel: insumo en alerta y negativo');
select is((select diferencia from reporte_cajas((now() at time zone 'America/Argentina/Buenos_Aires')::date, (now() at time zone 'America/Argentina/Buenos_Aires')::date)), null, 'caja abierta sin diferencia');
select is((select efectivo_esperado from reporte_cajas((now() at time zone 'America/Argentina/Buenos_Aires')::date, (now() at time zone 'America/Argentina/Buenos_Aires')::date)), 2500::numeric, 'caja abierta: esperado calculado');

-- Caja cerrada modificada después: se informa el esperado original y el actual
select is((select esperado_actual from reporte_cajas('2026-03-10','2026-03-10')), null, 'sin modificar: no hay esperado actual');
select anular_venta((select id from ventas where client_uuid = '00000000-0000-0000-0000-000000000303'), 'error de carga');
select is((select esperado_actual from reporte_cajas('2026-03-10','2026-03-10')), 19000::numeric, 'modificada: esperado actual recalculado');

-- Permisos
select tests.login(:'cajero');
select throws_ok($$select reporte_balance(current_date, current_date)$$, 'NO_AUTORIZADO', 'cajero no ve balance');
select throws_ok($$select * from reporte_clientes()$$, 'NO_AUTORIZADO', 'cajero no ve clientes');
select throws_ok($$select panel_hoy()$$, 'NO_AUTORIZADO', 'cajero no ve el panel');
reset role;
select is(has_function_privilege('anon','reporte_balance(date,date)','execute'), false, 'anon no ejecuta reportes');
select * from finish(); rollback;
