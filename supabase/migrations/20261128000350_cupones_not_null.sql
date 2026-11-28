-- Columnas de catálogo que deben ser obligatorias (pendientes de Task 2).
alter table cupones alter column tipo set not null;
alter table cupones alter column valor set not null;
alter table perfiles alter column rol set not null;
alter table insumos alter column unidad set not null;
