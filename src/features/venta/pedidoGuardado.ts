import { pedidoVacio, type Pedido } from '../../domain/pedido'

/**
 * El pedido en curso se guarda en la pestaña: sobrevive a ir a abrir caja, a un cambio de pantalla o a recargar.
 * Junto con él va el client_uuid del último intento fallido de cobrarlo, para que un reintento después de
 * recargar no registre la venta dos veces. Se borra al cerrar sesión.
 */
const CLAVE_PEDIDO = 'gregorio.pedidoEnCurso'

export type PedidoGuardado = { pedido: Pedido; uuidIntento: string | null }

export function leerPedidoGuardado(): PedidoGuardado {
  try {
    const g = JSON.parse(sessionStorage.getItem(CLAVE_PEDIDO) ?? 'null') as Partial<PedidoGuardado> | null
    const p = g?.pedido
    if (p && Array.isArray(p.lineas)) {
      return {
        pedido: { lineas: p.lineas, descuento: p.descuento ?? null },
        uuidIntento: typeof g.uuidIntento === 'string' ? g.uuidIntento : null,
      }
    }
  } catch {
    // Sin almacenamiento o dato corrupto: arrancamos vacío.
  }
  return { pedido: pedidoVacio(), uuidIntento: null }
}

export function guardarPedido(pedido: Pedido, uuidIntento: string | null = null) {
  try {
    if (pedido.lineas.length === 0 && !pedido.descuento) sessionStorage.removeItem(CLAVE_PEDIDO)
    else sessionStorage.setItem(CLAVE_PEDIDO, JSON.stringify({ pedido, uuidIntento }))
  } catch {
    // Si no se puede guardar, el pedido sigue en memoria.
  }
}

export function borrarPedidoGuardado() {
  try {
    sessionStorage.removeItem(CLAVE_PEDIDO)
  } catch {
    // Nada que borrar.
  }
}

/** ¿Hay un pedido guardado sin cobrar? (lo usa la caja para avisar al abrir). */
export function hayPedidoGuardado(): boolean {
  return leerPedidoGuardado().pedido.lineas.length > 0
}
