import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import * as admin from '../../api/admin'
import { UsuariosAdmin } from './UsuariosAdmin'

vi.mock('../../api/admin', () => ({ listarUsuarios: vi.fn(), gestionarUsuario: vi.fn() }))

test('crear con usuario "a b" muestra el mensaje de USUARIO_INVALIDO', async () => {
  vi.mocked(admin.listarUsuarios).mockResolvedValue([])
  vi.mocked(admin.gestionarUsuario).mockRejectedValue(new Error('USUARIO_INVALIDO'))
  const u = userEvent.setup()
  render(<QueryClientProvider client={new QueryClient()}><UsuariosAdmin /></QueryClientProvider>)
  await u.click(screen.getByRole('button', { name: '+ Nuevo usuario' }))
  await u.type(screen.getByLabelText('Usuario (para ingresar)'), 'a b')
  await u.type(screen.getByLabelText('Nombre'), 'Ana')
  await u.type(screen.getByLabelText('Contraseña (mínimo 6)'), '123456')
  await u.click(screen.getByRole('button', { name: 'Guardar' }))
  expect(admin.gestionarUsuario).toHaveBeenCalledWith({ accion: 'crear', usuario: 'a b', nombre: 'Ana', rol: 'cajero', password: '123456' })
  expect(await screen.findByRole('alert')).toHaveTextContent('El usuario no es válido')
})
