import { pedidoVacio, type Pedido } from '../../domain/pedido'

/** El pedido en curso se guarda en la pestaña: sobrevive a ir a abrir caja, a un cambio de pantalla o a recargar. */
const CLAVE_PEDIDO = 'gregorio.pedidoEnCurso'

export function leerPedidoGuardado(): Pedido {
  try {
    const p = JSON.parse(sessionStorage.getItem(CLAVE_PEDIDO) ?? 'null') as Pedido | null
    if (p && Array.isArray(p.lineas)) return { lineas: p.lineas, descuento: p.descuento ?? null }
  } catch {
    // Sin almacenamiento o dato corrupto: arrancamos vacío.
  }
  return pedidoVacio()
}

export function guardarPedido(p: Pedido) {
  try {
    if (p.lineas.length === 0 && !p.descuento) sessionStorage.removeItem(CLAVE_PEDIDO)
    else sessionStorage.setItem(CLAVE_PEDIDO, JSON.stringify(p))
  } catch {
    // Si no se puede guardar, el pedido sigue en memoria.
  }
}

/** ¿Hay un pedido guardado sin cobrar? (lo usa la caja para avisar al abrir). */
export function hayPedidoGuardado(): boolean {
  return leerPedidoGuardado().lineas.length > 0
}
