import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import * as api from '../../api/caja'
import { AperturaCaja } from './AperturaCaja'

vi.mock('../../api/caja', async (original) => ({
  ...(await original<typeof import('../../api/caja')>()),
  abrirCaja: vi.fn(),
}))

function montar() {
  const qc = new QueryClient()
  const invalidar = vi.spyOn(qc, 'invalidateQueries')
  render(
    <QueryClientProvider client={qc}>
      <AperturaCaja />
    </QueryClientProvider>,
  )
  return invalidar
}

async function confirmar(valor: string) {
  await userEvent.type(screen.getByLabelText('Efectivo inicial'), valor)
  await userEvent.click(screen.getByRole('button', { name: 'Abrir caja' }))
  await userEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Sí, abrir caja' }))
}

describe('AperturaCaja', () => {
  it('no deja abrir sin monto', () => {
    montar()
    expect(screen.getByRole('button', { name: 'Abrir caja' })).toBeDisabled()
  })

  it('confirmar con 10000 llama abrirCaja(10000) y refresca la caja', async () => {
    vi.mocked(api.abrirCaja).mockResolvedValue('c1')
    const invalidar = montar()
    await confirmar('10000')
    await waitFor(() => expect(api.abrirCaja).toHaveBeenCalledWith(10000))
    await waitFor(() => expect(invalidar).toHaveBeenCalledWith({ queryKey: api.CAJA_ACTUAL_KEY }))
  })

  it('si la caja ya estaba abierta muestra el mensaje y refresca', async () => {
    vi.mocked(api.abrirCaja).mockRejectedValue({ message: 'CAJA_YA_ABIERTA' })
    const invalidar = montar()
    await confirmar('10000')
    expect(await screen.findByRole('alert')).toHaveTextContent('La caja ya está abierta')
    expect(invalidar).toHaveBeenCalledWith({ queryKey: api.CAJA_ACTUAL_KEY })
  })
})
