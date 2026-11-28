-- Catálogo, perfiles y permisos.
-- Errores de negocio: raise exception '<CODIGO>' con alguno de:
-- NO_AUTORIZADO, CAJA_YA_ABIERTA, SIN_CAJA_ABIERTA, CAJA_NO_ABIERTA, PEDIDO_VACIO,
-- PRODUCTO_INACTIVO, MOD_INVALIDA, TOTAL_CAMBIO, CUPON_INVALIDO, CUPON_VENCIDO,
-- MOTIVO_REQUERIDO, PAGO_INSUFICIENTE, PRODUCTO_NO_DE_ANTEMANO, CANTIDAD_INVALIDA,
-- VENTA_ANULADA, COMBO_INVALIDO.

create table perfiles (
  id uuid primary key references auth.users(id),
  usuario text unique not null,
  nombre text not null,
  rol text check (rol in ('cajero','encargado')),
  activo boolean not null default true,
  creado_en timestamptz not null default now()
);

create table categorias (
  id uuid primary key default gen_random_uuid(),
  nombre text unique not null,
  orden int not null default 0,
  activo boolean not null default true
);

create table insumos (
  id uuid primary key default gen_random_uuid(),
  nombre text unique not null,
  unidad text check (unidad in ('g','ml','unidad')),
  stock_minimo numeric(12,3) not null default 0,
  activo boolean not null default true
);

create table productos (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  categoria_id uuid references categorias(id),
  precio numeric(12,2) check (precio >= 0),
  tipo text not null default 'simple' check (tipo in ('simple','combo')),
  de_antemano boolean not null default false,
  activo boolean not null default true,
  orden int not null default 0
);

create table receta_items (
  producto_id uuid not null references productos(id),
  insumo_id uuid not null references insumos(id),
  cantidad numeric(12,3) not null check (cantidad > 0),
  removible boolean not null default false,
  primary key (producto_id, insumo_id)
);

create table extras (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  precio numeric(12,2) check (precio >= 0),
  insumo_id uuid null references insumos(id),
  cantidad_insumo numeric(12,3) not null default 0,
  activo boolean not null default true
);

create table producto_extras (
  producto_id uuid not null references productos(id),
  extra_id uuid not null references extras(id),
  primary key (producto_id, extra_id)
);

create table combo_componentes (
  combo_id uuid not null references productos(id),
  producto_id uuid not null references productos(id),
  cantidad int not null default 1 check (cantidad > 0),
  primary key (combo_id, producto_id)
);

create table medios_pago (
  id uuid primary key default gen_random_uuid(),
  nombre text unique not null,
  es_efectivo boolean not null default false,
  activo boolean not null default true,
  orden int not null default 0
);

insert into medios_pago (nombre, es_efectivo, orden) values
  ('Efectivo', true, 1),
  ('Débito', false, 2),
  ('Crédito', false, 3),
  ('Transferencia', false, 4),
  ('Mercado Pago', false, 5);

create table cupones (
  id uuid primary key default gen_random_uuid(),
  codigo text not null,
  tipo text check (tipo in ('porcentaje','monto')),
  valor numeric(12,2) check (valor > 0),
  vence_el date null,
  activo boolean not null default true,
  check (tipo <> 'porcentaje' or valor <= 100)
);
create unique index cupones_codigo_lower_uq on cupones (lower(codigo));

create table clientes (
  id uuid primary key default gen_random_uuid(),
  nombre text null,
  telefono text unique null,
  creado_en timestamptz not null default now()
);

-- Helpers de permisos
create function rol_actual() returns text
language sql stable security definer set search_path = public as $$
  select rol from perfiles where id = auth.uid() and activo
$$;

create function es_encargado() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select rol = 'encargado' from perfiles where id = auth.uid() and activo), false)
$$;

grant execute on function rol_actual(), es_encargado() to authenticated;

-- Combos: solo combos con componentes simples
create function validar_combo_componente() returns trigger
language plpgsql as $$
begin
  if not exists (select 1 from productos where id = new.combo_id and tipo = 'combo')
     or not exists (select 1 from productos where id = new.producto_id and tipo = 'simple') then
    raise exception 'COMBO_INVALIDO';
  end if;
  return new;
end $$;

create trigger combo_componentes_valida
before insert or update on combo_componentes
for each row execute function validar_combo_componente();

-- RLS
alter table perfiles enable row level security;
alter table categorias enable row level security;
alter table insumos enable row level security;
alter table productos enable row level security;
alter table receta_items enable row level security;
alter table extras enable row level security;
alter table producto_extras enable row level security;
alter table combo_componentes enable row level security;
alter table medios_pago enable row level security;
alter table cupones enable row level security;
alter table clientes enable row level security;

-- Los privilegios por defecto de Supabase dan ALL a anon/authenticated: se revocan y se otorga solo lo necesario.
revoke all on perfiles, categorias, insumos, productos, receta_items, extras,
  producto_extras, combo_componentes, medios_pago, cupones, clientes
  from anon, authenticated;

-- Catálogo: select con perfil activo; insert/update solo encargado; sin delete.
do $$
declare t text;
begin
  foreach t in array array['categorias','insumos','productos','receta_items','extras',
                           'producto_extras','combo_componentes','medios_pago','cupones']
  loop
    execute format('create policy %I on %I for select to authenticated using (rol_actual() is not null)', t || '_select', t);
    execute format('create policy %I on %I for insert to authenticated with check (es_encargado())', t || '_insert', t);
    execute format('create policy %I on %I for update to authenticated using (es_encargado()) with check (es_encargado())', t || '_update', t);
    execute format('grant select, insert, update on %I to authenticated', t);
  end loop;
end $$;

-- Perfiles
create policy perfiles_select on perfiles for select to authenticated
  using (id = auth.uid() or es_encargado());
create policy perfiles_update on perfiles for update to authenticated
  using (es_encargado()) with check (es_encargado());
grant select on perfiles to authenticated;
grant update (nombre, rol, activo) on perfiles to authenticated;

-- Clientes: lectura solo encargado; escritura por funciones
create policy clientes_select on clientes for select to authenticated
  using (es_encargado());
grant select on clientes to authenticated;
