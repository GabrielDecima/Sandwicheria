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
    <div className="flex flex-col gap-4">
      <nav aria-label="Administración" className="flex flex-wrap gap-2">
        {SECCIONES.map(([ruta, texto]) => (
          <NavLink
            key={ruta}
            to={`/admin/${ruta}`}
            className={({ isActive }) =>
              `inline-flex min-h-[48px] items-center rounded-xl px-4 text-lg font-bold ${isActive ? 'bg-marca text-white' : 'bg-panel text-marca-oscuro'}`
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
