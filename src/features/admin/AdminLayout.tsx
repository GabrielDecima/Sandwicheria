import { NavLink, Outlet } from 'react-router'

const SECCIONES = [
  ['productos', 'Productos'],
  ['categorias', 'Categorías'],
  ['insumos', 'Insumos'],
  ['extras', 'Extras'],
  ['cupones', 'Cupones'],
  ['medios-pago', 'Medios de pago'],
  ['usuarios', 'Usuarios'],
] as const

export function AdminLayout() {
  return (
    <div className="flex flex-col gap-5">
      <nav aria-label="Administración" className="sin-barra -mx-4 flex gap-1 overflow-x-auto overflow-y-hidden border-b border-borde px-4 lg:mx-0 lg:px-0">
        {SECCIONES.map(([ruta, texto]) => (
          <NavLink
            key={ruta}
            to={`/admin/${ruta}`}
            className={({ isActive }) =>
              `-mb-px inline-flex min-h-[52px] shrink-0 items-center border-b-[3px] px-4 text-lg font-medium transition-colors ${isActive ? 'border-marca text-marca' : 'border-transparent text-suave hover:text-tinta'}`
            }
          >
            {texto}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </div>
  )
}
