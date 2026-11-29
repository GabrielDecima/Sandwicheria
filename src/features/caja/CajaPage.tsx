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
  if (caja.isLoading) return <p className="text-xl">Cargando…</p>
  if (caja.isError) return <p role="alert" className="text-xl font-bold text-peligro">{mensajeError(caja.error)}</p>
  if (!caja.data)
    return (
      <div className="flex flex-col gap-4">
        {hayPedidoGuardado() && (
          <p role="status" className="mx-auto w-full max-w-xl rounded-xl bg-miga p-3 text-lg font-bold text-tinta">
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
        <p className="text-lg">
          <span className="font-extrabold text-exito">Caja abierta</span> · Abrió {caja.data.abiertaPorNombre}
        </p>
        <Link
          to="/caja/cierre"
          className="flex min-h-[72px] min-w-[72px] items-center justify-center rounded-2xl bg-peligro px-5 text-[22px] font-extrabold text-white transition hover:brightness-95 active:scale-95 focus-visible:outline-4 focus-visible:outline-miga"
        >
          Cerrar caja
        </Link>
      </div>
      {aviso && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-peligro/10 p-3 text-lg font-bold text-peligro">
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
