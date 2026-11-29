import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query'
import { MemoryRouter } from 'react-router'
import * as api from '../../api/caja'
import { CajaPage } from './CajaPage'

vi.mock('../../api/caja', async (original) => ({
  ...(await original<typeof import('../../api/caja')>()),
  obtenerCajaActual: vi.fn(),
  // useCajaActual llama a su obtenerCajaActual interno; lo rearmamos con el mock.
  useCajaActual: () => useQuery({ queryKey: api.CAJA_ACTUAL_KEY, queryFn: () => api.obtenerCajaActual() }),
  abrirCaja: vi.fn(),
}))

describe('CajaPage', () => {
  it('el aviso CAJA_YA_ABIERTA sigue visible cuando el refetch muestra la caja abierta', async () => {
    vi.mocked(api.obtenerCajaActual)
      .mockResolvedValueOnce(null)
      .mockResolvedValue({ id: 'c1', abiertaPorNombre: 'Encargado', abiertaEn: '2026-11-28T10:00:00Z' })
    vi.mocked(api.abrirCaja).mockRejectedValue({ message: 'CAJA_YA_ABIERTA' })
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <MemoryRouter>
          <CajaPage />
        </MemoryRouter>
      </QueryClientProvider>,
    )
    await userEvent.type(await screen.findByLabelText('Efectivo inicial'), '10000')
    await userEvent.click(screen.getByRole('button', { name: 'Abrir caja' }))
    await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Sí, abrir caja' }))
    expect(await screen.findByText('Caja abierta')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('La caja ya está abierta'))
  })
})
