import { useState } from 'react'
import { Link } from 'react-router'
import { useCajaActual } from '../../api/caja'
import { esError, mensajeError } from '../../lib/errores'
import { Boton } from '../../ui/Boton'
import { PantallaVenta } from '../venta/PantallaVenta'
import { hayPedidoGuardado } from '../venta/pedidoGuardado'
import { AperturaCaja } from './AperturaCaja'

export function CajaPage() {
  const caja = useCajaActual()
  // El aviso sobrevive al cambio de vista: si abrir falló porque ya estaba abierta, se ve en la vista de caja abierta.
  const [aviso, setAviso] = useState<string | null>(null)
  if (caja.isLoading) return <p className="text-lg text-suave">Cargando…</p>
  if (caja.isError) return <p role="alert" className="rounded-lg border border-peligro/30 bg-peligro-suave p-3 text-xl font-medium text-peligro">{mensajeError(caja.error)}</p>
  if (!caja.data)
    return (
      <div className="flex flex-col gap-4">
        {hayPedidoGuardado() && (
          <p role="status" className="mx-auto w-full max-w-xl rounded-lg border border-miga/60 bg-miga-suave p-3 text-lg font-medium text-amber-950">
            Tu pedido quedó guardado. Abrí la caja y lo vas a ver listo para cobrar.
          </p>
        )}
        <AperturaCaja
          // Los demás errores ya los muestra la apertura; solo este tiene sentido en la vista de caja abierta.
          alFallar={(mensaje, e) => setAviso(esError(e, 'CAJA_YA_ABIERTA') ? mensaje : null)}
          alAbrir={() => setAviso(null)}
        />
      </div>
    )
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="flex items-center gap-2 text-lg text-suave">
          <span aria-hidden="true" className="size-2.5 rounded-full bg-exito" />
          <span className="font-semibold text-exito">Caja abierta</span> · Abrió {caja.data.abiertaPorNombre}
        </p>
        <Link
          to="/caja/cierre"
          className="flex min-h-[56px] items-center justify-center gap-2 rounded-lg border border-peligro/40 bg-white px-5 text-lg font-semibold text-peligro shadow-sm transition-colors hover:bg-peligro-suave focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-marca"
        >
          Cerrar caja
        </Link>
      </div>
      {aviso && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-peligro/30 bg-peligro-suave p-3 text-lg font-medium text-peligro">
          <span>{aviso}</span>
          <Boton variante="secundario" onClick={() => setAviso(null)}>
            Entendido
          </Boton>
        </div>
      )}
      <PantallaVenta />
    </div>
  )
}
