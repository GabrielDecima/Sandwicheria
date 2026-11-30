import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import * as reportes from '../../api/reportes'
import { ReportesPage } from './ReportesPage'

vi.mock('../../api/reportes', async (orig) => {
  const real = await orig<typeof import('../../api/reportes')>()
  return {
    ...real,
    reporteBalance: vi.fn(), reporteProductos: vi.fn(), reporteUnidades: vi.fn(), reporteCajeros: vi.fn(),
    reporteCajas: vi.fn(), reporteDescuentos: vi.fn(), reporteDesperdicio: vi.fn(), panelHoy: vi.fn(),
  }
})

beforeEach(() => {
  vi.mocked(reportes.reporteBalance).mockReset().mockResolvedValue({
    totalVentas: 0, cantidadVentas: 0, ticketPromedio: 0, totalDescuentos: 0, porMedio: [], anuladas: { cantidad: 0, total: 0 },
  })
  for (const f of [reportes.reporteProductos, reportes.reporteUnidades, reportes.reporteCajeros, reportes.reporteCajas, reportes.reporteDesperdicio])
    vi.mocked(f).mockReset().mockResolvedValue([])
  vi.mocked(reportes.reporteDescuentos).mockReset().mockResolvedValue({
    cupones: [],
    excepcionales: [{ ventaId: 'v9', numero: 9, creadoEn: '2026-11-28T15:00:00Z', usuario: 'Juan', monto: 500, motivo: 'Cliente habitual' }],
  })
  vi.mocked(reportes.panelHoy).mockReset().mockResolvedValue({ totalHoy: 125000, cantidadHoy: 40, caja: { abiertaPor: 'María', abiertaEn: '' }, alertasStock: 2 })
})

function montar() {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter><ReportesPage /></MemoryRouter>
    </QueryClientProvider>,
  )
}

test('calcularRango usa el día argentino', () => {
  // 02:30 UTC del 29 es todavía 28 en Argentina
  const ahora = new Date('2026-11-29T02:30:00Z')
  expect(reportes.calcularRango('hoy', ahora)).toEqual({ desde: '2026-11-28', hasta: '2026-11-28' })
  expect(reportes.calcularRango('ayer', ahora)).toEqual({ desde: '2026-11-27', hasta: '2026-11-27' })
  expect(reportes.calcularRango('7dias', ahora)).toEqual({ desde: '2026-11-22', hasta: '2026-11-28' })
  expect(reportes.calcularRango('mes', ahora)).toEqual({ desde: '2026-11-01', hasta: '2026-11-28' })
})

test('rango "Ayer" llama reporteBalance(ayer, ayer) en zona AR', async () => {
  montar()
  await userEvent.click(screen.getByRole('button', { name: 'Ayer' }))
  const { desde } = reportes.calcularRango('ayer')
  expect(reportes.reporteBalance).toHaveBeenLastCalledWith(desde, desde)
})

test('panel muestra el total del día y quién abrió la caja', async () => {
  montar()
  expect(await screen.findByText('$ 125.000')).toBeInTheDocument()
  expect(screen.getByText('Caja abierta por María')).toBeInTheDocument()
})

test('listado de excepcionales muestra el motivo', async () => {
  montar()
  expect(await screen.findByText(/Cliente habitual/)).toBeInTheDocument()
})

test('caja modificada después del cierre muestra esperado original y actual', async () => {
  vi.mocked(reportes.reporteCajas).mockResolvedValue([{
    id: 'c1', abiertaPor: 'María', abiertaEn: '2026-11-28T12:00:00Z', cerradaPor: 'María', cerradaEn: '2026-11-28T22:00:00Z',
    esperado: 20800, contado: 20600, diferencia: -200, modificadaPostCierre: true, esperadoActual: 19000,
  }])
  montar()
  const aviso = await screen.findByText(/Modificada después del cierre/)
  expect(aviso).toHaveTextContent(/esperado original \$\s?20\.800, esperado actual \$\s?19\.000/)
})
