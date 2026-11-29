-- Guardar un producto con su receta, extras permitidos o componentes en una sola transacción.
-- Las tablas de relación no permiten DELETE desde el cliente, así que el reemplazo se hace aquí.
-- Errores nuevos: NOMBRE_REQUERIDO, PRODUCTO_NO_ENCONTRADO.
create function guardar_producto(p jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid := nullif(p->>'id', '')::uuid;
  v_tipo text := coalesce(p->>'tipo', 'simple');
  v_nombre text := btrim(coalesce(p->>'nombre', ''));
begin
  if not es_encargado() then raise exception 'NO_AUTORIZADO'; end if;
  if v_nombre = '' then raise exception 'NOMBRE_REQUERIDO'; end if;
  if v_tipo = 'combo' and jsonb_array_length(coalesce(p->'componentes', '[]'::jsonb)) = 0 then
    raise exception 'COMBO_INVALIDO';
  end if;

  if v_id is null then
    insert into productos (nombre, categoria_id, precio, tipo, de_antemano, activo)
    values (v_nombre, nullif(p->>'categoria_id', '')::uuid, (p->>'precio')::numeric, v_tipo,
            coalesce((p->>'de_antemano')::boolean, false), coalesce((p->>'activo')::boolean, true))
    returning id into v_id;
  else
    update productos set nombre = v_nombre,
      categoria_id = nullif(p->>'categoria_id', '')::uuid,
      precio = (p->>'precio')::numeric,
      tipo = v_tipo,
      de_antemano = coalesce((p->>'de_antemano')::boolean, false),
      activo = coalesce((p->>'activo')::boolean, true)
    where id = v_id;
    if not found then raise exception 'PRODUCTO_NO_ENCONTRADO'; end if;
  end if;

  delete from receta_items where producto_id = v_id;
  delete from producto_extras where producto_id = v_id;
  delete from combo_componentes where combo_id = v_id;

  if v_tipo = 'simple' then
    insert into receta_items (producto_id, insumo_id, cantidad, removible)
    select v_id, r.insumo_id, r.cantidad, coalesce(r.removible, false)
    from jsonb_to_recordset(coalesce(p->'receta', '[]'::jsonb))
      as r(insumo_id uuid, cantidad numeric, removible boolean);
    insert into producto_extras (producto_id, extra_id)
    select v_id, e::uuid from jsonb_array_elements_text(coalesce(p->'extras', '[]'::jsonb)) e;
  else
    insert into combo_componentes (combo_id, producto_id, cantidad)
    select v_id, c.producto_id, c.cantidad
    from jsonb_to_recordset(p->'componentes') as c(producto_id uuid, cantidad int);
  end if;

  return v_id;
end $$;
revoke execute on function guardar_producto(jsonb) from public, anon;
grant execute on function guardar_producto(jsonb) to authenticated;
