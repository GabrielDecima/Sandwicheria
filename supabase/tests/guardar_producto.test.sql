begin; \ir _helpers.psql
select plan(8);
insert into insumos(id,nombre,unidad) values
  ('00000000-0000-0000-0000-0000000000a1','Pan','unidad'),
  ('00000000-0000-0000-0000-0000000000a2','Jamón','g');
insert into extras(id,nombre,precio) values ('00000000-0000-0000-0000-0000000000e1','Queso extra',500);

select tests.login(tests.crear_usuario('caje','cajero'));
select throws_ok($$select guardar_producto('{"nombre":"X","precio":1}')$$, 'NO_AUTORIZADO');
reset role;
select tests.login(tests.crear_usuario('enca','encargado'));

create temp table t_ids(id uuid);
grant all on t_ids to authenticated;
insert into t_ids select guardar_producto(jsonb_build_object('nombre','JyQ','precio',3000,'tipo','simple',
  'receta', jsonb_build_array(
     jsonb_build_object('insumo_id','00000000-0000-0000-0000-0000000000a1','cantidad',1,'removible',false),
     jsonb_build_object('insumo_id','00000000-0000-0000-0000-0000000000a2','cantidad',150,'removible',true)),
  'extras', jsonb_build_array('00000000-0000-0000-0000-0000000000e1')));
select is((select count(*)::int from receta_items where producto_id=(select id from t_ids)), 2, 'receta guardada');
select is((select count(*)::int from producto_extras where producto_id=(select id from t_ids)), 1, 'extras guardados');

-- editar reemplaza la receta
select guardar_producto(jsonb_build_object('id',(select id from t_ids),'nombre','JyQ','precio',3200,'tipo','simple',
  'receta', jsonb_build_array(jsonb_build_object('insumo_id','00000000-0000-0000-0000-0000000000a2','cantidad',100))));
select is((select cantidad from receta_items where producto_id=(select id from t_ids)), 100::numeric(12,3), 'receta reemplazada');
select is((select count(*)::int from producto_extras where producto_id=(select id from t_ids)), 0, 'extras reemplazados');
select is((select precio from productos where id=(select id from t_ids)), 3200::numeric(12,2), 'precio actualizado');

select throws_ok($$select guardar_producto('{"nombre":"Combo","precio":1,"tipo":"combo","componentes":[]}')$$, 'COMBO_INVALIDO');
select throws_ok($$select guardar_producto('{"nombre":"  ","precio":1}')$$, 'NOMBRE_REQUERIDO');
select * from finish(); rollback;
