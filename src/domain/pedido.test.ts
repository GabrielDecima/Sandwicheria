import { describe, expect, test } from 'vitest'
import {
  actualizarProductos, agregarProducto, alcanzanPreparados, alternarQuitar, aplicarDescuento, aPayloadVenta, calcularTotales, calcularVuelto,
  cambiarCantidad, cambiarExtra, eliminarLinea, pedidoVacio, precioUnitario, preparadosRestantes, subtotalLinea,
  type ProductoCatalogo,
} from './pedido'

function prod(o: Partial<ProductoCatalogo> & { id: string; precio: number }): ProductoCatalogo {
  return {
    nombre: o.id, categoriaId: null, tipo: 'simple', deAntemano: false,
    removibles: [], extras: [], componentes: [], ...o,
  }
}

const jyq = prod({ id: 'jyq', precio: 3000, extras: [{ id: 'qx', nombre: 'Queso extra', precio: 500 }], removibles: [{ insumoId: 'tom', nombre: 'Tomate' }] })
const gas = prod({ id: 'gas', precio: 1500 })

describe('pedido', () => {
  test('agregar el mismo producto sin mods suma cantidad', () => {
    const p = agregarProducto(agregarProducto(pedidoVacio(), jyq), jyq)
    expect(p.lineas).toHaveLength(1)
    expect(p.lineas[0].cantidad).toBe(2)
  })

  test('si la línea tiene mods, agregar crea una línea nueva', () => {
    let p = agregarProducto(pedidoVacio(), jyq)
    p = alternarQuitar(p, p.lineas[0].key, 'jyq', 'tom')
    p = agregarProducto(p, jyq)
    expect(p.lineas).toHaveLength(2)
  })

  test('es inmutable', () => {
    const p0 = agregarProducto(pedidoVacio(), jyq)
    const p1 = cambiarCantidad(p0, p0.lineas[0].key, 5)
    expect(p0.lineas[0].cantidad).toBe(1)
    expect(p1.lineas[0].cantidad).toBe(5)
  })

  test('caso de la Task 4: 8500 - 10% = 7650', () => {
    let p = agregarProducto(agregarProducto(pedidoVacio(), jyq), jyq)
    p = cambiarExtra(p, p.lineas[0].key, 'jyq', 'qx', 1)
    p = agregarProducto(p, gas)
    p = aplicarDescuento(p, { tipo: 'cupon', codigo: 'REDES10', modo: 'porcentaje', valor: 10 })
    expect(precioUnitario(p.lineas[0])).toBe(3500)
    expect(subtotalLinea(p.lineas[0])).toBe(7000)
    expect(calcularTotales(p)).toEqual({ subtotal: 8500, descuento: 850, total: 7650 })
  })

  test('quitar no cambia precio y alterna', () => {
    let p = agregarProducto(pedidoVacio(), jyq)
    const key = p.lineas[0].key
    p = alternarQuitar(p, key, 'jyq', 'tom')
    expect(p.lineas[0].mods).toEqual([{ productoId: 'jyq', tipo: 'quitar', insumoId: 'tom' }])
    expect(calcularTotales(p).subtotal).toBe(3000)
    p = alternarQuitar(p, key, 'jyq', 'tom')
    expect(p.lineas[0].mods).toEqual([])
  })

  test('cambiarExtra con 0 lo saca y reemplaza cantidad', () => {
    let p = agregarProducto(pedidoVacio(), jyq)
    const key = p.lineas[0].key
    p = cambiarExtra(p, key, 'jyq', 'qx', 2)
    p = cambiarExtra(p, key, 'jyq', 'qx', 3)
    expect(p.lineas[0].mods).toEqual([{ productoId: 'jyq', tipo: 'extra', extraId: 'qx', cantidad: 3 }])
    expect(precioUnitario(p.lineas[0])).toBe(4500)
    p = cambiarExtra(p, key, 'jyq', 'qx', 0)
    expect(p.lineas[0].mods).toEqual([])
  })

  test('extras de componentes de un combo suman al precio', () => {
    const combo = prod({
      id: 'cmb', precio: 5000, tipo: 'combo',
      componentes: [{ productoId: 'jyq', nombre: 'jyq', cantidad: 1, removibles: [], extras: [{ id: 'qx', nombre: 'Queso extra', precio: 500 }] }],
    })
    let p = agregarProducto(pedidoVacio(), combo)
    p = cambiarExtra(p, p.lineas[0].key, 'jyq', 'qx', 2)
    expect(calcularTotales(p).subtotal).toBe(6000)
  })

  test('descuento monto no deja total negativo', () => {
    let p = agregarProducto(pedidoVacio(), gas)
    p = aplicarDescuento(p, { tipo: 'excepcional', modo: 'monto', valor: 9999, motivo: 'x' })
    expect(calcularTotales(p)).toEqual({ subtotal: 1500, descuento: 1500, total: 0 })
  })

  test('porcentaje redondea a 2 decimales', () => {
    const p = aplicarDescuento(agregarProducto(pedidoVacio(), prod({ id: 'a', precio: 3333 })),
      { tipo: 'excepcional', modo: 'porcentaje', valor: 10, motivo: 'x' })
    expect(calcularTotales(p).descuento).toBe(333.3)
    expect(calcularTotales(p).total).toBe(2999.7)
  })

  test('cantidad 0 elimina la línea; eliminarLinea también', () => {
    let p = agregarProducto(pedidoVacio(), jyq)
    expect(cambiarCantidad(p, p.lineas[0].key, 0).lineas).toHaveLength(0)
    p = agregarProducto(p, gas)
    expect(eliminarLinea(p, p.lineas[0].key).lineas).toHaveLength(1)
  })

  test('vuelto', () => {
    expect(calcularVuelto(7650, 10000)).toBe(2350)
    expect(calcularVuelto(7650, 5000)).toBeNull()
    expect(calcularVuelto(7650, null)).toBeNull()
  })

  test('payload', () => {
    let p = agregarProducto(agregarProducto(pedidoVacio(), jyq), jyq)
    p = cambiarExtra(p, p.lineas[0].key, 'jyq', 'qx', 1)
    p = alternarQuitar(p, p.lineas[0].key, 'jyq', 'tom')
    p = agregarProducto(p, gas)
    p = aplicarDescuento(p, { tipo: 'cupon', codigo: 'REDES10', modo: 'porcentaje', valor: 10 })
    const datos = { clientUuid: 'u1', medioPagoId: 'm1', pagaCon: 10000, cliente: { nombre: 'Ana', telefono: '11' } }
    expect(aPayloadVenta(p, datos)).toEqual({
      client_uuid: 'u1', medio_pago_id: 'm1', paga_con: 10000,
      cliente: { nombre: 'Ana', telefono: '11' },
      lineas: [
        { producto_id: 'jyq', cantidad: 2, mods: [
          { producto_id: 'jyq', tipo: 'extra', extra_id: 'qx', cantidad: 1 },
          { producto_id: 'jyq', tipo: 'quitar', insumo_id: 'tom' },
        ] },
        { producto_id: 'gas', cantidad: 1, mods: [] },
      ],
      descuento: { tipo: 'cupon', codigo: 'REDES10' },
      total_esperado: 7650,
    })
  })

  test('payload excepcional con motivo y sin descuento', () => {
    let p = agregarProducto(pedidoVacio(), gas)
    const datos = { clientUuid: 'u', medioPagoId: 'm', pagaCon: null, cliente: null }
    expect(aPayloadVenta(p, datos).descuento).toBeNull()
    p = aplicarDescuento(p, { tipo: 'excepcional', modo: 'monto', valor: 100, motivo: 'amigo' })
    const out = aPayloadVenta(p, datos)
    expect(out.descuento).toEqual({ tipo: 'excepcional', modo: 'monto', valor: 100, motivo: 'amigo' })
    expect(out.total_esperado).toBe(1400)
    expect(out.paga_con).toBeNull()
    expect(out.cliente).toBeNull()
  })

  test('actualizarProductos cambia la versión del producto y conserva cantidad y mods', () => {
    let p = agregarProducto(agregarProducto(pedidoVacio(), jyq), gas)
    p = cambiarExtra(p, p.lineas[0].key, 'jyq', 'qx', 1)
    const nuevo = actualizarProductos(p, [{ ...jyq, precio: 3200 }])
    expect(nuevo.lineas[0].producto.precio).toBe(3200)
    expect(nuevo.lineas[0].mods).toEqual(p.lineas[0].mods)
    expect(nuevo.lineas[1].producto).toBe(gas)
    expect(calcularTotales(nuevo).total).toBe(3700 + 1500)
  })
})

describe('preparados de antemano', () => {
  const hecho = prod({ id: 'hecho', precio: 3000, deAntemano: true })
  const combo = prod({
    id: 'combo', precio: 4000, tipo: 'combo',
    componentes: [
      { productoId: 'hecho', nombre: 'hecho', cantidad: 2, deAntemano: true, removibles: [], extras: [] },
      { productoId: 'gas', nombre: 'gas', cantidad: 1, removibles: [], extras: [] },
    ],
  })

  test('descuenta del disponible lo que ya usa el pedido (simples y combos)', () => {
    const pedido = agregarProducto(agregarProducto(pedidoVacio(), hecho), combo)
    expect(preparadosRestantes({ hecho: 5 }, pedido)).toEqual({ hecho: 2 })
  })

  test('no alcanza si faltan preparados; lo que no es de antemano siempre alcanza', () => {
    expect(alcanzanPreparados(hecho, { hecho: 1 })).toBe(true)
    expect(alcanzanPreparados(hecho, {})).toBe(false)
    expect(alcanzanPreparados(hecho, { hecho: 1 }, 2)).toBe(false)
    expect(alcanzanPreparados(combo, { hecho: 1 })).toBe(false)
    expect(alcanzanPreparados(combo, { hecho: 2 })).toBe(true)
    expect(alcanzanPreparados(gas, {})).toBe(true)
  })
})
