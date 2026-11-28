begin; \ir _helpers.psql
select plan(14);

select tests.crear_usuario('caje','cajero') as cajero \gset
select tests.crear_usuario('enca','encargado') as encargado \gset

insert into insumos(id,nombre,unidad,stock_minimo) values
  ('00000000-0000-0000-0000-0000000000a1','Pan','unidad',10),
  ('00000000-0000-0000-0000-0000000000a2','Jamón','g',500),
  ('00000000-0000-0000-0000-0000000000a3','Queso','g',500);
insert into productos(id,nombre,precio,de_antemano) values
  ('00000000-0000-0000-0000-0000000000b1','JyQ',1500,true),
  ('00000000-0000-0000-0000-0000000000b2','Milanesa',2500,false);
insert into receta_items(producto_id,insumo_id,cantidad) values
  ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000a1',1),
  ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000a2',150),
  ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000a3',100);

select tests.login(:'cajero');
select registrar_compra('00000000-0000-0000-0000-0000000000a2', 3000);
select is((select stock from stock_insumos where insumo_id='00000000-0000-0000-0000-0000000000a2'), 3000::numeric, 'compra suma stock');
select throws_ok($$select registrar_compra('00000000-0000-0000-0000-0000000000a2', 0)$$, 'CANTIDAD_INVALIDA');
select registrar_preparacion('00000000-0000-0000-0000-0000000000b1', 20);
select is((select stock from stock_insumos where insumo_id='00000000-0000-0000-0000-0000000000a2'), 0::numeric, '20×150 g descontados');
select is((select stock from stock_insumos where insumo_id='00000000-0000-0000-0000-0000000000a1'), -20::numeric, 'stock puede quedar negativo');
select is((select negativo from stock_insumos where insumo_id='00000000-0000-0000-0000-0000000000a1'), true, 'marca negativo');
select is((select disponibles from stock_preparados where producto_id='00000000-0000-0000-0000-0000000000b1'), 20, 'preparados disponibles');
select is((select count(*)::int from stock_preparados), 1, 'solo productos de antemano');
select throws_ok($$select registrar_preparacion('00000000-0000-0000-0000-0000000000b1', 0)$$, 'CANTIDAD_INVALIDA');
select throws_ok($$select registrar_preparacion('00000000-0000-0000-0000-0000000000b2', 1)$$, 'PRODUCTO_NO_DE_ANTEMANO');
select throws_ok($$select ajustar_stock('00000000-0000-0000-0000-0000000000a1', 5, 'conteo')$$, 'NO_AUTORIZADO');
select throws_ok($$insert into movimientos_insumo(insumo_id,cantidad,tipo) values ('00000000-0000-0000-0000-0000000000a1', 5, 'ajuste')$$, '42501');
reset role;

select tests.login(:'encargado');
select throws_ok($$select ajustar_stock('00000000-0000-0000-0000-0000000000a1', 5, '')$$, 'MOTIVO_REQUERIDO');
select ajustar_stock('00000000-0000-0000-0000-0000000000a1', 5, 'conteo');
select is((select stock from stock_insumos where insumo_id='00000000-0000-0000-0000-0000000000a1'), 5::numeric, 'ajuste llega a lo contado');
select is((select en_alerta from stock_insumos where insumo_id='00000000-0000-0000-0000-0000000000a3'), true, 'queso -2000 < mínimo 500');
select * from finish(); rollback;
