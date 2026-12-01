import { redondear2 } from '../lib/dinero'
import { nuevoUuid } from '../lib/uuid'

export type ExtraCatalogo = { id: string; nombre: string; precio: number }
export type Removible = { insumoId: string; nombre: string }
export type ComponenteCatalogo = {
  productoId: string
  nombre: string
  cantidad: number
  /** Se prepara de antemano: cada unidad del combo consume un preparado. */
  deAntemano?: boolean
  removibles: Removible[]
  extras: ExtraCatalogo[]
}
export type ProductoCatalogo = {
  id: string
  nombre: string
  categoriaId: string | null
  precio: number
  tipo: 'simple' | 'combo'
  deAntemano: boolean
  removibles: Removible[]
  extras: ExtraCatalogo[]
  componentes: ComponenteCatalogo[]
}
export type ModPedido =
  | { productoId: string; tipo: 'quitar'; insumoId: string }
  | { productoId: string; tipo: 'extra'; extraId: string; cantidad: number }
export type LineaPedido = { key: string; producto: ProductoCatalogo; cantidad: number; mods: ModPedido[] }
export type DescuentoPedido =
  | null
  | { tipo: 'cupon'; codigo: string; modo: 'porcentaje' | 'monto'; valor: number }
  | { tipo: 'excepcional'; modo: 'porcentaje' | 'monto'; valor: number; motivo: string }
export type Pedido = { lineas: LineaPedido[]; descuento: DescuentoPedido }
export type Totales = { subtotal: number; descuento: number; total: number }

export function pedidoVacio(): Pedido {
  return { lineas: [], descuento: null }
}

export function agregarProducto(p: Pedido, producto: ProductoCatalogo): Pedido {
  const existente = p.lineas.find((l) => l.producto.id === producto.id && l.mods.length === 0)
  if (existente) return cambiarCantidad(p, existente.key, existente.cantidad + 1)
  return { ...p, lineas: [...p.lineas, { key: nuevoUuid(), producto, cantidad: 1, mods: [] }] }
}

function mapearLinea(p: Pedido, key: string, f: (l: LineaPedido) => LineaPedido): Pedido {
  return { ...p, lineas: p.lineas.map((l) => (l.key === key ? f(l) : l)) }
}

export function cambiarCantidad(p: Pedido, key: string, cantidad: number): Pedido {
  if (cantidad <= 0) return eliminarLinea(p, key)
  return mapearLinea(p, key, (l) => ({ ...l, cantidad }))
}

export function eliminarLinea(p: Pedido, key: string): Pedido {
  return { ...p, lineas: p.lineas.filter((l) => l.key !== key) }
}

export function alternarQuitar(p: Pedido, key: string, productoId: string, insumoId: string): Pedido {
  const es = (m: ModPedido) => m.tipo === 'quitar' && m.productoId === productoId && m.insumoId === insumoId
  return mapearLinea(p, key, (l) => ({
    ...l,
    mods: l.mods.some(es) ? l.mods.filter((m) => !es(m)) : [...l.mods, { productoId, tipo: 'quitar', insumoId }],
  }))
}

export function cambiarExtra(p: Pedido, key: string, productoId: string, extraId: string, cantidad: number): Pedido {
  const es = (m: ModPedido) => m.tipo === 'extra' && m.productoId === productoId && m.extraId === extraId
  return mapearLinea(p, key, (l) => {
    const resto = l.mods.filter((m) => !es(m))
    if (cantidad <= 0) return { ...l, mods: resto }
    const nuevo: ModPedido = { productoId, tipo: 'extra', extraId, cantidad }
    return { ...l, mods: l.mods.some(es) ? l.mods.map((m) => (es(m) ? nuevo : m)) : [...resto, nuevo] }
  })
}

/** Preparados que consumen `cantidad` unidades de este producto (simple de antemano o componentes de un combo). */
export function preparadosQueUsa(producto: ProductoCatalogo, cantidad = 1): Record<string, number> {
  const uso: Record<string, number> = {}
  if (producto.tipo === 'simple' && producto.deAntemano) uso[producto.id] = cantidad
  for (const c of producto.componentes)
    if (c.deAntemano) uso[c.productoId] = (uso[c.productoId] ?? 0) + c.cantidad * cantidad
  return uso
}

/** Preparados que consume todo el pedido, por producto. */
export function usoPreparados(p: Pedido): Record<string, number> {
  const uso: Record<string, number> = {}
  for (const l of p.lineas)
    for (const [id, n] of Object.entries(preparadosQueUsa(l.producto, l.cantidad))) uso[id] = (uso[id] ?? 0) + n
  return uso
}

/** Preparados que quedan libres: los disponibles menos los que ya usa el pedido. */
export function preparadosRestantes(disponibles: Record<string, number>, p: Pedido): Record<string, number> {
  const quedan = { ...disponibles }
  for (const [id, n] of Object.entries(usoPreparados(p))) quedan[id] = (quedan[id] ?? 0) - n
  return quedan
}

/** ¿Alcanzan los preparados restantes para sumar `cantidad` unidades de este producto? */
export function alcanzanPreparados(producto: ProductoCatalogo, restantes: Record<string, number>, cantidad = 1): boolean {
  return Object.entries(preparadosQueUsa(producto, cantidad)).every(([id, n]) => (restantes[id] ?? 0) >= n)
}

export function aplicarDescuento(p: Pedido, d: DescuentoPedido): Pedido {
  return { ...p, descuento: d }
}

function precioExtra(l: LineaPedido, productoId: string, extraId: string): number {
  const p = l.producto
  const lista =
    productoId === p.id ? p.extras : (p.componentes.find((c) => c.productoId === productoId)?.extras ?? [])
  return lista.find((e) => e.id === extraId)?.precio ?? 0
}

export function precioUnitario(l: LineaPedido): number {
  const extras = l.mods.reduce(
    (acc, m) => (m.tipo === 'extra' ? acc + precioExtra(l, m.productoId, m.extraId) * m.cantidad : acc),
    0,
  )
  return redondear2(l.producto.precio + extras)
}

export function subtotalLinea(l: LineaPedido): number {
  return redondear2(precioUnitario(l) * l.cantidad)
}

export function calcularTotales(p: Pedido): Totales {
  const subtotal = redondear2(p.lineas.reduce((acc, l) => acc + subtotalLinea(l), 0))
  const d = p.descuento
  let descuento = 0
  if (d) {
    const bruto = d.modo === 'porcentaje' ? redondear2((subtotal * d.valor) / 100) : d.valor
    descuento = Math.min(bruto, subtotal)
  }
  return { subtotal, descuento, total: redondear2(subtotal - descuento) }
}

export function calcularVuelto(total: number, pagaCon: number | null): number | null {
  if (pagaCon === null || pagaCon < total) return null
  return redondear2(pagaCon - total)
}

function modAPayload(m: ModPedido): Record<string, unknown> {
  return m.tipo === 'quitar'
    ? { producto_id: m.productoId, tipo: 'quitar', insumo_id: m.insumoId }
    : { producto_id: m.productoId, tipo: 'extra', extra_id: m.extraId, cantidad: m.cantidad }
}

function descuentoAPayload(d: DescuentoPedido): Record<string, unknown> | null {
  if (!d) return null
  if (d.tipo === 'cupon') return { tipo: 'cupon', codigo: d.codigo }
  return { tipo: 'excepcional', modo: d.modo, valor: d.valor, motivo: d.motivo }
}

export function aPayloadVenta(
  p: Pedido,
  datos: {
    clientUuid: string
    medioPagoId: string
    pagaCon: number | null
    /** undefined = no tocar el cliente (la clave se omite del payload). */
    cliente?: { nombre: string | null; telefono: string | null } | null
  },
): Record<string, unknown> {
  return {
    client_uuid: datos.clientUuid,
    medio_pago_id: datos.medioPagoId,
    paga_con: datos.pagaCon,
    ...(datos.cliente !== undefined && { cliente: datos.cliente }),
    lineas: p.lineas.map((l) => ({ producto_id: l.producto.id, cantidad: l.cantidad, mods: l.mods.map(modAPayload) })),
    descuento: descuentoAPayload(p.descuento),
    total_esperado: calcularTotales(p).total,
  }
}

/** Cambia el producto de cada línea por su versión nueva del catálogo (mismo id); las demás quedan igual. */
export function actualizarProductos(p: Pedido, productos: ProductoCatalogo[]): Pedido {
  const porId = new Map(productos.map((x) => [x.id, x]))
  return { ...p, lineas: p.lineas.map((l) => ({ ...l, producto: porId.get(l.producto.id) ?? l.producto })) }
}
