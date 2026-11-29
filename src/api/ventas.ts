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
