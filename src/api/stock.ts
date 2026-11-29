import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { UnidadInsumo } from '../lib/cantidad'
import { supabase } from '../lib/supabase'
import { obtenerPreparados } from './caja'
import { CATALOGO_KEY } from './catalogo'

export type { Preparado } from './caja'

export const STOCK_INSUMOS_KEY = ['stock_insumos'] as const
// Misma clave que usa el cierre de caja: comparten caché.
export const STOCK_PREPARADOS_KEY = ['stock_preparados'] as const
export const MOVIMIENTOS_KEY = ['movimientos_insumo'] as const

export type StockInsumo = {
  insumoId: string
  nombre: string
  unidad: UnidadInsumo | null
  stock: number
  stockMinimo: number
  enAlerta: boolean
  negativo: boolean
}

export type Movimiento = {
  id: string
  cantidad: number
  tipo: 'compra' | 'venta' | 'preparacion' | 'ajuste' | 'correccion'
  motivo: string | null
  creadoEn: string
}

export async function obtenerInsumos(): Promise<StockInsumo[]> {
  const { data, error } = await supabase.from('stock_insumos').select('*').order('nombre')
  if (error) throw error
  return data.map((i) => ({
    insumoId: i.insumo_id as string,
    nombre: i.nombre as string,
    unidad: (i.unidad ?? null) as UnidadInsumo | null,
    stock: Number(i.stock ?? 0),
    stockMinimo: Number(i.stock_minimo ?? 0),
    enAlerta: Boolean(i.en_alerta),
    negativo: Boolean(i.negativo),
  }))
}

export function useStockInsumos() {
  return useQuery({ queryKey: STOCK_INSUMOS_KEY, queryFn: obtenerInsumos })
}

export function useStockPreparados() {
  return useQuery({ queryKey: STOCK_PREPARADOS_KEY, queryFn: obtenerPreparados })
}

export async function registrarPreparacion(productoId: string, cantidad: number): Promise<string> {
  const { data, error } = await supabase.rpc('registrar_preparacion', { p_producto_id: productoId, p_cantidad: cantidad })
  if (error) throw error
  return data as string
}

export async function registrarCompra(insumoId: string, cantidad: number, motivo?: string): Promise<string> {
  const { data, error } = await supabase.rpc('registrar_compra', {
    p_insumo_id: insumoId,
    p_cantidad: cantidad,
    p_motivo: motivo?.trim() ? motivo.trim() : null,
  })
  if (error) throw error
  return data as string
}

export async function ajustarStock(insumoId: string, stockContado: number, motivo: string): Promise<string> {
  const { data, error } = await supabase.rpc('ajustar_stock', {
    p_insumo_id: insumoId,
    p_stock_contado: stockContado,
    p_motivo: motivo,
  })
  if (error) throw error
  return data as string
}

/** Últimos 50 movimientos del insumo (cualquier rol puede leerlos por RLS). */
export async function obtenerMovimientos(insumoId: string): Promise<Movimiento[]> {
  const { data, error } = await supabase
    .from('movimientos_insumo')
    .select('id, cantidad, tipo, motivo, creado_en')
    .eq('insumo_id', insumoId)
    .order('creado_en', { ascending: false })
    .limit(50)
  if (error) throw error
  return data.map((m) => ({
    id: m.id as string,
    cantidad: Number(m.cantidad),
    tipo: m.tipo as Movimiento['tipo'],
    motivo: (m.motivo ?? null) as string | null,
    creadoEn: m.creado_en as string,
  }))
}

export function useMovimientos(insumoId: string) {
  return useQuery({ queryKey: [...MOVIMIENTOS_KEY, insumoId], queryFn: () => obtenerMovimientos(insumoId) })
}

/** Refresca todo lo que depende del stock, incluido el catálogo de venta (disponibles de preparados). */
export function useRefrescarStock() {
  const qc = useQueryClient()
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: STOCK_INSUMOS_KEY }),
      qc.invalidateQueries({ queryKey: STOCK_PREPARADOS_KEY }),
      qc.invalidateQueries({ queryKey: MOVIMIENTOS_KEY }),
      qc.invalidateQueries({ queryKey: CATALOGO_KEY }),
    ])
}
