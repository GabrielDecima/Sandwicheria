import { supabase } from '../lib/supabase'

export type CuponValido = { codigo: string; modo: 'porcentaje' | 'monto'; valor: number }
export type VentaRegistrada = { id: string; numero: number; total: number }

export async function validarCupon(codigo: string): Promise<CuponValido> {
  const { data, error } = await supabase.rpc('validar_cupon', { p_codigo: codigo })
  if (error) throw error
  const c = (data as { codigo: string; tipo: 'porcentaje' | 'monto'; valor: string | number }[] | null)?.[0]
  if (!c) throw new Error('CUPON_INVALIDO')
  return { codigo: c.codigo, modo: c.tipo, valor: Number(c.valor) }
}

export async function buscarCliente(telefono: string): Promise<{ id: string; nombre: string | null } | null> {
  const { data, error } = await supabase.rpc('buscar_cliente', { p_telefono: telefono })
  if (error) throw error
  const c = (data as { id: string; nombre: string | null }[] | null)?.[0]
  return c ? { id: c.id, nombre: c.nombre } : null
}

/** El payload sale de `aPayloadVenta`. Idempotente por `client_uuid`. */
export async function registrarVenta(payload: Record<string, unknown>): Promise<VentaRegistrada> {
  const { data, error } = await supabase.rpc('registrar_venta', { p: payload })
  if (error) throw error
  const v = data as { id: string; numero: string | number; total: string | number }
  return { id: v.id, numero: Number(v.numero), total: Number(v.total) }
}

// ---- Gestión de ventas (listado, detalle, edición, anulación) ----

export type VentaResumen = {
  id: string
  numero: number
  creadoEn: string
  usuarioId: string | null
  medioPagoId: string
  total: number
  estado: 'registrada' | 'anulada'
  editada: boolean
  conDescuento: boolean
}

/** Rango [desde, hasta) en UTC del día argentino (UTC-3, sin horario de verano). */
export function rangoDiaAR(fecha: string): { desde: string; hasta: string } {
  const inicio = new Date(`${fecha}T00:00:00-03:00`)
  const fin = new Date(inicio.getTime() + 24 * 60 * 60 * 1000)
  return { desde: inicio.toISOString(), hasta: fin.toISOString() }
}

export function hoyAR(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date())
}

export async function listarVentas(fecha: string): Promise<VentaResumen[]> {
  const { desde, hasta } = rangoDiaAR(fecha)
  const { data, error } = await supabase
    .from('ventas')
    .select('id,numero,creado_en,usuario_id,medio_pago_id,total,estado,editada,descuento_monto')
    .gte('creado_en', desde)
    .lt('creado_en', hasta)
    .order('numero', { ascending: false })
  if (error) throw error
  return (data ?? []).map((v) => ({
    id: v.id,
    numero: Number(v.numero),
    creadoEn: v.creado_en,
    usuarioId: v.usuario_id,
    medioPagoId: v.medio_pago_id,
    total: Number(v.total),
    estado: v.estado,
    editada: v.editada,
    conDescuento: Number(v.descuento_monto) > 0,
  }))
}

/** Nombres de los usuarios que el perfil actual puede leer (el encargado ve a todos; el cajero, solo el suyo). */
export async function nombresDeUsuarios(): Promise<Record<string, string>> {
  const { data, error } = await supabase.from('perfiles').select('id,nombre')
  if (error) throw error
  return Object.fromEntries((data ?? []).map((p) => [p.id as string, p.nombre as string]))
}

export type ModDetalle = {
  producto_id: string
  producto_nombre: string
  tipo: 'quitar' | 'extra'
  insumo_id: string | null
  insumo_nombre: string | null
  extra_id: string | null
  extra_nombre: string | null
  cantidad: number
}
export type LineaDetalle = {
  id: string
  producto_id: string
  producto_nombre: string
  cantidad: number
  subtotal: number
  mods: ModDetalle[]
}
export type VentaDetalle = {
  id: string
  numero: number
  client_uuid: string
  creado_en: string
  medio_pago_id: string
  medio_pago_nombre: string
  cliente_nombre: string | null
  subtotal: number
  descuento_tipo: 'cupon' | 'excepcional' | null
  cupon_id: string | null
  descuento_modo: 'porcentaje' | 'monto' | null
  descuento_valor: number | null
  descuento_monto: number
  descuento_motivo: string | null
  total: number
  paga_con: number | null
  estado: 'registrada' | 'anulada'
  editada: boolean
  motivo_anulacion: string | null
  lineas: LineaDetalle[]
}

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v))

export async function obtenerVentaDetalle(id: string): Promise<VentaDetalle> {
  const { data, error } = await supabase.rpc('venta_detalle', { p_venta_id: id })
  if (error) throw error
  const v = data as Record<string, unknown> & { lineas: (Record<string, unknown> & { mods: Record<string, unknown>[] })[] }
  return {
    ...(v as unknown as VentaDetalle),
    numero: Number(v.numero),
    subtotal: Number(v.subtotal),
    descuento_valor: num(v.descuento_valor),
    descuento_monto: Number(v.descuento_monto),
    total: Number(v.total),
    paga_con: num(v.paga_con),
    lineas: v.lineas.map((l) => ({
      ...(l as unknown as LineaDetalle),
      cantidad: Number(l.cantidad),
      subtotal: Number(l.subtotal),
      mods: l.mods.map((m) => ({ ...(m as unknown as ModDetalle), cantidad: Number(m.cantidad) })),
    })),
  }
}

export async function codigoCupon(cuponId: string): Promise<string> {
  const { data, error } = await supabase.from('cupones').select('codigo').eq('id', cuponId).single()
  if (error) throw error
  return data.codigo as string
}

export async function anularVenta(id: string, motivo: string): Promise<void> {
  const { error } = await supabase.rpc('anular_venta', { p_venta_id: id, p_motivo: motivo })
  if (error) throw error
}

export async function editarVenta(id: string, payload: Record<string, unknown>): Promise<{ total: number }> {
  const { data, error } = await supabase.rpc('editar_venta', { p_venta_id: id, p: payload })
  if (error) throw error
  return { total: Number((data as { total?: unknown } | null)?.total ?? 0) }
}

export type EntradaAuditoria = { id: string; accion: 'editar' | 'anular'; creadoEn: string; usuarioId: string | null; antes: unknown; despues: unknown }

export async function obtenerAuditoria(ventaId: string): Promise<EntradaAuditoria[]> {
  const { data, error } = await supabase
    .from('auditoria')
    .select('id,accion,creado_en,usuario_id,antes,despues')
    .eq('tabla', 'ventas')
    .eq('registro_id', ventaId)
    .order('creado_en')
  if (error) throw error
  return (data ?? []).map((a) => ({ id: a.id, accion: a.accion, creadoEn: a.creado_en, usuarioId: a.usuario_id, antes: a.antes, despues: a.despues }))
}

export type ClienteReporte = { id: string; nombre: string | null; telefono: string | null; compras: number; total: number; ultimaCompra: string }

export async function reporteClientes(): Promise<ClienteReporte[]> {
  const { data, error } = await supabase.rpc('reporte_clientes')
  if (error) throw error
  return ((data ?? []) as Record<string, unknown>[]).map((c) => ({
    id: String(c.cliente_id),
    nombre: (c.nombre as string | null) ?? null,
    telefono: (c.telefono as string | null) ?? null,
    compras: Number(c.compras),
    total: Number(c.total),
    ultimaCompra: String(c.ultima_compra),
  }))
}
