import type React from 'react'
import { NavLink, Outlet } from 'react-router'
import { ChartColumn, LogOut, Package, Receipt, Settings, ShoppingCart, Users, type LucideIcon } from 'lucide-react'
import { useCajaActual } from '../api/caja'
import { useSesion } from '../auth/AuthProvider'

const NAV_TODOS: { a: string; texto: string; Icono: LucideIcon }[] = [
  { a: '/caja', texto: 'Caja', Icono: ShoppingCart },
  { a: '/ventas', texto: 'Ventas', Icono: Receipt },
  { a: '/stock', texto: 'Stock', Icono: Package },
]
const NAV_ENCARGADO: typeof NAV_TODOS = [
  { a: '/admin/productos', texto: 'Admin', Icono: Settings },
  { a: '/reportes', texto: 'Reportes', Icono: ChartColumn },
  { a: '/clientes', texto: 'Clientes', Icono: Users },
]

export function Layout() {
  const { perfil, cerrarSesion } = useSesion()
  const caja = useCajaActual()
  // Mientras carga o si falla, no afirmamos que la caja está cerrada.
  const estadoCaja = caja.isSuccess
    ? caja.data
      ? { texto: 'Caja abierta', punto: 'bg-emerald-400' }
      : { texto: 'Caja cerrada', punto: 'bg-red-400' }
    : { texto: caja.isError ? 'Caja sin datos' : 'Verificando caja…', punto: 'bg-white/40' }
  const items = perfil?.rol === 'encargado' ? [...NAV_TODOS, ...NAV_ENCARGADO] : NAV_TODOS
  const dosFilas = items.length > 3

  return (
    <div
      className={`flex min-h-screen flex-col bg-panel lg:pb-0 ${dosFilas ? 'pb-44' : 'pb-24'}`}
      // Alto de la barra inferior (celular/tablet): otras barras fijas se apoyan encima.
      style={{ '--alto-nav': dosFilas ? '152px' : '80px' } as React.CSSProperties}
    >
      <header className="sticky top-0 z-10 flex items-center gap-4 border-b border-white/10 bg-tinta px-4 text-white lg:h-[72px]">
        <div className="flex shrink-0 items-center gap-3 py-2">
          <img src="/logo-gregorio.png" alt="Gregorio — Club de Migas" className="size-11 rounded-full ring-1 ring-white/20" />
          <div className="hidden leading-tight 2xl:block">
            <p className="text-base font-semibold">Gregorio</p>
            <p className="text-sm text-white/60">Caja y stock</p>
          </div>
        </div>
        <span className="inline-flex shrink-0 items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-base font-medium whitespace-nowrap">
          <span aria-hidden="true" className={`size-2.5 rounded-full ${estadoCaja.punto}`} />
          {estadoCaja.texto}
        </span>
        <nav
          aria-label="Principal"
          className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-3 gap-1 border-t border-white/10 bg-tinta p-2 lg:static lg:ml-4 lg:flex lg:h-full lg:flex-1 lg:gap-1 lg:border-0 lg:p-0"
        >
          {items.map(({ a, texto, Icono }) => (
            <NavLink
              key={a}
              to={a}
              className={({ isActive }) =>
                `relative flex min-h-[64px] flex-col items-center justify-center gap-1 rounded-lg px-3 text-base font-medium transition-colors lg:h-full lg:min-h-0 lg:flex-row lg:gap-2 lg:rounded-none lg:px-3 xl:px-4 ${
                  isActive ? 'bg-white/10 text-white lg:bg-transparent' : 'text-white/65 hover:bg-white/5 hover:text-white'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <Icono aria-hidden="true" className={`size-6 lg:size-5 ${isActive ? 'text-miga lg:text-white' : ''}`} strokeWidth={2} />
                  {texto}
                  {isActive && (
                    <span aria-hidden="true" className="absolute inset-x-2 bottom-0 hidden h-1 rounded-t bg-miga lg:block" />
                  )}
                </>
              )}
            </NavLink>
          ))}
        </nav>
        <div className="ml-auto flex shrink-0 items-center gap-3 py-2">
          <span className="hidden text-base font-medium whitespace-nowrap text-white/80 2xl:inline">{perfil?.nombre}</span>
          <button
            type="button"
            onClick={() => void cerrarSesion()}
            className="inline-flex min-h-[48px] items-center gap-2 rounded-lg border border-white/20 px-4 text-base font-semibold text-white transition-colors hover:bg-white/10 focus-visible:outline-3 focus-visible:outline-miga"
          >
            <LogOut aria-hidden="true" className="size-5" />
            Salir
          </button>
        </div>
      </header>
      <main className="mx-auto w-full max-w-[1400px] flex-1 p-4 lg:p-6">
        <Outlet />
      </main>
    </div>
  )
}
