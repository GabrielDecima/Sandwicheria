begin; \ir _helpers.psql
select plan(17);

select tests.crear_usuario('caje','cajero') as cajero \gset
select tests.crear_usuario('enca','encargado') as encargado \gset

insert into productos(id,nombre,precio,tipo,de_antemano) values
  ('00000000-0000-0000-0000-0000000000b1','JyQ',3000,'simple',true),
  ('00000000-0000-0000-0000-0000000000b2','Gaseosa',2000,'simple',false),
  ('00000000-0000-0000-0000-0000000000b3','Alfajor',1000,'simple',false),
  ('00000000-0000-0000-0000-0000000000b4','Tostado',3500,'simple',true);
insert into medios_pago(id,nombre,es_efectivo) values
  ('00000000-0000-0000-0000-0000000000f1','Efec test',true),
  ('00000000-0000-0000-0000-0000000000f2','Deb test',false);

select tests.login(:'cajero');
select throws_ok($$select resumen_caja(gen_random_uuid())$$, 'CAJA_NO_ABIERTA', 'resumen de caja inexistente');
select abrir_caja(10000) as caja \gset
-- b1 es de antemano: solo se vende si hay preparado
select registrar_preparacion('00000000-0000-0000-0000-0000000000b1', 1);
select registrar_venta('{"client_uuid":"00000000-0000-0000-0000-000000000201","medio_pago_id":"00000000-0000-0000-0000-0000000000f1","lineas":[{"producto_id":"00000000-0000-0000-0000-0000000000b1","cantidad":1}]}'::jsonb);
select registrar_venta('{"client_uuid":"00000000-0000-0000-0000-000000000202","medio_pago_id":"00000000-0000-0000-0000-0000000000f2","lineas":[{"producto_id":"00000000-0000-0000-0000-0000000000b2","cantidad":1}]}'::jsonb);
select registrar_venta('{"client_uuid":"00000000-0000-0000-0000-000000000203","medio_pago_id":"00000000-0000-0000-0000-0000000000f1","lineas":[{"producto_id":"00000000-0000-0000-0000-0000000000b3","cantidad":1}]}'::jsonb);
reset role;
update ventas set estado = 'anulada' where client_uuid = '00000000-0000-0000-0000-000000000203';
select tests.login(:'cajero');

select is((resumen_caja(:'caja')->>'efectivo_esperado')::numeric, 13000::numeric, 'esperado = inicial + efectivo, sin anuladas');
select is((resumen_caja(:'caja')->>'ventas_efectivo')::numeric, 3000::numeric, 'ventas en efectivo');
select is((resumen_caja(:'caja')->>'total_ventas')::numeric, 5000::numeric, 'total ventas sin anuladas');
select is((resumen_caja(:'caja')->>'cantidad_ventas')::int, 2, 'cantidad sin anuladas');
select is(jsonb_array_length(resumen_caja(:'caja')->'por_medio'), 2, 'dos medios');

select registrar_preparacion('00000000-0000-0000-0000-0000000000b1', 4);
select registrar_preparacion('00000000-0000-0000-0000-0000000000b4', 2);
select is((cerrar_caja(:'caja', 12800, '[{"producto_id":"00000000-0000-0000-0000-0000000000b1","cantidad_real":3,"accion":"descartar"},{"producto_id":"00000000-0000-0000-0000-0000000000b4","cantidad_real":5,"accion":"conservar"}]'::jsonb)->>'diferencia')::numeric, -200::numeric, 'diferencia = contado - esperado');
select is((select disponibles from stock_preparados where producto_id='00000000-0000-0000-0000-0000000000b1'), 0, 'descartado queda en 0');
select is((select -sum(cantidad)::int from movimientos_preparado where tipo='desperdicio'), 3, 'desperdicio registrado');
select is((select count(*)::int from movimientos_preparado where tipo='desperdicio' and caja_id = :'caja'), 1, 'desperdicio con caja_id');
select is((select -sum(cantidad)::int from movimientos_preparado where tipo='ajuste' and producto_id='00000000-0000-0000-0000-0000000000b1'), 1, 'ajuste por la diferencia (4 en sistema, 3 reales)');
select is((select disponibles from stock_preparados where producto_id='00000000-0000-0000-0000-0000000000b4'), 5, 'conservado queda con la cantidad real');
select is((select abierta_por is not null and cerrada_por is not null and efectivo_contado = 12800 and resumen_cierre is not null from cajas where id=:'caja'), true, 'caja cerrada con datos');
select throws_ok(format('select cerrar_caja(%L, 0, ''[]'')', :'caja'), 'CAJA_NO_ABIERTA', 'no se cierra dos veces');
select lives_ok('select abrir_caja(0)', 'se puede abrir otra caja despues del cierre');
reset role;
select set_config('request.jwt.claims', '', true);
select throws_ok($$select cerrar_caja(gen_random_uuid(), 0, '[]')$$, 'NO_AUTORIZADO', 'sin perfil no cierra');
select is(has_function_privilege('anon','cerrar_caja(uuid,numeric,jsonb)','execute'), false, 'anon no cierra');
select * from finish(); rollback;
