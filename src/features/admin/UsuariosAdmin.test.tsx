import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import * as admin from '../../api/admin'
import { UsuariosAdmin } from './UsuariosAdmin'

vi.mock('../../api/admin', () => ({ listarUsuarios: vi.fn(), gestionarUsuario: vi.fn() }))
vi.mock('../../auth/AuthProvider', () => ({ useSesion: () => ({ perfil: { id: 'yo', usuario: 'enc', nombre: 'Enc', rol: 'encargado' } }) }))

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

const usuarios: admin.Usuario[] = [
  { id: 'yo', usuario: 'enc', nombre: 'Enc', rol: 'encargado', activo: true },
  { id: 'c1', usuario: 'caje', nombre: 'Caje', rol: 'cajero', activo: true },
]

test('en la propia fila no hay botón para desactivarse', async () => {
  vi.mocked(admin.listarUsuarios).mockResolvedValue(usuarios)
  render(<QueryClientProvider client={new QueryClient()}><UsuariosAdmin /></QueryClientProvider>)
  expect(await screen.findByText('Sos vos')).toBeInTheDocument()
  expect(screen.getAllByRole('button', { name: 'Activo' })).toHaveLength(1)
})

test('desactivar a otro pide confirmación antes de llamar', async () => {
  vi.mocked(admin.listarUsuarios).mockResolvedValue(usuarios)
  vi.mocked(admin.gestionarUsuario).mockReset().mockResolvedValue()
  const u = userEvent.setup()
  render(<QueryClientProvider client={new QueryClient()}><UsuariosAdmin /></QueryClientProvider>)
  await u.click(await screen.findByRole('button', { name: 'Activo' }))
  expect(admin.gestionarUsuario).not.toHaveBeenCalled()
  await u.click(screen.getByRole('button', { name: 'Sí, desactivar' }))
  expect(admin.gestionarUsuario).toHaveBeenCalledWith({ accion: 'desactivar', usuario_id: 'c1' })
})

test('ULTIMO_ENCARGADO se muestra traducido', async () => {
  vi.mocked(admin.listarUsuarios).mockResolvedValue(usuarios)
  vi.mocked(admin.gestionarUsuario).mockReset().mockRejectedValue(new Error('ULTIMO_ENCARGADO'))
  const u = userEvent.setup()
  render(<QueryClientProvider client={new QueryClient()}><UsuariosAdmin /></QueryClientProvider>)
  await u.click(await screen.findByRole('button', { name: 'Activo' }))
  await u.click(screen.getByRole('button', { name: 'Sí, desactivar' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('último encargado')
})
