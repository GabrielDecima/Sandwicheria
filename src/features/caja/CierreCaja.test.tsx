import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import * as api from '../../api/caja'
import { CierreCaja } from './CierreCaja'

vi.mock('../../api/caja', async (original) => ({
  ...(await original<typeof import('../../api/caja')>()),
  useCajaActual: () => ({
    data: { id: 'caja1', abiertaPorNombre: 'Cajero', abiertaEn: '2026-11-28T10:00:00Z' },
    isLoading: false,
    isError: false,
  }),
  obtenerResumenCaja: vi.fn(),
  obtenerPreparados: vi.fn(),
  cerrarCaja: vi.fn(),
}))

const resumen: api.ResumenCaja = {
  efectivoInicial: 5000,
  ventasEfectivo: 8000,
  efectivoEsperado: 13000,
  totalVentas: 20000,
  cantidadVentas: 10,
  totalDescuentos: 0,
  porMedio: [
    { medioPagoId: 'e', nombre: 'Efectivo', total: 8000, cantidad: 4 },
    { medioPagoId: 'm', nombre: 'Mercado Pago', total: 12000, cantidad: 6 },
  ],
}

beforeEach(() => {
  vi.mocked(api.obtenerResumenCaja).mockResolvedValue(resumen)
  vi.mocked(api.obtenerPreparados).mockResolvedValue([
    { productoId: 'jyq', nombre: 'JyQ', disponibles: 3 },
    { productoId: 'vacio', nombre: 'Lomito', disponibles: 0 },
  ])
  vi.mocked(api.cerrarCaja).mockResolvedValue({ ...resumen, efectivoContado: 12800, diferencia: -200 })
})

const montar = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>
        <CierreCaja />
      </MemoryRouter>
    </QueryClientProvider>,
  )

async function contar(valor: string) {
  const campo = await screen.findByLabelText('Efectivo contado')
  await userEvent.clear(campo)
  await userEvent.type(campo, valor)
}

async function confirmarCierre() {
  await userEvent.click(screen.getByRole('button', { name: 'Cerrar caja' }))
  await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Sí, cerrar caja' }))
}

describe('CierreCaja', () => {
  it('muestra totales por medio y la diferencia en vivo', async () => {
    montar()
    expect(await screen.findByText(/Mercado Pago/)).toBeInTheDocument()
    await contar('12800')
    expect(screen.getByText('Faltan $ 200')).toBeInTheDocument()
    await contar('13100')
    expect(screen.getByText('Sobran $ 100')).toBeInTheDocument()
    await contar('13000')
    expect(screen.getByText('Cuadra')).toBeInTheDocument()
  })

  it('cierra con confirmación y manda el sobrante a descartar por defecto', async () => {
    montar()
    await contar('12800')
    expect(screen.getByLabelText('JyQ')).toHaveValue('3')
    expect(screen.queryByLabelText('Lomito')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Descartar' })).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar caja' }))
    expect(api.cerrarCaja).not.toHaveBeenCalled()
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Sí, cerrar caja' }))
    await waitFor(() =>
      expect(api.cerrarCaja).toHaveBeenCalledWith('caja1', 12800, [
        { producto_id: 'jyq', cantidad_real: 3, accion: 'descartar' },
      ]),
    )
    expect(await screen.findByText('Caja cerrada')).toBeInTheDocument()
  })

  it('permite conservar y cambiar la cantidad', async () => {
    montar()
    await contar('13000')
    await userEvent.click(await screen.findByRole('button', { name: 'Conservar' }))
    const cant = screen.getByLabelText('JyQ')
    await userEvent.clear(cant)
    await userEvent.type(cant, '2')
    await confirmarCierre()
    await waitFor(() =>
      expect(api.cerrarCaja).toHaveBeenCalledWith('caja1', 13000, [
        { producto_id: 'jyq', cantidad_real: 2, accion: 'conservar' },
      ]),
    )
  })

  it('muestra el error si falla el cierre', async () => {
    vi.mocked(api.cerrarCaja).mockRejectedValue({ message: 'CAJA_NO_ABIERTA' })
    montar()
    await contar('13000')
    await confirmarCierre()
    expect(await screen.findByRole('alert')).toHaveTextContent('La caja no está abierta')
  })

  it('no deja cerrar si se borra la cantidad de un sobrante', async () => {
    montar()
    await contar('13000')
    await userEvent.clear(screen.getByLabelText('JyQ'))
    expect(screen.getByRole('button', { name: 'Cerrar caja' })).toBeDisabled()
    expect(screen.getByRole('alert')).toHaveTextContent('Revisá las cantidades')
    expect(api.cerrarCaja).not.toHaveBeenCalled()
  })
})
