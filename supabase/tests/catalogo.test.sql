begin; \ir _helpers.psql
select plan(9);
-- cajero no puede crear productos; encargado sí
select tests.login(tests.crear_usuario('caje','cajero'));
select throws_ok($$insert into categorias(nombre) values ('X')$$, '42501');
select is((select count(*)::int from medios_pago), 5, 'cajero lee medios de pago');
reset role;
select tests.login(tests.crear_usuario('enca','encargado'));
select lives_ok($$insert into categorias(nombre) values ('Sandwiches')$$);
-- combo dentro de combo prohibido
insert into productos(id,nombre,precio,tipo) values ('00000000-0000-0000-0000-00000000c001','Combo A',100,'combo'),('00000000-0000-0000-0000-00000000c002','Combo B',100,'combo');
select throws_ok($$insert into combo_componentes values ('00000000-0000-0000-0000-00000000c001','00000000-0000-0000-0000-00000000c002',1)$$, 'COMBO_INVALIDO');
-- cupón: código único sin distinguir mayúsculas, porcentaje <= 100
insert into cupones(codigo,tipo,valor) values ('REDES10','porcentaje',10);
select throws_ok($$insert into cupones(codigo,tipo,valor) values ('redes10','monto',5)$$, '23505');
select throws_ok($$insert into cupones(codigo,tipo,valor) values ('X','porcentaje',150)$$, '23514');
-- columnas protegidas y sin delete
select throws_ok($$update perfiles set usuario='otro' where usuario='enca'$$, '42501');
select throws_ok($$delete from categorias$$, '42501');
-- perfil inactivo pierde permisos
update perfiles set activo=false where usuario='enca';
select is(es_encargado(), false);
select * from finish(); rollback;
