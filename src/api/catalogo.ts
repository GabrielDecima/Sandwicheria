import { useQuery } from '@tanstack/react-query'
import type { ComponenteCatalogo, ExtraCatalogo, ProductoCatalogo, Removible } from '../domain/pedido'
import { supabase } from '../lib/supabase'

export const CATALOGO_KEY = ['catalogo'] as const

export type Categoria = { id: string; nombre: string }
export type MedioPago = { id: string; nombre: string; esEfectivo: boolean }
export type Catalogo = {
  categorias: Categoria[]
  productos: ProductoCatalogo[]
  mediosPago: MedioPago[]
  /** Unidades hechas de antemano disponibles, por producto. */
  preparados: Record<string, number>
}

type FilaProducto = {
  id: string
  nombre: string
  categoria_id: string | null
  precio: string | number | null
  tipo: 'simple' | 'combo'
  de_antemano: boolean
  activo: boolean
}
type FilaReceta = { producto_id: string; insumo_id: string; insumos: { nombre: string } | null }
type FilaProductoExtra = {
  producto_id: string
  extras: { id: string; nombre: string; precio: string | number | null; activo: boolean } | null
}
type FilaComponente = { combo_id: string; producto_id: string; cantidad: number }

function agrupar<T, V>(filas: T[], clave: (f: T) => string, valor: (f: T) => V | null): Map<string, V[]> {
  const m = new Map<string, V[]>()
  for (const f of filas) {
    const v = valor(f)
    if (v === null) continue
    const k = clave(f)
    m.set(k, [...(m.get(k) ?? []), v])
  }
  return m
}

async function filas<T>(consulta: PromiseLike<{ data: unknown; error: unknown }>): Promise<T[]> {
  const { data, error } = await consulta
  if (error) throw error
  return (data ?? []) as T[]
}

/** Catálogo de venta: solo activos, ordenados por `orden`. Los numeric llegan como texto y se convierten. */
export async function obtenerCatalogo(): Promise<Catalogo> {
  const [categorias, productos, recetas, productoExtras, componentes, medios, preparados] = await Promise.all([
    filas<Categoria>(supabase.from('categorias').select('id, nombre').eq('activo', true).order('orden').order('nombre')),
    // Sin filtrar activo: los componentes de un combo se resuelven aunque no se vendan solos.
    filas<FilaProducto>(
      supabase.from('productos').select('id, nombre, categoria_id, precio, tipo, de_antemano, activo').order('orden').order('nombre'),
    ),
    filas<FilaReceta>(supabase.from('receta_items').select('producto_id, insumo_id, insumos(nombre)').eq('removible', true)),
    filas<FilaProductoExtra>(supabase.from('producto_extras').select('producto_id, extras(id, nombre, precio, activo)')),
    filas<FilaComponente>(supabase.from('combo_componentes').select('combo_id, producto_id, cantidad')),
    filas<{ id: string; nombre: string; es_efectivo: boolean }>(
      supabase.from('medios_pago').select('id, nombre, es_efectivo').eq('activo', true).order('orden'),
    ),
    filas<{ producto_id: string; disponibles: string | number }>(supabase.from('stock_preparados').select('producto_id, disponibles')),
  ])

  const removibles = agrupar<FilaReceta, Removible>(
    recetas,
    (r) => r.producto_id,
    (r) => ({ insumoId: r.insumo_id, nombre: r.insumos?.nombre ?? '' }),
  )
  const extras = agrupar<FilaProductoExtra, ExtraCatalogo>(
    productoExtras,
    (pe) => pe.producto_id,
    (pe) => (pe.extras?.activo ? { id: pe.extras.id, nombre: pe.extras.nombre, precio: Number(pe.extras.precio ?? 0) } : null),
  )
  const porId = new Map(productos.map((p) => [p.id, p]))
  const componentesDe = agrupar<FilaComponente, ComponenteCatalogo>(
    componentes,
    (c) => c.combo_id,
    (c) => ({
      productoId: c.producto_id,
      nombre: porId.get(c.producto_id)?.nombre ?? '',
      cantidad: Number(c.cantidad),
      deAntemano: porId.get(c.producto_id)?.de_antemano ?? false,
      removibles: removibles.get(c.producto_id) ?? [],
      extras: extras.get(c.producto_id) ?? [],
    }),
  )

  return {
    categorias,
    productos: productos
      .filter((p) => p.activo)
      .map((p) => ({
        id: p.id,
        nombre: p.nombre,
        categoriaId: p.categoria_id,
        precio: Number(p.precio ?? 0),
        tipo: p.tipo,
        deAntemano: p.de_antemano,
        removibles: removibles.get(p.id) ?? [],
        extras: extras.get(p.id) ?? [],
        componentes: p.tipo === 'combo' ? (componentesDe.get(p.id) ?? []) : [],
      })),
    mediosPago: medios.map((m) => ({ id: m.id, nombre: m.nombre, esEfectivo: m.es_efectivo })),
    preparados: Object.fromEntries(preparados.map((p) => [p.producto_id, Number(p.disponibles)])),
  }
}

export function useCatalogo() {
  return useQuery({ queryKey: CATALOGO_KEY, queryFn: obtenerCatalogo })
}
