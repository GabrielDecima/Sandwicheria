import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { CuponesAdmin, estadoDeCupon, normalizarCupon, validarCupon } from './CuponesAdmin'

vi.mock('../../api/admin', async (orig) => ({
  ...(await orig<typeof import('../../api/admin')>()),
  useListaAdmin: () => ({ data: [], isLoading: false, isError: false }),
}))

test('normaliza el código a mayúsculas y valida el porcentaje', () => {
  expect(normalizarCupon({ codigo: ' redes10 ', vence_el: '' })).toEqual({ codigo: 'REDES10', vence_el: null })
  expect(validarCupon({ codigo: 'X', tipo: 'porcentaje', valor: 150 })).toMatch(/100/)
  expect(validarCupon({ codigo: 'X', tipo: 'porcentaje', valor: 10 })).toBeNull()
})

test('cupón "redes10" se guarda como "REDES10"; porcentaje 150 no deja guardar', async () => {
  const u = userEvent.setup()
  const guardar = vi.fn().mockResolvedValue(undefined)
  render(<QueryClientProvider client={new QueryClient()}><CuponesAdmin guardar={guardar} /></QueryClientProvider>)
  await u.click(screen.getByRole('button', { name: '+ Nuevo' }))
  await u.type(screen.getByLabelText('Código'), 'redes10')
  await u.type(screen.getByLabelText('Valor'), '150')
  expect(screen.getByRole('alert')).toHaveTextContent(/100/)
  expect(screen.getByRole('button', { name: 'Guardar' })).toBeDisabled()
  await u.clear(screen.getByLabelText('Valor'))
  await u.type(screen.getByLabelText('Valor'), '10')
  await u.click(screen.getByRole('button', { name: 'Guardar' }))
  expect(guardar).toHaveBeenCalledWith('cupones', expect.objectContaining({ codigo: 'REDES10', tipo: 'porcentaje', valor: 10 }))
})

test('el estado del cupón: Inactivo tiene prioridad sobre Vencido y Activo', () => {
  expect(estadoDeCupon({ activo: false, vence_el: '2000-01-01' }).texto).toBe('Inactivo')
  expect(estadoDeCupon({ activo: false, vence_el: null }).texto).toBe('Inactivo')
  expect(estadoDeCupon({ activo: true, vence_el: '2000-01-01' }).texto).toBe('Vencido')
  expect(estadoDeCupon({ activo: true, vence_el: null }).texto).toBe('Activo')
})
