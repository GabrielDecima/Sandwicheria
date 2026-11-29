import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import * as api from '../../api/caja'
import * as catalogo from '../../api/catalogo'
import * as ventas from '../../api/ventas'
import { CajaPage } from './CajaPage'

vi.mock('../../api/caja', async (original) => ({
  ...(await original<typeof import('../../api/caja')>()),
  obtenerCajaActual: vi.fn(),
  // useCajaActual llama a su obtenerCajaActual interno; lo rearmamos con el mock.
  useCajaActual: () => useQuery({ queryKey: api.CAJA_ACTUAL_KEY, queryFn: () => api.obtenerCajaActual() }),
  abrirCaja: vi.fn(),
}))
vi.mock('../../api/catalogo', async (original) => ({
  ...(await original<typeof import('../../api/catalogo')>()),
  obtenerCatalogo: vi.fn(),
  useCatalogo: () => useQuery({ queryKey: catalogo.CATALOGO_KEY, queryFn: () => catalogo.obtenerCatalogo() }),
}))
vi.mock('../../api/ventas', () => ({ validarCupon: vi.fn(), buscarCliente: vi.fn(), registrarVenta: vi.fn() }))

const ABIERTA = { id: 'c1', abiertaPorNombre: 'Encargado', abiertaEn: '2026-11-28T10:00:00Z' }

beforeEach(() => {
  sessionStorage.clear()
  vi.mocked(api.obtenerCajaActual).mockReset()
  vi.mocked(api.abrirCaja).mockReset()
  vi.mocked(ventas.registrarVenta).mockReset()
  vi.mocked(catalogo.obtenerCatalogo).mockResolvedValue({
    categorias: [{ id: 'sand', nombre: 'Sandwiches' }],
    productos: [
      {
        id: 'jyq', nombre: 'Jamón y queso', categoriaId: 'sand', precio: 3000, tipo: 'simple',
        deAntemano: false, removibles: [], extras: [], componentes: [],
      },
    ],
    mediosPago: [{ id: 'efe', nombre: 'Efectivo', esEfectivo: true }],
    preparados: {},
  })
})

function montar() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <CajaPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

async function abrir(valor: string) {
  const campo = await screen.findByLabelText('Efectivo inicial')
  await userEvent.clear(campo)
  await userEvent.type(campo, valor)
  await userEvent.click(screen.getByRole('button', { name: 'Abrir caja' }))
  await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Sí, abrir caja' }))
}

describe('CajaPage', () => {
  it('el aviso CAJA_YA_ABIERTA sigue visible cuando el refetch muestra la caja abierta', async () => {
    vi.mocked(api.obtenerCajaActual).mockResolvedValueOnce(null).mockResolvedValue(ABIERTA)
    vi.mocked(api.abrirCaja).mockRejectedValue({ message: 'CAJA_YA_ABIERTA' })
    montar()
    await abrir('10000')
    expect(await screen.findByText('Caja abierta')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('La caja ya está abierta'))
  })

  it('otros errores al abrir no quedan como aviso después de abrir bien', async () => {
    vi.mocked(api.obtenerCajaActual).mockResolvedValueOnce(null).mockResolvedValueOnce(null).mockResolvedValue(ABIERTA)
    vi.mocked(api.abrirCaja).mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValueOnce('c1')
    montar()
    await abrir('10000')
    expect(await screen.findByRole('alert')).toHaveTextContent('Sin conexión')
    await abrir('10000')
    expect(await screen.findByText('Caja abierta')).toBeInTheDocument()
    await screen.findByRole('region', { name: 'Productos' })
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('muestra la pantalla de venta y el acceso a cerrar caja', async () => {
    vi.mocked(api.obtenerCajaActual).mockResolvedValue(ABIERTA)
    montar()
    expect(await screen.findByRole('region', { name: 'Productos' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Cerrar caja' })).toHaveAttribute('href', '/caja/cierre')
  })

  it('SIN_CAJA_ABIERTA: ir a abrir caja y volver sin perder el pedido', async () => {
    vi.mocked(api.obtenerCajaActual)
      .mockResolvedValueOnce(ABIERTA)
      .mockResolvedValueOnce(null)
      .mockResolvedValue(ABIERTA)
    vi.mocked(api.abrirCaja).mockResolvedValue('c2')
    vi.mocked(ventas.registrarVenta).mockRejectedValue({ message: 'SIN_CAJA_ABIERTA' })
    montar()
    const grilla = await screen.findByRole('region', { name: 'Productos' })
    await userEvent.click(within(grilla).getByRole('button', { name: /Jamón y queso/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Cobrar' }))
    const dialogo = screen.getByRole('dialog')
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Efectivo' }))
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Confirmar venta' }))
    expect(await within(dialogo).findByRole('alert')).toHaveTextContent('No hay una caja abierta')
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Ir a abrir caja' }))

    expect(await screen.findByText(/Tu pedido quedó guardado/)).toBeInTheDocument()
    await abrir('5000')
    const panel = await screen.findByRole('region', { name: 'Pedido' })
    expect(within(panel).getByRole('button', { name: /1 × Jamón y queso/ })).toBeInTheDocument()
    expect(screen.getByTestId('total-pedido')).toHaveTextContent('$ 3.000')
  })
})
