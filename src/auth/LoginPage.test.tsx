import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { LoginPage } from './LoginPage'

// Función simple (no vi.fn): vitest deja sin manejar las promesas rechazadas de los mocks.
let iniciarSesion: () => Promise<void>
vi.mock('./AuthProvider', () => ({
  useSesion: () => ({ perfil: null, cargando: false, iniciarSesion: () => iniciarSesion(), cerrarSesion: vi.fn() }),
}))

const montar = () => render(<MemoryRouter><LoginPage /></MemoryRouter>)

describe('LoginPage', () => {
  it('credenciales malas muestran el mensaje', async () => {
    iniciarSesion = () => Promise.reject({ message: 'Invalid login credentials' })
    montar()
    await userEvent.type(screen.getByLabelText('Usuario'), 'cajero')
    await userEvent.type(screen.getByLabelText('Contraseña'), 'mala')
    await userEvent.click(screen.getByRole('button', { name: 'Ingresar' }))
    expect(await screen.findByText('Usuario o contraseña incorrectos')).toBeInTheDocument()
  })

  it('deshabilita Ingresar mientras carga', async () => {
    let resolver!: () => void
    iniciarSesion = () => new Promise<void>((r) => { resolver = r })
    montar()
    await userEvent.type(screen.getByLabelText('Usuario'), 'cajero')
    await userEvent.type(screen.getByLabelText('Contraseña'), 'x')
    await userEvent.click(screen.getByRole('button', { name: 'Ingresar' }))
    expect(screen.getByRole('button', { name: /Ingresando/ })).toBeDisabled()
    resolver()
    await waitFor(() => expect(screen.getByRole('button', { name: 'Ingresar' })).toBeEnabled())
  })
})
