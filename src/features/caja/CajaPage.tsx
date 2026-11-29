import { useState } from 'react'
import { Link } from 'react-router'
import { useCajaActual } from '../../api/caja'
import { mensajeError } from '../../lib/errores'
import { Tarjeta } from '../../ui/Tarjeta'
import { AperturaCaja } from './AperturaCaja'

export function CajaPage() {
  const caja = useCajaActual()
  // El aviso sobrevive al cambio de vista: si abrir falló porque ya estaba abierta, se ve en la vista de caja abierta.
  const [aviso, setAviso] = useState<string | null>(null)
  if (caja.isLoading) return <p className="text-xl">Cargando…</p>
  if (caja.isError) return <p role="alert" className="text-xl font-bold text-peligro">{mensajeError(caja.error)}</p>
  if (!caja.data) return <AperturaCaja alFallar={setAviso} />
  // Placeholder: la pantalla de ventas (Tarea 13) reemplaza este bloque.
  return (
    <Tarjeta className="mx-auto flex max-w-xl flex-col gap-4">
      <h1 className="text-3xl font-extrabold text-marca-oscuro">Caja abierta</h1>
      {aviso && (
        <p role="alert" className="rounded-xl bg-peligro/10 p-3 text-lg font-bold text-peligro">
          {aviso}
        </p>
      )}
      <p className="text-xl">Abrió {caja.data.abiertaPorNombre}.</p>
      <Link
        to="/caja/cierre"
        className="min-h-[72px] rounded-2xl bg-peligro px-5 text-center text-[22px] font-extrabold leading-[72px] text-white"
      >
        Cerrar caja
      </Link>
    </Tarjeta>
  )
}
