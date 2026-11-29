import { useQuery } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'

export const CAJA_ACTUAL_KEY = ['caja_actual'] as const

export type CajaActual = { id: string; abiertaPorNombre: string; abiertaEn: string }

export type ResumenCaja = {
  efectivoInicial: number
  ventasEfectivo: number
  efectivoEsperado: number
  totalVentas: number
  cantidadVentas: number
  totalDescuentos: number
  porMedio: { medioPagoId: string; nombre: string; total: number; cantidad: number }[]
  efectivoContado?: number
  diferencia?: number
}

export type Sobrante = { producto_id: string; cantidad_real: number; accion: 'descartar' | 'conservar' }

export type Preparado = { productoId: string; nombre: string; disponibles: number }

const num = (v: unknown) => Number(v ?? 0)

export async function obtenerCajaActual(): Promise<CajaActual | null> {
  const { data, error } = await supabase.from('caja_actual').select('*').limit(1)
  if (error) throw error
  const c = data[0]
  if (!c) return null
  return { id: c.id, abiertaPorNombre: c.abierta_por_nombre ?? '', abiertaEn: c.abierta_en }
}

export function useCajaActual() {
  return useQuery({ queryKey: CAJA_ACTUAL_KEY, queryFn: obtenerCajaActual, refetchInterval: 60_000 })
}

export async function abrirCaja(efectivo: number): Promise<string> {
  const { data, error } = await supabase.rpc('abrir_caja', { p_efectivo_inicial: efectivo })
  if (error) throw error
  return data as string
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function mapearResumen(r: any): ResumenCaja {
  return {
    efectivoInicial: num(r.efectivo_inicial),
    ventasEfectivo: num(r.ventas_efectivo),
    efectivoEsperado: num(r.efectivo_esperado),
    totalVentas: num(r.total_ventas),
    cantidadVentas: num(r.cantidad_ventas),
    totalDescuentos: num(r.total_descuentos),
    porMedio: (r.por_medio ?? []).map((m: { medio_pago_id: string; nombre: string; total: unknown; cantidad: unknown }) => ({
      medioPagoId: m.medio_pago_id,
      nombre: m.nombre,
      total: num(m.total),
      cantidad: num(m.cantidad),
    })),
    ...(r.efectivo_contado !== undefined && { efectivoContado: num(r.efectivo_contado), diferencia: num(r.diferencia) }),
  }
}

export async function obtenerResumenCaja(id: string): Promise<ResumenCaja> {
  const { data, error } = await supabase.rpc('resumen_caja', { p_caja_id: id })
  if (error) throw error
  return mapearResumen(data)
}

export async function cerrarCaja(id: string, contado: number, sobrantes: Sobrante[]): Promise<ResumenCaja> {
  const { data, error } = await supabase.rpc('cerrar_caja', {
    p_caja_id: id,
    p_efectivo_contado: contado,
    p_sobrantes: sobrantes,
  })
  if (error) throw error
  return mapearResumen(data)
}

export async function obtenerPreparados(): Promise<Preparado[]> {
  const { data, error } = await supabase.from('stock_preparados').select('*').order('nombre')
  if (error) throw error
  return data.map((p) => ({ productoId: p.producto_id as string, nombre: p.nombre as string, disponibles: num(p.disponibles) }))
}
