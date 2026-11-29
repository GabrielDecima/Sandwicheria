import { Tarjeta } from './Tarjeta'

/** Pantalla provisoria: cada tarea posterior reemplaza su ruta por la pantalla real. */
export function Pendiente({ titulo }: { titulo: string }) {
  return (
    <Tarjeta>
      <h1 className="text-2xl font-extrabold text-marca-oscuro">{titulo}</h1>
      <p className="mt-2 text-lg">Esta pantalla todavía no está lista.</p>
    </Tarjeta>
  )
}
