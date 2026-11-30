import { useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { abrirCaja, CAJA_ACTUAL_KEY } from '../../api/caja'
import { mensajeError } from '../../lib/errores'
import { Boton } from '../../ui/Boton'
import { CampoNumero } from '../../ui/CampoNumero'
import { Dialogo } from '../../ui/Dialogo'
import { Monto } from '../../ui/Monto'
import { Tarjeta } from '../../ui/Tarjeta'

type Props = {
  /** Se llama si abrir falla, con el texto mostrado y el error original. */
  alFallar?: (mensaje: string, error: unknown) => void
  /** Se llama cuando la caja se abrió bien. */
  alAbrir?: () => void
}

export function AperturaCaja({ alFallar, alAbrir }: Props) {
  const qc = useQueryClient()
  const [efectivo, setEfectivo] = useState<number | null>(null)
  const [confirmando, setConfirmando] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function confirmar() {
    if (efectivo === null) return
    setEnviando(true)
    setError(null)
    try {
      await abrirCaja(efectivo)
      setConfirmando(false)
      alAbrir?.()
    } catch (e) {
      setConfirmando(false)
      const mensaje = mensajeError(e)
      setError(mensaje)
      alFallar?.(mensaje, e)
    } finally {
      setEnviando(false)
      // Éxito o CAJA_YA_ABIERTA: en ambos casos hay que releer el estado real de la caja.
      await qc.invalidateQueries({ queryKey: CAJA_ACTUAL_KEY })
    }
  }

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-6">
      <Tarjeta className="flex flex-col gap-4">
        <h1 className="text-3xl font-semibold tracking-tight text-tinta">Abrir caja</h1>
        <p className="text-lg text-suave">¿Con cuánta plata en efectivo arrancás el día?</p>
        <CampoNumero etiqueta="Efectivo inicial" sufijo="pesos" valor={efectivo} alCambiar={setEfectivo} />
        {error && (
          <p role="alert" className="rounded-lg border border-peligro/30 bg-peligro-suave p-3 text-lg font-medium text-peligro">
            {error}
          </p>
        )}
        <Boton tamano="grande" variante="exito" disabled={efectivo === null} onClick={() => setConfirmando(true)}>
          Abrir caja
        </Boton>
      </Tarjeta>
      <Dialogo abierto={confirmando} alCerrar={() => setConfirmando(false)} titulo="¿Abrimos la caja?">
        <p className="mb-2 text-lg text-suave">Vas a abrir la caja con:</p>
        <Monto valor={efectivo ?? 0} tamano="xl" className="text-exito" />
        <div className="mt-6">
          <Boton tamano="grande" variante="exito" className="w-full" disabled={enviando} onClick={() => void confirmar()}>
            {enviando ? 'Abriendo…' : 'Sí, abrir caja'}
          </Boton>
        </div>
      </Dialogo>
    </div>
  )
}
