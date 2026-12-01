begin; \ir _helpers.psql
select plan(15);

select tests.crear_usuario('caje','cajero') as cajero \gset

insert into insumos(id,nombre,unidad) values
  ('00000000-0000-0000-0000-0000000000a1','Pan','unidad'),
  ('00000000-0000-0000-0000-0000000000a2','Jamón','g'),
  ('00000000-0000-0000-0000-0000000000a3','Queso','g'),
  ('00000000-0000-0000-0000-0000000000a4','Tomate','g'),
  ('00000000-0000-0000-0000-0000000000a5','Gaseosa 500','unidad');
insert into productos(id,nombre,precio,tipo,de_antemano) values
  ('00000000-0000-0000-0000-0000000000b1','JyQ',3000,'simple',true),
  ('00000000-0000-0000-0000-0000000000b2','Gaseosa',1500,'simple',false),
  ('00000000-0000-0000-0000-0000000000b3','Combo',4000,'combo',false);
insert into receta_items(producto_id,insumo_id,cantidad,removible) values
  ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000a1',1,false),
  ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000a2',150,false),
  ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000a3',100,false),
  ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000a4',20,true),
  ('00000000-0000-0000-0000-0000000000b2','00000000-0000-0000-0000-0000000000a5',1,false);
insert into combo_componentes(combo_id,producto_id) values
  ('00000000-0000-0000-0000-0000000000b3','00000000-0000-0000-0000-0000000000b1'),
  ('00000000-0000-0000-0000-0000000000b3','00000000-0000-0000-0000-0000000000b2');
insert into extras(id,nombre,precio,insumo_id,cantidad_insumo) values
  ('00000000-0000-0000-0000-0000000000e1','Queso extra',500,'00000000-0000-0000-0000-0000000000a3',50);
insert into producto_extras(producto_id,extra_id) values
  ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000e1');
insert into medios_pago(id,nombre,es_efectivo) values ('00000000-0000-0000-0000-0000000000f2','Tarj test',false);

create function tests.neto_venta_insumo(p_venta uuid, p_insumo uuid) returns numeric
language sql as $$
  select coalesce(sum(cantidad), 0) from movimientos_insumo where venta_id = p_venta and insumo_id = p_insumo
$$;
create function tests.neto_venta_preparado(p_venta uuid, p_producto uuid) returns numeric
language sql as $$
  select coalesce(sum(cantidad), 0) from movimientos_preparado where venta_id = p_venta and producto_id = p_producto
$$;

select tests.login(:'cajero');
select abrir_caja(0);
select registrar_preparacion('00000000-0000-0000-0000-0000000000b1', 1);
-- 3 JyQ con 1 preparado: se rechaza, no se arman al momento
select throws_ok($$select registrar_venta('{"client_uuid":"00000000-0000-0000-0000-000000000201","medio_pago_id":"00000000-0000-0000-0000-0000000000f2","lineas":[{"producto_id":"00000000-0000-0000-0000-0000000000b1","cantidad":3}]}'::jsonb)$$, 'SIN_PREPARADOS', 'no se vende más de lo preparado');
-- 1 JyQ con 1 preparado: sale del preparado, sin tocar insumos
select registrar_venta('{"client_uuid":"00000000-0000-0000-0000-000000000211","medio_pago_id":"00000000-0000-0000-0000-0000000000f2","lineas":[{"producto_id":"00000000-0000-0000-0000-0000000000b1","cantidad":1}]}'::jsonb);
reset role;
select is((select disponibles from stock_preparados where producto_id='00000000-0000-0000-0000-0000000000b1'), 0, 'preparados en 0');
select is(tests.neto_venta_insumo((select id from ventas where client_uuid='00000000-0000-0000-0000-000000000211'), '00000000-0000-0000-0000-0000000000a2'), 0::numeric, 'no se descuenta receta');
select is(tests.neto_venta_preparado((select id from ventas where client_uuid='00000000-0000-0000-0000-000000000211'), '00000000-0000-0000-0000-0000000000b1'), -1::numeric, '1 salió de preparados');

-- "sin tomate" también sale de preparados
select tests.login(:'cajero');
select registrar_preparacion('00000000-0000-0000-0000-0000000000b1', 5);
select registrar_venta('{"client_uuid":"00000000-0000-0000-0000-000000000202","medio_pago_id":"00000000-0000-0000-0000-0000000000f2","lineas":[{"producto_id":"00000000-0000-0000-0000-0000000000b1","cantidad":1,"mods":[{"producto_id":"00000000-0000-0000-0000-0000000000b1","tipo":"quitar","insumo_id":"00000000-0000-0000-0000-0000000000a4"}]}]}'::jsonb);
reset role;
select is((select disponibles from stock_preparados where producto_id='00000000-0000-0000-0000-0000000000b1'), 4, 'sin tomate sale de preparados');
select is(tests.neto_venta_insumo((select id from ventas where client_uuid='00000000-0000-0000-0000-000000000202'), '00000000-0000-0000-0000-0000000000a4'), 0::numeric, 'tomate no se descuenta');
select is(tests.neto_venta_insumo((select id from ventas where client_uuid='00000000-0000-0000-0000-000000000202'), '00000000-0000-0000-0000-0000000000a2'), 0::numeric, 'receta no se descuenta');

-- extra se descuenta aunque venga de preparado
select tests.login(:'cajero');
select registrar_venta('{"client_uuid":"00000000-0000-0000-0000-000000000203","medio_pago_id":"00000000-0000-0000-0000-0000000000f2","lineas":[{"producto_id":"00000000-0000-0000-0000-0000000000b1","cantidad":1,"mods":[{"producto_id":"00000000-0000-0000-0000-0000000000b1","tipo":"extra","extra_id":"00000000-0000-0000-0000-0000000000e1","cantidad":2}]}]}'::jsonb);
reset role;
select is(tests.neto_venta_insumo((select id from ventas where client_uuid='00000000-0000-0000-0000-000000000203'), '00000000-0000-0000-0000-0000000000a3'), -100::numeric, '2x50 g; el sandwich salió de preparados');

-- combo x 2 descuenta componentes (3 preparados -> 1)
select tests.login(:'cajero');
select registrar_venta('{"client_uuid":"00000000-0000-0000-0000-000000000204","medio_pago_id":"00000000-0000-0000-0000-0000000000f2","lineas":[{"producto_id":"00000000-0000-0000-0000-0000000000b3","cantidad":2}]}'::jsonb);
-- otro combo x 2 con 1 preparado: se rechaza
select throws_ok($$select registrar_venta('{"client_uuid":"00000000-0000-0000-0000-000000000205","medio_pago_id":"00000000-0000-0000-0000-0000000000f2","lineas":[{"producto_id":"00000000-0000-0000-0000-0000000000b3","cantidad":2}]}'::jsonb)$$, 'SIN_PREPARADOS', 'combo sin preparados suficientes se rechaza');
reset role;
select is(tests.neto_venta_insumo((select id from ventas where client_uuid='00000000-0000-0000-0000-000000000204'), '00000000-0000-0000-0000-0000000000a5'), -2::numeric, 'combo x2: 2 gaseosas');
select is((select disponibles from stock_preparados where producto_id='00000000-0000-0000-0000-0000000000b1'), 1, '3 - 2');

-- revertir deja neto cero
select revertir_stock_venta((select id from ventas where client_uuid='00000000-0000-0000-0000-000000000204'));
select is(tests.neto_venta_insumo((select id from ventas where client_uuid='00000000-0000-0000-0000-000000000204'), '00000000-0000-0000-0000-0000000000a5'), 0::numeric, 'insumo neto cero');
select is((select disponibles from stock_preparados where producto_id='00000000-0000-0000-0000-0000000000b1'), 3, 'preparados devueltos');
-- revertir dos veces sigue en neto cero
select revertir_stock_venta((select id from ventas where client_uuid='00000000-0000-0000-0000-000000000204'));
select is((select disponibles from stock_preparados where producto_id='00000000-0000-0000-0000-0000000000b1'), 3, 'revertir es idempotente');
select is(has_function_privilege('authenticated','aplicar_stock_venta(uuid)','execute') or has_function_privilege('authenticated','revertir_stock_venta(uuid)','execute'), false, 'funciones internas no ejecutables');
select * from finish(); rollback;
