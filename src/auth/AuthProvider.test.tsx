import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { AuthProvider } from './AuthProvider'
import { RequiereRol } from './RequiereRol'

type Resp = { data: unknown; error: unknown }
let respuesta: Resp
const signOut = vi.fn(async () => ({ error: null }))

vi.mock('../lib/supabase', () => ({
  supabase: {
    auth: {
      onAuthStateChange: (cb: (e: string, s: unknown) => void) => {
        cb('INITIAL_SESSION', { user: { id: 'u1' } })
        return { data: { subscription: { unsubscribe: () => {} } } }
      },
      signOut: () => signOut(),
    },
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => respuesta }) }) }),
  },
}))

function montar() {
  render(
    <MemoryRouter initialEntries={['/caja']}>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<p>pantalla login</p>} />
          <Route path="/caja" element={<RequiereRol><p>pantalla caja</p></RequiereRol>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  )
}
const perfilOk = { id: 'u1', usuario: 'c', nombre: 'C', rol: 'cajero', activo: true }

describe('AuthProvider', () => {
  beforeEach(() => signOut.mockClear())

  it('error de red al cargar el perfil: mantiene la sesión y ofrece Reintentar', async () => {
    respuesta = { data: null, error: { message: 'Failed to fetch' } }
    montar()
    expect(await screen.findByText(/Sin conexión/)).toBeInTheDocument()
    expect(screen.queryByText('pantalla login')).not.toBeInTheDocument()
    expect(signOut).not.toHaveBeenCalled()

    respuesta = { data: perfilOk, error: null }
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText('pantalla caja')).toBeInTheDocument()
  })

  it('perfil inexistente: cierra la sesión', async () => {
    respuesta = { data: null, error: null }
    montar()
    expect(await screen.findByText('pantalla login')).toBeInTheDocument()
    expect(signOut).toHaveBeenCalled()
  })

  it('perfil inactivo: cierra la sesión', async () => {
    respuesta = { data: { ...perfilOk, activo: false }, error: null }
    montar()
    expect(await screen.findByText('pantalla login')).toBeInTheDocument()
    expect(signOut).toHaveBeenCalled()
  })
})
