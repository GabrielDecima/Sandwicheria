import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { RequiereRol } from './RequiereRol'
import type { Perfil } from './AuthProvider'

let estado: { perfil: Perfil | null; cargando: boolean }
vi.mock('./AuthProvider', () => ({ useSesion: () => estado }))

function montar(ruta: string) {
  render(
    <MemoryRouter initialEntries={[ruta]}>
      <Routes>
        <Route path="/login" element={<p>pantalla login</p>} />
        <Route path="/caja" element={<p>pantalla caja</p>} />
        <Route path="/admin/productos" element={<RequiereRol rol="encargado"><p>pantalla admin</p></RequiereRol>} />
      </Routes>
    </MemoryRouter>,
  )
}
const perfil = (rol: Perfil['rol']): Perfil => ({ id: '1', usuario: 'u', nombre: 'U', rol })

describe('RequiereRol', () => {
  it('cajero en ruta de encargado va a /caja', () => {
    estado = { perfil: perfil('cajero'), cargando: false }
    montar('/admin/productos')
    expect(screen.getByText('pantalla caja')).toBeInTheDocument()
  })
  it('sin sesión va a /login', () => {
    estado = { perfil: null, cargando: false }
    montar('/admin/productos')
    expect(screen.getByText('pantalla login')).toBeInTheDocument()
  })
  it('encargado entra', () => {
    estado = { perfil: perfil('encargado'), cargando: false }
    montar('/admin/productos')
    expect(screen.getByText('pantalla admin')).toBeInTheDocument()
  })
  it('mientras carga no redirige', () => {
    estado = { perfil: null, cargando: true }
    montar('/admin/productos')
    expect(screen.queryByText('pantalla login')).not.toBeInTheDocument()
  })
})
