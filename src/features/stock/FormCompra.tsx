import { useState } from 'react'
import { registrarCompra, useRefrescarStock, type StockInsumo } from '../../api/stock'
import { Boton } from '../../ui/Boton'
import { CampoNumero } from '../../ui/CampoNumero'
import { useEnvio } from './useEnvio'

type Props = { insumo: StockInsumo; alTerminar: () => void; alCambiarEnvio?: (enviando: boolean) => void }

const SUFIJO = { g: 'g', ml: 'ml', unidad: 'u' } as const

export function FormCompra({ insumo, alTerminar, alCambiarEnvio }: Props) {
  const refrescar = useRefrescarStock()
  const [cantidad, setCantidad] = useState<number | null>(null)
  const [motivo, setMotivo] = useState('')
  const { enviando, error, enviar } = useEnvio(alCambiarEnvio)
  const valida = cantidad !== null && cantidad > 0

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (!valida || cantidad === null) return
        // Al confirmarse el registro se cierra al instante; refrescar es de mejor esfuerzo y nunca invita a reenviar.
        void enviar(
          async () => {
            await registrarCompra(insumo.insumoId, cantidad, motivo)
          },
          () => {
            alTerminar()
            void refrescar().catch(() => undefined)
          },
        )
      }}
    >
      <p className="text-lg font-semibold">{insumo.nombre}</p>
      <CampoNumero
        valor={cantidad}
        alCambiar={setCantidad}
        etiqueta="Cantidad comprada"
        sufijo={insumo.unidad ? SUFIJO[insumo.unidad] : undefined}
      />
      <div className="flex flex-col gap-1">
        <label htmlFor="compra-nota" className="font-medium text-tinta">Nota (opcional)</label>
        <input
          id="compra-nota"
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          className="min-h-[48px] rounded-lg border border-borde bg-white px-3 shadow-sm text-lg focus:border-marca focus:ring-3 focus:ring-marca/20 focus:outline-none"
        />
      </div>
      {error && <p role="alert" className="rounded-lg border border-peligro/30 bg-peligro-suave p-3 text-lg font-medium text-peligro">{error}</p>}
      <Boton type="submit" tamano="grande" disabled={!valida || enviando}>
        {enviando ? 'Guardando…' : 'Cargar compra'}
      </Boton>
    </form>
  )
}
