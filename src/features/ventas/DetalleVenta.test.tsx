import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import * as ventas from '../../api/ventas'
import type { ProductoCatalogo } from '../../domain/pedido'
import { DetalleVenta } from './DetalleVenta'

const sesion = { perfil: { id: 'u1', usuario: 'x', nombre: 'X', rol: 'encargado' as 'cajero' | 'encargado' } }
vi.mock('../../auth/AuthProvider', () => ({ useSesion: () => sesion }))

const jyq: ProductoCatalogo = {
  id: 'jyq', nombre: 'Jamón y queso', categoriaId: null, precio: 3000, tipo: 'simple', deAntemano: false,
  removibles: [], extras: [], componentes: [],
}
vi.mock('../../api/catalogo', () => ({
  CATALOGO_KEY: ['catalogo'],
  useCatalogo: () => ({ data: { categorias: [], productos: [jyq], mediosPago: [{ id: 'efe', nombre: 'Efectivo', esEfectivo: true }], preparados: {} } }),
}))
vi.mock('../../api/ventas', () => ({
  obtenerVentaDetalle: vi.fn(),
  obtenerAuditoria: vi.fn(),
  anularVenta: vi.fn(),
  editarVenta: vi.fn(),
  codigoCupon: vi.fn(),
}))

const venta: ventas.VentaDetalle = {
  id: 'v1', numero: 7, client_uuid: 'cu1', creado_en: '2026-11-28T15:00:00Z', medio_pago_id: 'efe', medio_pago_nombre: 'Efectivo',
  cliente_nombre: null, subtotal: 3000, descuento_tipo: null, cupon_id: null, descuento_modo: null, descuento_valor: null,
  descuento_monto: 0, descuento_motivo: null, total: 3000, paga_con: null, estado: 'registrada', editada: false, motivo_anulacion: null,
  lineas: [{ id: 'l1', producto_id: 'jyq', producto_nombre: 'Jamón y queso', cantidad: 1, subtotal: 3000, mods: [] }],
}

beforeEach(() => {
  sesion.perfil.rol = 'encargado'
  vi.mocked(ventas.obtenerVentaDetalle).mockReset().mockResolvedValue(venta)
  vi.mocked(ventas.obtenerAuditoria).mockReset().mockResolvedValue([])
  vi.mocked(ventas.anularVenta).mockReset().mockResolvedValue()
  vi.mocked(ventas.editarVenta).mockReset().mockResolvedValue({ total: 6000 })
})

function montar() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter initialEntries={['/ventas/v1']}>
        <Routes><Route path="/ventas/:id" element={<DetalleVenta />} /></Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

test('cajero ve el detalle sin Editar ni Anular', async () => {
  sesion.perfil.rol = 'cajero'
  montar()
  expect(await screen.findByText('Venta #7')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Editar' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Anular' })).toBeNull()
})

test('Anular exige motivo y llama anularVenta', async () => {
  const u = userEvent.setup()
  montar()
  await u.click(await screen.findByRole('button', { name: 'Anular' }))
  const dialogo = screen.getByRole('dialog')
  const confirmar = within(dialogo).getByRole('button', { name: 'Confirmar anulación' })
  expect(confirmar).toBeDisabled()
  await u.type(within(dialogo).getByLabelText(/Motivo/), 'Error de carga')
  await u.click(confirmar)
  expect(ventas.anularVenta).toHaveBeenCalledWith('v1', 'Error de carga')
})

test('Editar: cantidad 1→2 guarda con total_esperado 6000', async () => {
  const u = userEvent.setup()
  montar()
  await u.click(await screen.findByRole('button', { name: 'Editar' }))
  await u.click(screen.getByRole('button', { name: /1 × Jamón y queso/ }))
  await u.click(screen.getByRole('button', { name: 'Sumar uno' }))
  await u.keyboard('{Escape}')
  expect(screen.getByRole('status')).toHaveTextContent('Se recalcula con los precios actuales')
  await u.click(screen.getByRole('button', { name: 'Guardar cambios' }))
  expect(ventas.editarVenta).toHaveBeenCalledWith('v1', expect.objectContaining({
    lineas: [{ producto_id: 'jyq', cantidad: 2, mods: [] }],
    total_esperado: 6000,
    medio_pago_id: 'efe',
  }))
})

test('Editar no envía la clave cliente (la venta conserva el suyo)', async () => {
  const u = userEvent.setup()
  montar()
  await u.click(await screen.findByRole('button', { name: 'Editar' }))
  await u.click(screen.getByRole('button', { name: 'Guardar cambios' }))
  const payload = vi.mocked(ventas.editarVenta).mock.calls[0][1]
  expect(payload).not.toHaveProperty('cliente')
})

test('venta en efectivo con paga_con 3000 editada 1→2 (6000) envía paga_con null', async () => {
  vi.mocked(ventas.obtenerVentaDetalle).mockResolvedValue({ ...venta, paga_con: 3000 })
  const u = userEvent.setup()
  montar()
  await u.click(await screen.findByRole('button', { name: 'Editar' }))
  await u.click(screen.getByRole('button', { name: /1 × Jamón y queso/ }))
  await u.click(screen.getByRole('button', { name: 'Sumar uno' }))
  await u.keyboard('{Escape}')
  await u.click(screen.getByRole('button', { name: 'Guardar cambios' }))
  expect(ventas.editarVenta).toHaveBeenCalledWith('v1', expect.objectContaining({ paga_con: null, total_esperado: 6000 }))
})

test('si el paga_con alcanza y el medio es efectivo, se conserva', async () => {
  vi.mocked(ventas.obtenerVentaDetalle).mockResolvedValue({ ...venta, paga_con: 5000 })
  const u = userEvent.setup()
  montar()
  await u.click(await screen.findByRole('button', { name: 'Editar' }))
  await u.click(screen.getByRole('button', { name: 'Guardar cambios' }))
  expect(ventas.editarVenta).toHaveBeenCalledWith('v1', expect.objectContaining({ paga_con: 5000 }))
})

test('Quitar descuento: el total vuelve al subtotal y se envía sin descuento', async () => {
  vi.mocked(ventas.obtenerVentaDetalle).mockResolvedValue({
    ...venta, descuento_tipo: 'excepcional', descuento_modo: 'monto', descuento_valor: 500, descuento_monto: 500,
    descuento_motivo: 'amigo', total: 2500,
  })
  const u = userEvent.setup()
  montar()
  await u.click(await screen.findByRole('button', { name: 'Editar' }))
  await u.click(screen.getByRole('button', { name: 'Quitar descuento' }))
  expect(screen.queryByRole('button', { name: 'Quitar descuento' })).toBeNull()
  await u.click(screen.getByRole('button', { name: 'Guardar cambios' }))
  expect(ventas.editarVenta).toHaveBeenCalledWith('v1', expect.objectContaining({ descuento: null, total_esperado: 3000 }))
})

test('sin descuento no se ofrece Quitar descuento', async () => {
  const u = userEvent.setup()
  montar()
  await u.click(await screen.findByRole('button', { name: 'Editar' }))
  expect(screen.queryByRole('button', { name: 'Quitar descuento' })).toBeNull()
})

test('Agregar producto suma una línea (o unidad) a la venta', async () => {
  const u = userEvent.setup()
  montar()
  await u.click(await screen.findByRole('button', { name: 'Editar' }))
  await u.click(screen.getByRole('button', { name: '+ Agregar producto' }))
  await u.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Jamón y queso/ }))
  expect(screen.getByRole('button', { name: /2 × Jamón y queso/ })).toBeInTheDocument()
  await u.click(screen.getByRole('button', { name: 'Guardar cambios' }))
  expect(ventas.editarVenta).toHaveBeenCalledWith('v1', expect.objectContaining({
    lineas: [{ producto_id: 'jyq', cantidad: 2, mods: [] }], total_esperado: 6000,
  }))
})
