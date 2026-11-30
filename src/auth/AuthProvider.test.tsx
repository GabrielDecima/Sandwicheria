import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { guardarPedido, hayPedidoGuardado } from '../features/venta/pedidoGuardado'
import { AuthProvider, useSesion } from './AuthProvider'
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

function PantallaCaja() {
  const { cerrarSesion } = useSesion()
  return (
    <>
      <p>pantalla caja</p>
      <button onClick={() => void cerrarSesion()}>Salir</button>
    </>
  )
}

const PEDIDO = {
  lineas: [
    {
      key: 'k1', cantidad: 1, mods: [],
      producto: { id: 'p', nombre: 'P', categoriaId: null, precio: 1, tipo: 'simple' as const, deAntemano: false, removibles: [], extras: [], componentes: [] },
    },
  ],
  descuento: null,
}

const cliente = new QueryClient()

function montar() {
  render(
    <QueryClientProvider client={cliente}><MemoryRouter initialEntries={['/caja']}>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<p>pantalla login</p>} />
          <Route path="/caja" element={<RequiereRol><PantallaCaja /></RequiereRol>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter></QueryClientProvider>,
  )
}
const perfilOk = { id: 'u1', usuario: 'c', nombre: 'C', rol: 'cajero', activo: true }

describe('AuthProvider', () => {
  beforeEach(() => {
    signOut.mockClear()
    sessionStorage.clear()
  })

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

  it('cerrar sesión borra el pedido guardado y su intento', async () => {
    respuesta = { data: perfilOk, error: null }
    guardarPedido(PEDIDO, 'uuid-1')
    cliente.setQueryData(['dato'], 123)
    montar()
    await userEvent.click(await screen.findByRole('button', { name: 'Salir' }))
    expect(signOut).toHaveBeenCalled()
    expect(hayPedidoGuardado()).toBe(false)
    expect(sessionStorage.length).toBe(0)
    expect(cliente.getQueryData(['dato'])).toBeUndefined()
  })

  it('perfil inactivo: también borra el pedido guardado', async () => {
    respuesta = { data: { ...perfilOk, activo: false }, error: null }
    guardarPedido(PEDIDO, 'uuid-1')
    montar()
    expect(await screen.findByText('pantalla login')).toBeInTheDocument()
    expect(hayPedidoGuardado()).toBe(false)
  })
})
