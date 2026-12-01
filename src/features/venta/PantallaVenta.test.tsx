import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import * as catalogo from '../../api/catalogo'
import * as ventas from '../../api/ventas'
import {
  agregarProducto, aplicarDescuento, aPayloadVenta, cambiarExtra, pedidoVacio, type ProductoCatalogo,
} from '../../domain/pedido'
import { PantallaVenta } from './PantallaVenta'

vi.mock('../../api/catalogo', async (original) => ({
  ...(await original<typeof import('../../api/catalogo')>()),
  obtenerCatalogo: vi.fn(),
  // useCatalogo llama a su obtenerCatalogo interno; lo rearmamos con el mock.
  useCatalogo: () => useQuery({ queryKey: catalogo.CATALOGO_KEY, queryFn: () => catalogo.obtenerCatalogo() }),
}))
vi.mock('../../api/ventas', () => ({ validarCupon: vi.fn(), buscarCliente: vi.fn(), registrarVenta: vi.fn() }))

function prod(o: Partial<ProductoCatalogo> & { id: string; nombre: string; precio: number }): ProductoCatalogo {
  return { categoriaId: null, tipo: 'simple', deAntemano: false, removibles: [], extras: [], componentes: [], ...o }
}

const jyq = prod({
  id: 'jyq',
  nombre: 'Jamón y queso',
  precio: 3000,
  categoriaId: 'sand',
  deAntemano: true,
  extras: [{ id: 'qx', nombre: 'Queso extra', precio: 500 }],
  removibles: [{ insumoId: 'tom', nombre: 'Tomate' }],
})
const gaseosa = prod({ id: 'gas', nombre: 'Gaseosa', precio: 1500, categoriaId: 'beb' })

const cat = (productos: ProductoCatalogo[] = [jyq, gaseosa]) => ({
  categorias: [
    { id: 'sand', nombre: 'Sandwiches' },
    { id: 'beb', nombre: 'Bebidas' },
  ],
  productos,
  mediosPago: [
    { id: 'efe', nombre: 'Efectivo', esEfectivo: true },
    { id: 'mp', nombre: 'Mercado Pago', esEfectivo: false },
  ],
  preparados: { jyq: 4 },
})

beforeEach(() => {
  sessionStorage.clear()
  vi.mocked(catalogo.obtenerCatalogo).mockReset().mockResolvedValue(cat())
  vi.mocked(ventas.validarCupon).mockReset()
  vi.mocked(ventas.buscarCliente).mockReset().mockResolvedValue(null)
  vi.mocked(ventas.registrarVenta).mockReset().mockResolvedValue({ id: 'v1', numero: 12, total: 7650 })
})

function montar() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={qc}>
      <PantallaVenta />
    </QueryClientProvider>,
  )
}

const total = () => screen.getByTestId('total-pedido')
const panel = () => screen.getByRole('region', { name: 'Pedido' })
const dialogo = () => screen.getByRole('dialog')

async function tocarProducto(nombre: RegExp) {
  const grilla = await screen.findByRole('region', { name: 'Productos' })
  await userEvent.click(within(grilla).getByRole('button', { name: nombre }))
}

/** 2 JyQ con un queso extra en la línea + 1 gaseosa → subtotal 8500. */
async function armarCaso() {
  await userEvent.click(await screen.findByRole('tab', { name: 'Sandwiches' }))
  await tocarProducto(/Jamón y queso/)
  await tocarProducto(/Jamón y queso/)
  await userEvent.click(within(panel()).getByRole('button', { name: /Jamón y queso/ }))
  await userEvent.click(within(dialogo()).getByRole('button', { name: 'Agregar Queso extra' }))
  await userEvent.click(within(dialogo()).getByRole('button', { name: 'Listo' }))
  await userEvent.click(screen.getByRole('tab', { name: 'Bebidas' }))
  await tocarProducto(/Gaseosa/)
}

async function aplicarCupon() {
  vi.mocked(ventas.validarCupon).mockResolvedValue({ codigo: 'REDES10', modo: 'porcentaje', valor: 10 })
  await userEvent.click(screen.getByRole('button', { name: 'Descuento' }))
  await userEvent.type(within(dialogo()).getByLabelText('Código del cupón'), 'REDES10')
  await userEvent.click(within(dialogo()).getByRole('button', { name: 'Aplicar cupón' }))
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
}

async function abrirCobroEfectivo(pagaCon?: string) {
  await userEvent.click(screen.getByRole('button', { name: 'Cobrar' }))
  await userEvent.click(within(dialogo()).getByRole('button', { name: 'Efectivo' }))
  if (pagaCon) await userEvent.type(within(dialogo()).getByLabelText('Paga con'), pagaCon)
}

const confirmar = () => within(dialogo()).getByRole('button', { name: /Confirmar venta|Registrando/ })

test('subtotal se actualiza a cada paso y total al final', async () => {
  montar()
  await tocarProducto(/Jamón y queso/)
  expect(total()).toHaveTextContent('$ 3.000')
  await tocarProducto(/Jamón y queso/)
  expect(total()).toHaveTextContent('$ 6.000')
  await userEvent.click(within(panel()).getByRole('button', { name: /Jamón y queso/ }))
  await userEvent.click(within(dialogo()).getByRole('button', { name: 'Agregar Queso extra' }))
  expect(total()).toHaveTextContent('$ 7.000')
  await userEvent.click(within(dialogo()).getByRole('button', { name: 'Listo' }))
  await userEvent.click(screen.getByRole('tab', { name: 'Bebidas' }))
  await tocarProducto(/Gaseosa/)
  expect(total()).toHaveTextContent('$ 8.500')
})

test('muestra la insignia de preparados', async () => {
  montar()
  const grilla = await screen.findByRole('region', { name: 'Productos' })
  expect(within(grilla).getByText('4 hechos')).toBeInTheDocument()
})

test('sin preparados no se puede cargar el producto', async () => {
  vi.mocked(catalogo.obtenerCatalogo).mockResolvedValue({ ...cat(), preparados: { jyq: 0 } })
  montar()
  const grilla = await screen.findByRole('region', { name: 'Productos' })
  expect(within(grilla).getByRole('button', { name: /Jamón y queso/ })).toBeDisabled()
  expect(within(grilla).getByText('Sin preparados')).toBeInTheDocument()
})

test('no se cargan más unidades que los preparados disponibles', async () => {
  vi.mocked(catalogo.obtenerCatalogo).mockResolvedValue({ ...cat(), preparados: { jyq: 2 } })
  montar()
  await tocarProducto(/Jamón y queso/)
  const grilla = screen.getByRole('region', { name: 'Productos' })
  expect(within(grilla).getByText('1 hechos')).toBeInTheDocument()
  await userEvent.click(within(panel()).getByRole('button', { name: /Jamón y queso/ }))
  await userEvent.click(within(dialogo()).getByRole('button', { name: 'Sumar uno' }))
  expect(within(dialogo()).getByTestId('cantidad-linea')).toHaveTextContent('2')
  expect(within(dialogo()).getByRole('button', { name: 'Sumar uno' })).toBeDisabled()
  expect(within(dialogo()).getByText('No quedan preparados para sumar otro.')).toBeInTheDocument()
  await userEvent.click(within(dialogo()).getByRole('button', { name: 'Listo' }))
  expect(within(grilla).getByRole('button', { name: /Jamón y queso/ })).toBeDisabled()
  expect(total()).toHaveTextContent('$ 6.000')
})

test('editor de línea: sin tomate y cantidades enteras desde 1', async () => {
  montar()
  await tocarProducto(/Jamón y queso/)
  await userEvent.click(within(panel()).getByRole('button', { name: /Jamón y queso/ }))
  const sinTomate = within(dialogo()).getByRole('button', { name: 'Sin tomate' })
  await userEvent.click(sinTomate)
  expect(sinTomate).toHaveAttribute('aria-pressed', 'true')
  expect(within(dialogo()).getByRole('button', { name: 'Restar uno' })).toBeDisabled()
  await userEvent.click(within(dialogo()).getByRole('button', { name: 'Sumar uno' }))
  expect(within(dialogo()).getByTestId('cantidad-linea')).toHaveTextContent('2')
  expect(total()).toHaveTextContent('$ 6.000')
  await userEvent.click(within(dialogo()).getByRole('button', { name: 'Listo' }))
  expect(within(panel()).getByText('Sin tomate')).toBeInTheDocument()
})

test('cupón aplica 10%', async () => {
  montar()
  await armarCaso()
  await aplicarCupon()
  expect(ventas.validarCupon).toHaveBeenCalledWith('REDES10')
  expect(total()).toHaveTextContent('$ 7.650')
  expect(screen.getByTestId('fila-descuento')).toHaveTextContent(/Descuento.*-\$ 850/)
})

test('se puede quitar el descuento', async () => {
  montar()
  await armarCaso()
  await aplicarCupon()
  await userEvent.click(screen.getByRole('button', { name: 'Descuento' }))
  await userEvent.click(within(dialogo()).getByRole('button', { name: 'Quitar descuento' }))
  expect(total()).toHaveTextContent('$ 8.500')
  expect(screen.queryByTestId('fila-descuento')).not.toBeInTheDocument()
})

test('excepcional exige motivo', async () => {
  montar()
  await armarCaso()
  await userEvent.click(screen.getByRole('button', { name: 'Descuento' }))
  await userEvent.click(within(dialogo()).getByRole('tab', { name: 'Excepcional' }))
  const aplicar = within(dialogo()).getByRole('button', { name: 'Aplicar descuento' })
  await userEvent.type(within(dialogo()).getByLabelText('Valor'), '10')
  expect(aplicar).toBeDisabled()
  await userEvent.type(within(dialogo()).getByLabelText('Motivo'), '   ')
  expect(aplicar).toBeDisabled()
  await userEvent.type(within(dialogo()).getByLabelText('Motivo'), 'Cliente frecuente')
  expect(aplicar).toBeEnabled()
  await userEvent.click(aplicar)
  expect(total()).toHaveTextContent('$ 7.650')
})

test('excepcional: valor mayor a 0 y porcentaje hasta 100', async () => {
  montar()
  await armarCaso()
  await userEvent.click(screen.getByRole('button', { name: 'Descuento' }))
  await userEvent.click(within(dialogo()).getByRole('tab', { name: 'Excepcional' }))
  const aplicar = within(dialogo()).getByRole('button', { name: 'Aplicar descuento' })
  await userEvent.type(within(dialogo()).getByLabelText('Motivo'), 'Error de cocina')
  await userEvent.type(within(dialogo()).getByLabelText('Valor'), '0')
  expect(aplicar).toBeDisabled()
  await userEvent.clear(within(dialogo()).getByLabelText('Valor'))
  await userEvent.type(within(dialogo()).getByLabelText('Valor'), '101')
  expect(aplicar).toBeDisabled()
  // En pesos, 101 es válido.
  await userEvent.click(within(dialogo()).getByRole('button', { name: 'En pesos' }))
  expect(aplicar).toBeEnabled()
})

test('efectivo muestra vuelto', async () => {
  montar()
  await armarCaso()
  await aplicarCupon()
  await abrirCobroEfectivo('10000')
  expect(within(dialogo()).getByTestId('vuelto')).toHaveTextContent('Vuelto$ 2.350')
})

test('atajo de paga con', async () => {
  montar()
  await armarCaso()
  await abrirCobroEfectivo()
  await userEvent.click(within(dialogo()).getByRole('button', { name: '$ 10.000' }))
  expect(within(dialogo()).getByTestId('vuelto')).toHaveTextContent('$ 1.500')
  await userEvent.click(within(dialogo()).getByRole('button', { name: 'Justo' }))
  expect(within(dialogo()).getByTestId('vuelto')).toHaveTextContent('$ 0')
})

test('teléfono conocido completa el nombre', async () => {
  vi.mocked(ventas.buscarCliente).mockResolvedValue({ id: 'c1', nombre: 'Ana' })
  montar()
  await armarCaso()
  await abrirCobroEfectivo()
  await userEvent.type(within(dialogo()).getByLabelText(/Teléfono/), '1155667788')
  await userEvent.tab()
  expect(ventas.buscarCliente).toHaveBeenCalledWith('1155667788')
  await waitFor(() => expect(within(dialogo()).getByLabelText(/Nombre/)).toHaveValue('Ana'))
})

test('doble toque en Confirmar envía una sola venta', async () => {
  let resolver: (v: { id: string; numero: number; total: number }) => void = () => {}
  vi.mocked(ventas.registrarVenta).mockImplementation(() => new Promise((r) => (resolver = r)))
  montar()
  await armarCaso()
  await abrirCobroEfectivo()
  const boton = confirmar()
  // Dos toques en el mismo tick, antes de que React vuelva a pintar el botón deshabilitado.
  act(() => {
    boton.click()
    boton.click()
  })
  await userEvent.dblClick(boton)
  expect(ventas.registrarVenta).toHaveBeenCalledTimes(1)
  expect(boton).toBeDisabled()
  resolver({ id: 'v1', numero: 12, total: 8500 })
  expect(await screen.findByText('Venta #12 registrada')).toBeInTheDocument()
})

test('error de red conserva el pedido y permite reintentar con el mismo client_uuid', async () => {
  vi.mocked(ventas.registrarVenta)
    .mockRejectedValueOnce(new TypeError('Failed to fetch'))
    .mockResolvedValueOnce({ id: 'v1', numero: 12, total: 8500 })
  montar()
  await armarCaso()
  await abrirCobroEfectivo()
  await userEvent.click(confirmar())
  expect(await within(dialogo()).findByRole('alert')).toHaveTextContent('Sin conexión')
  expect(within(panel()).getByRole('button', { name: /Jamón y queso/ })).toBeInTheDocument()
  expect(total()).toHaveTextContent('$ 8.500')
  await userEvent.click(confirmar())
  await screen.findByText('Venta #12 registrada')
  const [primero, segundo] = vi.mocked(ventas.registrarVenta).mock.calls.map((c) => c[0].client_uuid)
  expect(primero).toBeTruthy()
  expect(segundo).toBe(primero)
})

test('TOTAL_CAMBIO recarga catálogo y conserva líneas', async () => {
  vi.mocked(ventas.registrarVenta)
    .mockRejectedValueOnce({ message: 'TOTAL_CAMBIO' })
    .mockResolvedValueOnce({ id: 'v1', numero: 13, total: 8900 })
  montar()
  await armarCaso()
  vi.mocked(catalogo.obtenerCatalogo).mockResolvedValue(cat([{ ...jyq, precio: 3200 }, gaseosa]))
  await abrirCobroEfectivo()
  await userEvent.click(confirmar())
  expect(await within(dialogo()).findByRole('alert')).toHaveTextContent('Los precios cambiaron')
  // 2 × (3200 + 500) + 1500
  await waitFor(() => expect(total()).toHaveTextContent('$ 8.900'))
  expect(within(dialogo()).getByTestId('total-cobro')).toHaveTextContent('$ 8.900')
  expect(within(panel()).getByRole('button', { name: /Jamón y queso/ })).toBeInTheDocument()
  await userEvent.click(confirmar())
  await screen.findByText('Venta #13 registrada')
  const [primera, segunda] = vi.mocked(ventas.registrarVenta).mock.calls.map((c) => c[0])
  expect(segunda.total_esperado).toBe(8900)
  // El pedido cambió: es otro intento, con otro client_uuid.
  expect(segunda.client_uuid).not.toBe(primera.client_uuid)
})

test('éxito vacía el pedido y muestra el número', async () => {
  montar()
  await armarCaso()
  await abrirCobroEfectivo()
  await userEvent.click(confirmar())
  expect(await screen.findByText('Venta #12 registrada')).toBeInTheDocument()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(total()).toHaveTextContent('$ 0')
  expect(within(panel()).queryByRole('button', { name: /Jamón y queso/ })).not.toBeInTheDocument()
  // Refresca preparados (vienen con el catálogo).
  await waitFor(() => expect(catalogo.obtenerCatalogo).toHaveBeenCalledTimes(2))
})

test('después de un éxito, el siguiente pedido usa otro client_uuid', async () => {
  montar()
  await armarCaso()
  await abrirCobroEfectivo()
  await userEvent.click(confirmar())
  await screen.findByText('Venta #12 registrada')
  await armarCaso()
  await abrirCobroEfectivo()
  await userEvent.click(confirmar())
  await waitFor(() => expect(ventas.registrarVenta).toHaveBeenCalledTimes(2))
  const [a, b] = vi.mocked(ventas.registrarVenta).mock.calls.map((c) => c[0].client_uuid)
  expect(b).not.toBe(a)
})

test('payload enviado coincide con aPayloadVenta', async () => {
  vi.mocked(ventas.buscarCliente).mockResolvedValue(null)
  montar()
  await armarCaso()
  await aplicarCupon()
  await abrirCobroEfectivo('10000')
  await userEvent.type(within(dialogo()).getByLabelText(/Nombre/), 'Ana')
  await userEvent.type(within(dialogo()).getByLabelText(/Teléfono/), '1155')
  await userEvent.click(confirmar())
  await waitFor(() => expect(ventas.registrarVenta).toHaveBeenCalledTimes(1))
  const enviado = vi.mocked(ventas.registrarVenta).mock.calls[0][0]

  let p = agregarProducto(agregarProducto(pedidoVacio(), jyq), jyq)
  p = cambiarExtra(p, p.lineas[0].key, 'jyq', 'qx', 1)
  p = agregarProducto(p, gaseosa)
  p = aplicarDescuento(p, { tipo: 'cupon', codigo: 'REDES10', modo: 'porcentaje', valor: 10 })
  const esperado = aPayloadVenta(p, {
    clientUuid: enviado.client_uuid as string,
    medioPagoId: 'efe',
    pagaCon: 10000,
    cliente: { nombre: 'Ana', telefono: '1155' },
  })
  expect(enviado).toEqual(esperado)
  expect(enviado.total_esperado).toBe(7650)
})

test('medio no efectivo no manda paga_con', async () => {
  montar()
  await armarCaso()
  await userEvent.click(screen.getByRole('button', { name: 'Cobrar' }))
  await userEvent.click(within(dialogo()).getByRole('button', { name: 'Mercado Pago' }))
  expect(within(dialogo()).queryByLabelText('Paga con')).not.toBeInTheDocument()
  await userEvent.click(confirmar())
  await waitFor(() => expect(ventas.registrarVenta).toHaveBeenCalledTimes(1))
  const enviado = vi.mocked(ventas.registrarVenta).mock.calls[0][0]
  expect(enviado).toMatchObject({ medio_pago_id: 'mp', paga_con: null, cliente: null })
})

test('el pedido sobrevive a desmontar la pantalla', async () => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const { unmount } = render(
    <QueryClientProvider client={qc}>
      <PantallaVenta />
    </QueryClientProvider>,
  )
  await tocarProducto(/Jamón y queso/)
  unmount()
  render(
    <QueryClientProvider client={qc}>
      <PantallaVenta />
    </QueryClientProvider>,
  )
  expect(total()).toHaveTextContent('$ 3.000')
})

test('mientras la venta está pendiente no se cierra el cobro, y lo agregado en ese tiempo no se pierde', async () => {
  let resolver: (v: { id: string; numero: number; total: number }) => void = () => {}
  vi.mocked(ventas.registrarVenta).mockImplementation(() => new Promise((r) => (resolver = r)))
  montar()
  await armarCaso()
  await abrirCobroEfectivo()
  await userEvent.click(confirmar())
  expect(within(dialogo()).getByRole('button', { name: 'Cerrar' })).toBeDisabled()
  // Aunque el diálogo bloquea, si el pedido cambia durante el envío no se debe vaciar.
  await tocarProducto(/Gaseosa/)
  expect(total()).toHaveTextContent('$ 10.000')
  await act(async () => resolver({ id: 'v1', numero: 12, total: 8500 }))
  expect(await screen.findByText(/Venta #12 registrada por \$ 8\.500/)).toBeInTheDocument()
  expect(screen.getByRole('alert')).toHaveTextContent(/El pedido cambió/)
  expect(total()).toHaveTextContent('$ 10.000')
})

test('si falla un refresco del catálogo, la pantalla sigue usable y avisa', async () => {
  vi.mocked(catalogo.obtenerCatalogo).mockResolvedValueOnce(cat()).mockRejectedValue(new TypeError('Failed to fetch'))
  montar()
  await armarCaso()
  await abrirCobroEfectivo()
  await userEvent.click(confirmar())
  await screen.findByText('Venta #12 registrada')
  expect(await screen.findByRole('alert')).toHaveTextContent(/No pudimos actualizar los productos.*Sin conexión/)
  expect(screen.getByRole('region', { name: 'Productos' })).toBeInTheDocument()
  expect(panel()).toBeInTheDocument()
})

test('el client_uuid del intento fallido sobrevive a remontar la pantalla', async () => {
  vi.mocked(ventas.registrarVenta)
    .mockRejectedValueOnce(new TypeError('Failed to fetch'))
    .mockResolvedValueOnce({ id: 'v1', numero: 12, total: 8500 })
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const pantalla = () => (
    <QueryClientProvider client={qc}>
      <PantallaVenta />
    </QueryClientProvider>
  )
  const { unmount } = render(pantalla())
  await armarCaso()
  await abrirCobroEfectivo()
  await userEvent.click(confirmar())
  await within(dialogo()).findByRole('alert')
  unmount()
  render(pantalla())
  await abrirCobroEfectivo()
  await userEvent.click(confirmar())
  await screen.findByText('Venta #12 registrada')
  const [a, b] = vi.mocked(ventas.registrarVenta).mock.calls.map((c) => c[0].client_uuid)
  expect(b).toBe(a)
})

test('si el pedido cambia después de un intento fallido y remontar, usa otro client_uuid', async () => {
  vi.mocked(ventas.registrarVenta).mockRejectedValueOnce(new TypeError('Failed to fetch'))
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const pantalla = () => (
    <QueryClientProvider client={qc}>
      <PantallaVenta />
    </QueryClientProvider>
  )
  const { unmount } = render(pantalla())
  await armarCaso()
  await abrirCobroEfectivo()
  await userEvent.click(confirmar())
  await within(dialogo()).findByRole('alert')
  unmount()
  render(pantalla())
  await userEvent.click(await screen.findByRole('tab', { name: 'Bebidas' }))
  await tocarProducto(/Gaseosa/)
  await abrirCobroEfectivo()
  await userEvent.click(confirmar())
  await waitFor(() => expect(ventas.registrarVenta).toHaveBeenCalledTimes(2))
  const [a, b] = vi.mocked(ventas.registrarVenta).mock.calls.map((c) => c[0].client_uuid)
  expect(b).not.toBe(a)
})
