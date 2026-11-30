import type React from 'react'
import { NavLink, Outlet } from 'react-router'
import { useCajaActual } from '../api/caja'
import { useSesion } from '../auth/AuthProvider'
import { Boton } from './Boton'

const NAV_TODOS = [
  { a: '/caja', texto: 'Caja' },
  { a: '/ventas', texto: 'Ventas' },
  { a: '/stock', texto: 'Stock' },
]
const NAV_ENCARGADO = [
  { a: '/admin/productos', texto: 'Admin' },
  { a: '/reportes', texto: 'Reportes' },
  { a: '/clientes', texto: 'Clientes' },
]

export function Layout() {
  const { perfil, cerrarSesion } = useSesion()
  const caja = useCajaActual()
  // Mientras carga o si falla, no afirmamos que la caja está cerrada.
  const estadoCaja = caja.isSuccess
    ? caja.data
      ? { texto: 'Caja abierta', color: 'bg-exito' }
      : { texto: 'Caja cerrada', color: 'bg-peligro' }
    : { texto: caja.isError ? 'Caja sin datos' : 'Verificando caja…', color: 'bg-white/20' }
  const items = perfil?.rol === 'encargado' ? [...NAV_TODOS, ...NAV_ENCARGADO] : NAV_TODOS
  const dosFilas = items.length > 3

  return (
    <div
      className={`flex min-h-screen flex-col bg-panel lg:pb-0 ${dosFilas ? 'pb-40' : 'pb-24'}`}
      // Alto de la barra inferior (celular/tablet): otras barras fijas se apoyan encima.
      style={{ '--alto-nav': dosFilas ? '136px' : '72px' } as React.CSSProperties}
    >
      <header className="flex flex-wrap items-center gap-4 bg-tinta px-4 py-2 text-white">
        <img src="/logo-gregorio.png" alt="Gregorio — Club de Migas" className="h-12 w-12 rounded-full" />
        <span className={`rounded-full px-3 py-1 text-xl font-extrabold ${estadoCaja.color}`}>{estadoCaja.texto}</span>
        <nav
          aria-label="Principal"
          className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-3 gap-2 bg-tinta p-2 lg:static lg:ml-4 lg:flex lg:flex-1 lg:p-0"
        >
          {items.map(({ a, texto }) => (
            <NavLink
              key={a}
              to={a}
              className={({ isActive }) =>
                `flex min-h-[56px] items-center justify-center rounded-xl px-2 text-lg lg:px-4 font-bold lg:flex-none ${
                  isActive ? 'bg-miga text-tinta' : 'bg-white/10 text-white hover:bg-white/20'
                }`
              }
            >
              {texto}
            </NavLink>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-3">
          <span className="text-lg font-bold">{perfil?.nombre}</span>
          <Boton variante="secundario" onClick={() => void cerrarSesion()}>
            Salir
          </Boton>
        </div>
      </header>
      <main className="flex-1 p-4">
        <Outlet />
      </main>
    </div>
  )
}
