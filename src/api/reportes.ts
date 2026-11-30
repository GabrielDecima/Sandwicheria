import { supabase } from '../lib/supabase'

const n = (v: unknown) => Number(v ?? 0)

async function rpc<T>(nombre: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(nombre, args)
  if (error) throw error
  return data as T
}
const rango = (desde: string, hasta: string) => ({ p_desde: desde, p_hasta: hasta })

export type Balance = {
  totalVentas: number
  cantidadVentas: number
  ticketPromedio: number
  totalDescuentos: number
  porMedio: { nombre: string; total: number; cantidad: number }[]
  anuladas: { cantidad: number; total: number }
}

export async function reporteBalance(desde: string, hasta: string): Promise<Balance> {
  const b = await rpc<Record<string, unknown> & { por_medio: Record<string, unknown>[]; anuladas: Record<string, unknown> }>(
    'reporte_balance', rango(desde, hasta))
  return {
    totalVentas: n(b.total_ventas),
    cantidadVentas: n(b.cantidad_ventas),
    ticketPromedio: n(b.ticket_promedio),
    totalDescuentos: n(b.total_descuentos),
    porMedio: b.por_medio.map((m) => ({ nombre: String(m.nombre), total: n(m.total), cantidad: n(m.cantidad) })),
    anuladas: { cantidad: n(b.anuladas.cantidad), total: n(b.anuladas.total) },
  }
}

export async function reporteProductos(desde: string, hasta: string) {
  const filas = await rpc<Record<string, unknown>[]>('reporte_productos', rango(desde, hasta))
  return filas.map((f) => ({ id: String(f.producto_id), nombre: String(f.nombre), cantidad: n(f.cantidad), facturacion: n(f.facturacion) }))
}

export async function reporteUnidades(desde: string, hasta: string) {
  const filas = await rpc<Record<string, unknown>[]>('reporte_unidades', rango(desde, hasta))
  return filas.map((f) => ({ id: String(f.producto_id), nombre: String(f.nombre), unidades: n(f.unidades) }))
}

export async function reporteCajeros(desde: string, hasta: string) {
  const filas = await rpc<Record<string, unknown>[]>('reporte_cajeros', rango(desde, hasta))
  return filas.map((f) => ({ id: String(f.usuario_id), nombre: String(f.nombre ?? '—'), cantidad: n(f.cantidad), total: n(f.total) }))
}

export type CajaReporte = {
  id: string; abiertaPor: string; abiertaEn: string; cerradaPor: string | null; cerradaEn: string | null
  esperado: number; contado: number | null; diferencia: number | null; modificadaPostCierre: boolean
  /** Esperado recalculado hoy; solo viene cuando la caja se modificó después del cierre. */
  esperadoActual: number | null
}
export async function reporteCajas(desde: string, hasta: string): Promise<CajaReporte[]> {
  const filas = await rpc<Record<string, unknown>[]>('reporte_cajas', rango(desde, hasta))
  return filas.map((f) => ({
    id: String(f.caja_id),
    abiertaPor: String(f.abierta_por ?? '—'),
    abiertaEn: String(f.abierta_en),
    cerradaPor: (f.cerrada_por as string | null) ?? null,
    cerradaEn: (f.cerrada_en as string | null) ?? null,
    esperado: n(f.efectivo_esperado),
    contado: f.efectivo_contado == null ? null : n(f.efectivo_contado),
    diferencia: f.diferencia == null ? null : n(f.diferencia),
    modificadaPostCierre: Boolean(f.modificada_post_cierre),
    esperadoActual: f.esperado_actual == null ? null : n(f.esperado_actual),
  }))
}

export type Descuentos = {
  cupones: { codigo: string; usos: number; total: number }[]
  excepcionales: { ventaId: string; numero: number; creadoEn: string; usuario: string; monto: number; motivo: string }[]
}
export async function reporteDescuentos(desde: string, hasta: string): Promise<Descuentos> {
  const d = await rpc<{ cupones: Record<string, unknown>[]; excepcionales: Record<string, unknown>[] }>('reporte_descuentos', rango(desde, hasta))
  return {
    cupones: d.cupones.map((c) => ({ codigo: String(c.codigo), usos: n(c.usos), total: n(c.total) })),
    excepcionales: d.excepcionales.map((e) => ({
      ventaId: String(e.venta_id), numero: n(e.numero), creadoEn: String(e.creado_en),
      usuario: String(e.usuario ?? '—'), monto: n(e.monto), motivo: String(e.motivo ?? ''),
    })),
  }
}

export async function reporteDesperdicio(desde: string, hasta: string) {
  const filas = await rpc<Record<string, unknown>[]>('reporte_desperdicio', rango(desde, hasta))
  return filas.map((f) => ({ id: String(f.producto_id), nombre: String(f.nombre), unidades: n(f.unidades) }))
}

export type Panel = { totalHoy: number; cantidadHoy: number; caja: { abiertaPor: string; abiertaEn: string } | null; alertasStock: number }
export async function panelHoy(): Promise<Panel> {
  const p = await rpc<Record<string, unknown> & { caja: Record<string, unknown> | null }>('panel_hoy')
  return {
    totalHoy: n(p.total_hoy),
    cantidadHoy: n(p.cantidad_hoy),
    caja: p.caja ? { abiertaPor: String(p.caja.abierta_por ?? '—'), abiertaEn: String(p.caja.abierta_en) } : null,
    alertasStock: n(p.alertas_stock),
  }
}

// ---- Rangos de fechas en zona argentina ----

export type Rango = 'hoy' | 'ayer' | '7dias' | 'mes' | 'personalizado'

/** Fecha 'YYYY-MM-DD' del día argentino del instante dado. */
export function fechaAR(d: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(d)
}

function sumarDias(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + dias)
  return d.toISOString().slice(0, 10)
}

export function calcularRango(r: Exclude<Rango, 'personalizado'>, ahora = new Date()): { desde: string; hasta: string } {
  const hoy = fechaAR(ahora)
  switch (r) {
    case 'hoy': return { desde: hoy, hasta: hoy }
    case 'ayer': { const a = sumarDias(hoy, -1); return { desde: a, hasta: a } }
    case '7dias': return { desde: sumarDias(hoy, -6), hasta: hoy }
    case 'mes': return { desde: `${hoy.slice(0, 7)}-01`, hasta: hoy }
  }
}
