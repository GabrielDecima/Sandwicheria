import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import * as ventas from '../../api/ventas'
import { ClientesPage } from './ClientesPage'

vi.mock('../../api/ventas', () => ({ reporteClientes: vi.fn() }))

test('la búsqueda por teléfono ignora espacios y guiones', async () => {
  vi.mocked(ventas.reporteClientes).mockResolvedValue([
    { id: 'a', nombre: 'Ana', telefono: '1155551234', compras: 2, total: 100, ultimaCompra: '2026-11-28T15:00:00Z' },
    { id: 'b', nombre: 'Beto', telefono: '1166667777', compras: 1, total: 50, ultimaCompra: '2026-11-28T15:00:00Z' },
  ])
  const u = userEvent.setup()
  render(<QueryClientProvider client={new QueryClient()}><ClientesPage /></QueryClientProvider>)
  await screen.findByText('Ana')
  await u.type(screen.getByRole('searchbox'), '11 5555-12')
  expect(screen.getByText('Ana')).toBeInTheDocument()
  expect(screen.queryByText('Beto')).toBeNull()
})
