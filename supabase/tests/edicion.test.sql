begin; \ir _helpers.psql
select plan(23);

select tests.crear_usuario('caje','cajero') as cajero \gset
select tests.crear_usuario('enca','encargado') as encargado \gset

insert into insumos(id,nombre,unidad) values
  ('00000000-0000-0000-0000-0000000000a1','Pan','unidad'),
  ('00000000-0000-0000-0000-0000000000a2','Jamón','g');
insert into productos(id,nombre,precio,tipo,de_antemano) values
  ('00000000-0000-0000-0000-0000000000b1','JyQ',3000,'simple',false);
insert into receta_items(producto_id,insumo_id,cantidad,removible) values
  ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000a1',1,false),
  ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000a2',150,false);
insert into extras(id,nombre,precio,insumo_id,cantidad_insumo) values
  ('00000000-0000-0000-0000-0000000000e1','Queso extra',500,'00000000-0000-0000-0000-0000000000a2',50);
insert into producto_extras(producto_id,extra_id) values
  ('00000000-0000-0000-0000-0000000000b1','00000000-0000-0000-0000-0000000000e1');
insert into medios_pago(id,nombre,es_efectivo) values ('00000000-0000-0000-0000-0000000000f2','Tarj test',false);

create function tests.neto_venta_insumo(p_venta uuid, p_insumo uuid) returns numeric
language sql as $$
  select coalesce(sum(cantidad), 0) from movimientos_insumo where venta_id = p_venta and insumo_id = p_insumo
$$;

grant usage on schema tests to authenticated;
select tests.login(:'cajero');
select abrir_caja(0) as caja \gset
select registrar_venta('{"client_uuid":"00000000-0000-0000-0000-000000000201","medio_pago_id":"00000000-0000-0000-0000-0000000000f2","lineas":[{"producto_id":"00000000-0000-0000-0000-0000000000b1","cantidad":1}]}'::jsonb)->>'id' as v1 \gset
select registrar_venta('{"client_uuid":"00000000-0000-0000-0000-000000000202","medio_pago_id":"00000000-0000-0000-0000-0000000000f2","lineas":[{"producto_id":"00000000-0000-0000-0000-0000000000b1","cantidad":1,"mods":[{"producto_id":"00000000-0000-0000-0000-0000000000b1","tipo":"extra","extra_id":"00000000-0000-0000-0000-0000000000e1"}]}]}'::jsonb)->>'id' as v2 \gset

-- cajero: no anula ni edita, pero sí ve el detalle
select throws_ok(format('select anular_venta(%L, %L)', :'v1', 'x'), 'NO_AUTORIZADO', 'cajero no anula');
select throws_ok(format('select editar_venta(%L, %L)', :'v1', '{}'), 'NO_AUTORIZADO', 'cajero no edita');
select is(jsonb_array_length(venta_detalle(:'v2')->'lineas'), 1, 'cajero ve el detalle');
select is(venta_detalle(:'v2')->'lineas'->0->'mods'->0->>'extra_nombre', 'Queso extra', 'detalle con nombres de mods');
select is(venta_detalle(:'v2')->'lineas'->0->>'producto_nombre', 'JyQ', 'detalle con nombre de producto');
select is((select count(*)::int from auditoria), 0, 'cajero no lee auditoría');

-- encargado: anula
reset role;
select tests.login(:'encargado');
select throws_ok(format('select anular_venta(%L, %L)', :'v1', ''), 'MOTIVO_REQUERIDO', 'motivo requerido');
select anular_venta(:'v1', 'cliente se arrepintió');
select is(tests.neto_venta_insumo(:'v1', '00000000-0000-0000-0000-0000000000a2'), 0::numeric, 'stock devuelto');
select is((select estado from ventas where id = :'v1'), 'anulada', 'estado anulada');
select throws_ok(format('select anular_venta(%L, %L)', :'v1', 'x'), 'VENTA_ANULADA', 'no se anula dos veces');
select throws_ok(format('select editar_venta(%L, %L)', :'v1', '{}'), 'VENTA_ANULADA', 'no se edita una anulada');
select is((select count(*)::int from auditoria where registro_id = :'v1' and accion = 'anular'), 1, 'auditoría de anulación');

-- editar: 1 JyQ con extra (v2, 3500) -> 2 JyQ sin extra (6000)
select throws_ok(format('select editar_venta(%L, %L)', :'v2',
  '{"medio_pago_id":"00000000-0000-0000-0000-0000000000f2","total_esperado":1,"lineas":[{"producto_id":"00000000-0000-0000-0000-0000000000b1","cantidad":2}]}'),
  'TOTAL_CAMBIO', 'total esperado distinto');
select is((select editada from ventas where id = :'v2'), false, 'el rechazo no deja cambios');
select editar_venta(:'v2', '{"medio_pago_id":"00000000-0000-0000-0000-0000000000f2","lineas":[{"producto_id":"00000000-0000-0000-0000-0000000000b1","cantidad":2}]}'::jsonb);
select is((select total from ventas where id = :'v2'), 6000::numeric, 'total recalculado');
select is(tests.neto_venta_insumo(:'v2', '00000000-0000-0000-0000-0000000000a2'), -300::numeric, 'stock de la nueva venta');
select is((select editada from ventas where id = :'v2'), true, 'marcada como editada');
select ok((select antes->'lineas' is not null and despues->'lineas' is not null
                  and antes->'lineas'->0->'mods'->0 is not null
           from auditoria where registro_id = :'v2' and accion = 'editar'), 'auditoría con antes y después');

-- editar sin tocar el cliente: lo conserva
select registrar_venta('{"client_uuid":"00000000-0000-0000-0000-000000000203","medio_pago_id":"00000000-0000-0000-0000-0000000000f2","cliente":{"nombre":"Ana","telefono":"1155551234"},"lineas":[{"producto_id":"00000000-0000-0000-0000-0000000000b1","cantidad":1}]}'::jsonb)->>'id' as v3 \gset
select ok((select cliente_id is not null from ventas where id = :'v3'), 'la venta nace con cliente');
select editar_venta(:'v3', '{"medio_pago_id":"00000000-0000-0000-0000-0000000000f2","lineas":[{"producto_id":"00000000-0000-0000-0000-0000000000b1","cantidad":2}]}'::jsonb);
select ok((select cliente_id is not null from ventas where id = :'v3'), 'editar sin clave cliente conserva el cliente');
select editar_venta(:'v3', '{"medio_pago_id":"00000000-0000-0000-0000-0000000000f2","cliente":null,"lineas":[{"producto_id":"00000000-0000-0000-0000-0000000000b1","cantidad":1}]}'::jsonb);
select ok((select cliente_id is not null from ventas where id = :'v3'), 'cliente null en el payload tampoco lo borra');

-- editar con la caja cerrada: marca la caja y no toca el resumen
select cerrar_caja(:'caja', 0, '[]');
select editar_venta(:'v2', '{"medio_pago_id":"00000000-0000-0000-0000-0000000000f2","lineas":[{"producto_id":"00000000-0000-0000-0000-0000000000b1","cantidad":1}]}'::jsonb);
select is((select modificada_post_cierre from cajas where id = :'caja'), true, 'caja marcada como modificada');
select is((select (resumen_cierre->>'total_ventas')::numeric from cajas where id = :'caja'), 9000::numeric, 'resumen_cierre intacto');
select * from finish(); rollback;
