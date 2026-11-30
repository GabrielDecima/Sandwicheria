import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import * as ventas from '../../api/ventas'
import { ListadoVentas } from './ListadoVentas'

vi.mock('../../api/catalogo', () => ({ useCatalogo: () => ({ data: { mediosPago: [{ id: 'efe', nombre: 'Efectivo', esEfectivo: true }] } }) }))
vi.mock('../../api/ventas', () => ({ hoyAR: () => '2026-11-28', listarVentas: vi.fn(), nombresDeUsuarios: vi.fn() }))

const base = { creadoEn: '2026-11-28T15:00:00Z', medioPagoId: 'efe', editada: false, conDescuento: false }

test('muestra el cajero y no cuenta las anuladas en "N ventas"', async () => {
  vi.mocked(ventas.nombresDeUsuarios).mockResolvedValue({ u1: 'María' })
  vi.mocked(ventas.listarVentas).mockResolvedValue([
    { ...base, id: 'a', numero: 2, usuarioId: 'u1', total: 3000, estado: 'registrada' },
    { ...base, id: 'b', numero: 1, usuarioId: 'u1', total: 2000, estado: 'anulada' },
  ])
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter><ListadoVentas /></MemoryRouter>
    </QueryClientProvider>,
  )
  expect(await screen.findAllByText('María')).toHaveLength(2)
  expect(screen.getByText(/1 venta \(1 anulada\)/)).toBeInTheDocument()
})
