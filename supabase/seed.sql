-- Datos de ejemplo SOLO para desarrollo local (se carga con `supabase db reset`).
-- No abre ninguna caja.

-- Usuarios: encargado/encargado123 y cajero/cajero123
do $$
declare
  u record;
  v_id uuid;
begin
  for u in select * from (values
    ('encargado', 'Encargado', 'encargado', 'encargado123'),
    ('cajero', 'Cajero', 'cajero', 'cajero123')
  ) as t(usuario, nombre, rol, pass)
  loop
    v_id := gen_random_uuid();
    insert into auth.users (
      id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change
    ) values (
      v_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
      u.usuario || '@caja.local', extensions.crypt(u.pass, extensions.gen_salt('bf')), now(),
      '{"provider":"email","providers":["email"]}', '{}', now(), now(),
      '', '', '', ''
    );
    insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), v_id, v_id::text, 'email',
            jsonb_build_object('sub', v_id::text, 'email', u.usuario || '@caja.local', 'email_verified', true),
            now(), now(), now());
    insert into perfiles (id, usuario, nombre, rol) values (v_id, u.usuario, u.nombre, u.rol);
  end loop;
end $$;

insert into categorias (nombre, orden) values
  ('Sandwiches', 1), ('Hamburguesas', 2), ('Bebidas', 3);

insert into insumos (nombre, unidad, stock_minimo) values
  ('Jamón', 'g', 500),
  ('Queso', 'g', 500),
  ('Pan francés', 'unidad', 10),
  ('Pan de hamburguesa', 'unidad', 10),
  ('Carne de hamburguesa', 'unidad', 10),
  ('Lechuga', 'g', 200),
  ('Tomate', 'g', 300),
  ('Mayonesa', 'g', 200),
  ('Gaseosa 500 ml', 'unidad', 6),
  ('Agua 500 ml', 'unidad', 6);

-- Stock inicial como compras
insert into movimientos_insumo (insumo_id, cantidad, tipo, motivo)
select id, case nombre
    when 'Jamón' then 3000 when 'Queso' then 3000 when 'Pan francés' then 40
    when 'Pan de hamburguesa' then 40 when 'Carne de hamburguesa' then 40
    when 'Lechuga' then 1000 when 'Tomate' then 1500 when 'Mayonesa' then 1000
    else 24 end,
  'compra', 'Stock inicial (seed)'
from insumos;

insert into productos (nombre, categoria_id, precio, de_antemano, orden)
select p.nombre, c.id, p.precio, p.de_antemano, p.orden
from (values
  ('Jamón y queso en pan francés', 'Sandwiches', 4500, true, 1),
  ('Sandwich de jamón', 'Sandwiches', 3800, false, 2),
  ('Hamburguesa simple', 'Hamburguesas', 5200, false, 1),
  ('Gaseosa 500 ml', 'Bebidas', 1800, false, 1),
  ('Agua 500 ml', 'Bebidas', 1500, false, 2)
) as p(nombre, cat, precio, de_antemano, orden)
join categorias c on c.nombre = p.cat;

insert into receta_items (producto_id, insumo_id, cantidad, removible)
select p.id, i.id, r.cantidad, r.removible
from (values
  ('Jamón y queso en pan francés', 'Jamón', 150, false),
  ('Jamón y queso en pan francés', 'Queso', 100, false),
  ('Jamón y queso en pan francés', 'Pan francés', 1, false),
  ('Sandwich de jamón', 'Jamón', 100, false),
  ('Sandwich de jamón', 'Pan francés', 1, false),
  ('Sandwich de jamón', 'Lechuga', 20, true),
  ('Sandwich de jamón', 'Tomate', 30, true),
  ('Hamburguesa simple', 'Pan de hamburguesa', 1, false),
  ('Hamburguesa simple', 'Carne de hamburguesa', 1, false),
  ('Hamburguesa simple', 'Lechuga', 20, true),
  ('Hamburguesa simple', 'Tomate', 30, true),
  ('Gaseosa 500 ml', 'Gaseosa 500 ml', 1, false),
  ('Agua 500 ml', 'Agua 500 ml', 1, false)
) as r(producto, insumo, cantidad, removible)
join productos p on p.nombre = r.producto
join insumos i on i.nombre = r.insumo;

insert into extras (nombre, precio, insumo_id, cantidad_insumo)
select e.nombre, e.precio, i.id, e.cantidad
from (values
  ('Extra queso', 600, 'Queso', 50),
  ('Extra mayonesa', 200, 'Mayonesa', 15)
) as e(nombre, precio, insumo, cantidad)
join insumos i on i.nombre = e.insumo;

insert into producto_extras (producto_id, extra_id)
select p.id, e.id from productos p cross join extras e
where p.categoria_id in (select id from categorias where nombre in ('Sandwiches', 'Hamburguesas'));

insert into cupones (codigo, tipo, valor) values ('REDES10', 'porcentaje', 10);
