import { useQuery } from '@tanstack/react-query'
import { NavLink, Outlet } from 'react-router'
import { useSesion } from '../auth/AuthProvider'
import { supabase } from '../lib/supabase'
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
  const { data: cajaAbierta } = useQuery({
    queryKey: ['caja_actual'],
    queryFn: async () => {
      const { data, error } = await supabase.from('caja_actual').select('id').limit(1)
      if (error) throw error
      return data.length > 0
    },
    refetchInterval: 60_000,
  })
  const items = perfil?.rol === 'encargado' ? [...NAV_TODOS, ...NAV_ENCARGADO] : NAV_TODOS

  return (
    <div className="flex min-h-screen flex-col bg-panel pb-24 lg:pb-0">
      <header className="flex flex-wrap items-center gap-4 bg-tinta px-4 py-2 text-white">
        <img src="/logo-gregorio.png" alt="Gregorio — Club de Migas" className="h-12 w-auto" />
        <span
          className={`rounded-full px-3 py-1 text-base font-bold ${cajaAbierta ? 'bg-exito' : 'bg-peligro'}`}
        >
          {cajaAbierta ? 'Caja abierta' : 'Caja cerrada'}
        </span>
        <nav
          aria-label="Principal"
          className="fixed inset-x-0 bottom-0 z-10 flex gap-2 overflow-x-auto bg-tinta p-2 lg:static lg:ml-4 lg:flex-1 lg:overflow-visible lg:p-0"
        >
          {items.map(({ a, texto }) => (
            <NavLink
              key={a}
              to={a}
              className={({ isActive }) =>
                `flex min-h-[56px] min-w-[72px] flex-1 items-center justify-center rounded-xl px-4 text-lg font-bold lg:flex-none ${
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
