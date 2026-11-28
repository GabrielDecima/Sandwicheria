begin; \ir _helpers.psql
select plan(44);

select tests.crear_usuario('caje','cajero') as cajero \gset
select tests.crear_usuario('enca','encargado') as encargado \gset

insert into insumos(id,nombre,unidad) values
  ('00000000-0000-0000-0000-0000000000a1','Pan','unidad'),
  ('00000000-0000-0000-0000-0000000000a2','Jamón','g'),
  ('00000000-0000-0000-0000-0000000000a3','Queso','g'),
  ('00000000-0000-0000-0000-0000000000a4','Tomate','g');
insert into productos(id,nombre,precio,tipo) values
  ('00000000-0000-0000-0000-0000000000b1','JyQ',3000,'simple'),
  ('00000000-0000-0000-0000-0000000000b2','Gaseosa',1500,'simple'),
  ('00000000-0000-0000-0000-0000000000b3','Combo JyQ',4000,'combo');
insert into productos(id,nombre,precio,activo) values ('00000000-0000-0000-0000-0000000000b4','Viejo',100,false);
insert into receta_items(producto_id,insumo_id,cantidad,removible) values
  ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000a1',1,false),
  ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000a2',50,false),
  ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000a3',50,false),
  ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000a4',30,true);
insert into combo_componentes(combo_id,producto_id) values ('00000000-0000-0000-0000-0000000000b3','00000000-0000-0000-0000-0000000000b1');
insert into extras(id,nombre,precio) values ('00000000-0000-0000-0000-0000000000e1','Queso extra',500);
insert into producto_extras(producto_id,extra_id) values ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000e1');
insert into medios_pago(id,nombre,es_efectivo) values ('00000000-0000-0000-0000-0000000000f1','Efec test',true),('00000000-0000-0000-0000-0000000000f2','Tarj test',false);
insert into cupones(codigo,tipo,valor) values ('REDES10','porcentaje',10);
insert into cupones(codigo,tipo,valor,vence_el) values
  ('VIEJO','porcentaje',10,(now() at time zone 'America/Argentina/Buenos_Aires')::date - 1);

select tests.login(:'cajero');
select throws_ok($$select registrar_venta('{"client_uuid":"00000000-0000-0000-0000-000000000101","medio_pago_id":"00000000-0000-0000-0000-0000000000f2","cliente":{"nombre":"Ana","telefono":"11 5555-1234"},"descuento":{"tipo":"cupon","codigo":"REDES10"},"total_esperado":7650,"lineas":[{"producto_id":"00000000-0000-0000-0000-0000000000b1","cantidad":2,"mods":[{"producto_id":"00000000-0000-0000-0000-0000000000b1","tipo":"extra","extra_id":"00000000-0000-0000-0000-0000000000e1","cantidad":1}]},{"producto_id":"00000000-0000-0000-0000-0000000000b2","cantidad":1}]}'::jsonb)$$, 'SIN_CAJA_ABIERTA');
select abrir_caja(10000);
select throws_ok('select abrir_caja(1)', 'CAJA_YA_ABIERTA');
select is((select abierta_por_nombre from caja_actual), 'caje', 'caja_actual con nombre');
select is((registrar_venta('{"client_uuid":"00000000-0000-0000-0000-000000000101","medio_pago_id":"00000000-0000-0000-0000-0000000000f2","cliente":{"nombre":"Ana","telefono":"11 5555-1234"},"descuento":{"tipo":"cupon","codigo":"REDES10"},"total_esperado":7650,"lineas":[{"producto_id":"00000000-0000-0000-0000-0000000000b1","cantidad":2,"mods":[{"producto_id":"00000000-0000-0000-0000-0000000000b1","tipo":"extra","extra_id":"00000000-0000-0000-0000-0000000000e1","cantidad":1}]},{"producto_id":"00000000-0000-0000-0000-0000000000b2","cantidad":1}]}'::jsonb)->>'total')::numeric, 7650::numeric, '2x(3000+500)+1500 con cupon 10 por ciento');
select is((select descuento_monto from ventas where client_uuid='00000000-0000-0000-0000-000000000101'), 850::numeric);
select is((select subtotal from ventas where client_uuid='00000000-0000-0000-0000-000000000101'), 8500::numeric);
select is((select precio from venta_linea_mods where tipo='extra' limit 1), 500::numeric, 'precio de extra copiado');
select is((select extras_unitario from venta_lineas where producto_id='00000000-0000-0000-0000-0000000000b1'), 500::numeric, 'extras unitario');
select is(registrar_venta('{"client_uuid":"00000000-0000-0000-0000-000000000101","medio_pago_id":"00000000-0000-0000-0000-0000000000f2","cliente":{"nombre":"Ana","telefono":"11 5555-1234"},"descuento":{"tipo":"cupon","codigo":"REDES10"},"total_esperado":7650,"lineas":[{"producto_id":"00000000-0000-0000-0000-0000000000b1","cantidad":2,"mods":[{"producto_id":"00000000-0000-0000-0000-0000000000b1","tipo":"extra","extra_id":"00000000-0000-0000-0000-0000000000e1","cantidad":1}]},{"producto_id":"00000000-0000-0000-0000-0000000000b2","cantidad":1}]}'::jsonb)->>'id', (select id::text from ventas where client_uuid='00000000-0000-0000-0000-000000000101'), 'idempotente: misma venta');
select is((select count(*)::int from ventas), 1, 'no duplica');
select is((select count(*)::int from venta_lineas), 2, 'no duplica lineas');
select throws_ok($$select registrar_venta('{"client_uuid":"00000000-0000-0000-0000-000000000102","medio_pago_id":"00000000-0000-0000-0000-0000000000f2","total_esperado":1000,"lineas":[{"producto_id":"00000000-0000-0000-0000-0000000000b2","cantidad":1}]}'::jsonb)$$, 'TOTAL_CAMBIO');
select throws_ok($$select registrar_venta('{"client_uuid":"00000000-0000-0000-0000-000000000103","medio_pago_id":"00000000-0000-0000-0000-0000000000f2","lineas":[{"producto_id":"00000000-0000-0000-0000-0000000000b1","cantidad":1,"mods":[{"producto_id":"00000000-0000-0000-0000-0000000000b1","tipo":"quitar","insumo_id":"00000000-0000-0000-0000-0000000000a2"}]}]}'::jsonb)$$, 'MOD_INVALIDA', 'quitar jamon no removible');
select throws_ok($$select registrar_venta('{"client_uuid":"00000000-0000-0000-0000-000000000104","medio_pago_id":"00000000-0000-0000-0000-0000000000f2","lineas":[{"producto_id":"00000000-0000-0000-0000-0000000000b2","cantidad":1,"mods":[{"producto_id":"00000000-0000-0000-0000-0000000000b2","tipo":"extra","extra_id":"00000000-0000-0000-0000-0000000000e1"}]}]}'::jsonb)$$, 'MOD_INVALIDA', 'extra no permitido en gaseosa');
select throws_ok($$select registrar_venta('{"client_uuid":"00000000-0000-0000-0000-000000000105","medio_pago_id":"00000000-0000-0000-0000-0000000000f2","lineas":[{"producto_id":"00000000-0000-0000-0000-0000000000b2","cantidad":1,"mods":[{"producto_id":"00000000-0000-0000-0000-0000000000b1","tipo":"quitar","insumo_id":"00000000-0000-0000-0000-0000000000a4"}]}]}'::jsonb)$$, 'MOD_INVALIDA', 'mod de producto ajeno a la linea');
select is((registrar_venta('{"client_uuid":"00000000-0000-0000-0000-000000000106","medio_pago_id":"00000000-0000-0000-0000-0000000000f2","lineas":[{"producto_id":"00000000-0000-0000-0000-0000000000b1","cantidad":1,"mods":[{"producto_id":"00000000-0000-0000-0000-0000000000b1","tipo":"quitar","insumo_id":"00000000-0000-0000-0000-0000000000a4"}]}]}'::jsonb)->>'total')::numeric, 3000::numeric, 'quitar removible es valido');
select is((registrar_venta('{"client_uuid":"00000000-0000-0000-0000-000000000107","medio_pago_id":"00000000-0000-0000-0000-0000000000f2","lineas":[{"producto_id":"00000000-0000-0000-0000-0000000000b3","cantidad":1,"mods":[{"producto_id":"00000000-0000-0000-0000-0000000000b1","tipo":"extra","extra_id":"00000000-0000-0000-0000-0000000000e1","cantidad":2}]}]}'::jsonb)->>'total')::numeric, 5000::numeric, 'combo: extra sobre componente, 4000+2x500');
select throws_ok($$select registrar_venta('{"client_uuid":"00000000-0000-0000-0000-000000000108","medio_pago_id":"00000000-0000-0000-0000-0000000000f2","lineas":[]}'::jsonb)$$, 'PEDIDO_VACIO');
select throws_ok($$select registrar_venta('{"client_uuid":"00000000-0000-0000-0000-000000000109","medio_pago_id":"00000000-0000-0000-0000-0000000000f2","lineas":[{"producto_id":"00000000-0000-0000-0000-0000000000b4","cantidad":1}]}'::jsonb)$$, 'PRODUCTO_INACTIVO');
select throws_ok('select * from validar_cupon(''NOEXISTE'')', 'CUPON_INVALIDO');
select throws_ok('select * from validar_cupon(''viejo'')', 'CUPON_VENCIDO');
select is((select codigo from validar_cupon('redes10')), 'REDES10', 'sin distinguir mayusculas');
select throws_ok($$select registrar_venta('{"client_uuid":"00000000-0000-0000-0000-000000000110","medio_pago_id":"00000000-0000-0000-0000-0000000000f2","descuento":{"tipo":"excepcional","modo":"monto","valor":100},"lineas":[{"producto_id":"00000000-0000-0000-0000-0000000000b2","cantidad":1}]}'::jsonb)$$, 'MOTIVO_REQUERIDO');
select is((registrar_venta('{"client_uuid":"00000000-0000-0000-0000-000000000111","medio_pago_id":"00000000-0000-0000-0000-0000000000f2","descuento":{"tipo":"excepcional","modo":"monto","valor":9999,"motivo":"regalo"},"lineas":[{"producto_id":"00000000-0000-0000-0000-0000000000b2","cantidad":1}]}'::jsonb)->>'total')::numeric, 0::numeric, 'descuento monto mayor al subtotal: total 0');
select is((select descuento_monto from ventas where client_uuid='00000000-0000-0000-0000-000000000111'), 1500::numeric, 'descuento acotado al subtotal');
select is((registrar_venta('{"client_uuid":"00000000-0000-0000-0000-000000000112","medio_pago_id":"00000000-0000-0000-0000-0000000000f2","descuento":{"tipo":"excepcional","modo":"porcentaje","valor":15,"motivo":"amigo"},"lineas":[{"producto_id":"00000000-0000-0000-0000-0000000000b2","cantidad":1}]}'::jsonb)->>'total')::numeric, 1275::numeric, '15 por ciento de 1500 = 225');
select throws_ok($$select registrar_venta('{"client_uuid":"00000000-0000-0000-0000-000000000113","medio_pago_id":"00000000-0000-0000-0000-0000000000f1","paga_con":100,"lineas":[{"producto_id":"00000000-0000-0000-0000-0000000000b2","cantidad":1}]}'::jsonb)$$, 'PAGO_INSUFICIENTE');
select is((registrar_venta('{"client_uuid":"00000000-0000-0000-0000-000000000114","medio_pago_id":"00000000-0000-0000-0000-0000000000f1","paga_con":2000,"lineas":[{"producto_id":"00000000-0000-0000-0000-0000000000b2","cantidad":1}]}'::jsonb)->>'total')::numeric, 1500::numeric, 'efectivo suficiente');
select is((registrar_venta('{"client_uuid":"00000000-0000-0000-0000-000000000115","medio_pago_id":"00000000-0000-0000-0000-0000000000f2","paga_con":100,"lineas":[{"producto_id":"00000000-0000-0000-0000-0000000000b2","cantidad":1}]}'::jsonb)->>'total')::numeric, 1500::numeric, 'paga_con ignorado si no es efectivo');
select is((select count(*)::int from ventas where client_uuid='00000000-0000-0000-0000-000000000113'), 0, 'error no deja venta a medias');
select registrar_venta('{"client_uuid":"00000000-0000-0000-0000-000000000116","medio_pago_id":"00000000-0000-0000-0000-0000000000f2","cliente":{"telefono":"1155551234"},"lineas":[{"producto_id":"00000000-0000-0000-0000-0000000000b2","cantidad":1}]}'::jsonb);
select registrar_venta('{"client_uuid":"00000000-0000-0000-0000-000000000117","medio_pago_id":"00000000-0000-0000-0000-0000000000f2","cliente":{"nombre":"Ana B","telefono":"(11) 5555-1234"},"lineas":[{"producto_id":"00000000-0000-0000-0000-0000000000b2","cantidad":1}]}'::jsonb);
select is((select count(distinct cliente_id)::int from ventas where cliente_id is not null), 1, 'mismo telefono en distinto formato: mismo cliente');
select is((select count(*)::int from ventas where cliente_id is not null), 3, 'ventas enlazadas');
select registrar_venta('{"client_uuid":"00000000-0000-0000-0000-000000000118","medio_pago_id":"00000000-0000-0000-0000-0000000000f2","cliente":{"nombre":"Sin Tel"},"lineas":[{"producto_id":"00000000-0000-0000-0000-0000000000b2","cantidad":1}]}'::jsonb);
select is((select cliente_id from ventas where client_uuid='00000000-0000-0000-0000-000000000115'), null, 'sin datos: cliente null');
select isnt((select cliente_id from ventas where client_uuid='00000000-0000-0000-0000-000000000118'), null, 'solo nombre: cliente creado');
select is((select nombre from buscar_cliente('(11) 5555-1234')), 'Ana B', 'cajero encuentra por telefono, nombre actualizado');
select is((select count(*)::int from clientes), 0, 'cajero no lee clientes directo');
select throws_ok($$insert into ventas(caja_id,client_uuid,medio_pago_id) select id,gen_random_uuid(),'00000000-0000-0000-0000-0000000000f2' from cajas$$, '42501', null, 'sin escritura directa');
select is(has_function_privilege('authenticated','guardar_lineas_venta(uuid,jsonb)','execute'), false, 'guardar_lineas_venta no ejecutable');
select is(has_function_privilege('anon','registrar_venta(jsonb)','execute'), false, 'anon no registra');
reset role;
select is((select count(*)::int from clientes), 2, 'clientes: Ana y Sin Tel');
select throws_ok($$insert into cupones(codigo,tipo,valor) values ('X1',null,10)$$, '23502', null, 'cupon sin tipo rechazado');
select throws_ok($$insert into cupones(codigo,tipo,valor) values ('X2','monto',null)$$, '23502', null, 'cupon sin valor rechazado');
select throws_ok($$insert into insumos(nombre,unidad) values ('Sin unidad',null)$$, '23502', null, 'insumo sin unidad rechazado');
select throws_ok($$insert into perfiles(id,usuario,nombre,rol) select id,'x','x',null from auth.users limit 1$$, '23502', null, 'perfil sin rol rechazado');
select * from finish(); rollback;
