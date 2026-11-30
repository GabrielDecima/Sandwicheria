import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { CATALOGO_KEY } from './catalogo'

export type TablaAdmin = 'categorias' | 'insumos' | 'extras' | 'cupones' | 'medios_pago' | 'productos'
export type Fila = Record<string, unknown> & { id?: string; activo?: boolean }

export const adminKey = (tabla: TablaAdmin) => ['admin', tabla] as const

export async function listar(tabla: TablaAdmin): Promise<Fila[]> {
  const orden = tabla === 'medios_pago' || tabla === 'categorias' ? 'orden' : 'nombre'
  const { data, error } = await supabase.from(tabla).select('*').order(tabla === 'cupones' ? 'codigo' : orden)
  if (error) throw error
  return (data ?? []) as Fila[]
}

export function useListaAdmin(tabla: TablaAdmin) {
  return useQuery({ queryKey: adminKey(tabla), queryFn: () => listar(tabla) })
}

/** Inserta si la fila no tiene id; si lo tiene, actualiza. */
export async function guardarFila(tabla: TablaAdmin, fila: Fila): Promise<void> {
  const { id, ...datos } = fila
  const { error } = id
    ? await supabase.from(tabla).update(datos).eq('id', id)
    : await supabase.from(tabla).insert(datos)
  if (error) throw error
}

export type ItemReceta = { insumo_id: string; cantidad: number; removible: boolean }
export type Componente = { producto_id: string; cantidad: number }
export type ProductoEdicion = {
  id?: string
  nombre: string
  categoria_id: string | null
  precio: number
  tipo: 'simple' | 'combo'
  de_antemano: boolean
  activo: boolean
  receta: ItemReceta[]
  extras: string[]
  componentes: Componente[]
}

/** Guarda el producto con su receta, extras o componentes en una sola transacción (RPC guardar_producto). */
export async function guardarProducto(p: ProductoEdicion): Promise<string> {
  const { data, error } = await supabase.rpc('guardar_producto', { p })
  if (error) throw error
  return data as string
}

export async function obtenerProducto(id: string): Promise<ProductoEdicion> {
  const [prod, receta, extras, comps] = await Promise.all([
    supabase.from('productos').select('*').eq('id', id).single(),
    supabase.from('receta_items').select('insumo_id,cantidad,removible').eq('producto_id', id),
    supabase.from('producto_extras').select('extra_id').eq('producto_id', id),
    supabase.from('combo_componentes').select('producto_id,cantidad').eq('combo_id', id),
  ])
  for (const r of [prod, receta, extras, comps]) if (r.error) throw r.error
  const f = prod.data as Fila
  return {
    id,
    nombre: String(f.nombre),
    categoria_id: (f.categoria_id as string | null) ?? null,
    precio: Number(f.precio ?? 0),
    tipo: f.tipo as 'simple' | 'combo',
    de_antemano: Boolean(f.de_antemano),
    activo: Boolean(f.activo),
    receta: (receta.data ?? []).map((r) => ({ insumo_id: r.insumo_id, cantidad: Number(r.cantidad), removible: r.removible })),
    extras: (extras.data ?? []).map((e) => e.extra_id as string),
    componentes: (comps.data ?? []).map((c) => ({ producto_id: c.producto_id, cantidad: Number(c.cantidad) })),
  }
}

/** Después de guardar: refresca la lista de admin y el catálogo de la pantalla de venta. */
export function useRefrescarAdmin() {
  const qc = useQueryClient()
  return (tabla: TablaAdmin) => {
    void qc.invalidateQueries({ queryKey: adminKey(tabla) })
    void qc.invalidateQueries({ queryKey: CATALOGO_KEY })
  }
}

// ---- Usuarios (Edge Function `usuarios`) ----

export type Usuario = { id: string; usuario: string; nombre: string; rol: 'cajero' | 'encargado'; activo: boolean }

export async function listarUsuarios(): Promise<Usuario[]> {
  const { data, error } = await supabase.from('perfiles').select('id,usuario,nombre,rol,activo').order('usuario')
  if (error) throw error
  return (data ?? []) as Usuario[]
}

export type AccionUsuario =
  | { accion: 'crear'; usuario: string; nombre: string; rol: 'cajero' | 'encargado'; password: string }
  | { accion: 'cambiar_password'; usuario_id: string; password: string }
  | { accion: 'activar' | 'desactivar'; usuario_id: string }

/** Llama a la Edge Function; si responde `{error:'CODIGO'}` lanza Error('CODIGO') para que lo traduzca mensajeError. */
export async function gestionarUsuario(body: AccionUsuario): Promise<void> {
  const { error } = await supabase.functions.invoke('usuarios', { body })
  if (!error) return
  const ctx = (error as { context?: unknown }).context
  if (ctx instanceof Response) {
    const cuerpo = (await ctx.clone().json().catch(() => null)) as { error?: string } | null
    if (cuerpo?.error) throw new Error(cuerpo.error)
  }
  throw error
}
