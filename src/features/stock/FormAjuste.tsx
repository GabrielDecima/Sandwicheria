import { useState } from 'react'
import { ajustarStock, useRefrescarStock, type StockInsumo } from '../../api/stock'
import { formatearCantidad } from '../../lib/cantidad'
import { Boton } from '../../ui/Boton'
import { CampoNumero } from '../../ui/CampoNumero'
import { useEnvio } from './useEnvio'

type Props = { insumo: StockInsumo; alTerminar: () => void; alCambiarEnvio?: (enviando: boolean) => void }

const SUFIJO = { g: 'g', ml: 'ml', unidad: 'u' } as const

export function FormAjuste({ insumo, alTerminar, alCambiarEnvio }: Props) {
  const refrescar = useRefrescarStock()
  const [contado, setContado] = useState<number | null>(null)
  const [motivo, setMotivo] = useState('')
  const { enviando, error, enviar } = useEnvio(alCambiarEnvio)
  const valido = contado !== null && contado >= 0 && motivo.trim() !== ''

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (!valido || contado === null) return
        // Al confirmarse el registro se cierra al instante; refrescar es de mejor esfuerzo y nunca invita a reenviar.
        void enviar(
          async () => {
            await ajustarStock(insumo.insumoId, contado, motivo.trim())
          },
          () => {
            alTerminar()
            void refrescar().catch(() => undefined)
          },
        )
      }}
    >
      <p className="text-xl font-bold">{insumo.nombre}</p>
      <p className="text-lg">
        En el sistema: <span className="text-2xl font-extrabold">{formatearCantidad(insumo.stock, insumo.unidad)}</span>
      </p>
      <CampoNumero
        valor={contado}
        alCambiar={setContado}
        etiqueta="Stock contado"
        sufijo={insumo.unidad ? SUFIJO[insumo.unidad] : undefined}
      />
      <div className="flex flex-col gap-1">
        <label htmlFor="ajuste-motivo" className="font-bold text-marca-oscuro">Motivo</label>
        <input
          id="ajuste-motivo"
          value={motivo}
          onChange={(e) => setMotivo(e.target.value)}
          className="min-h-[48px] rounded-xl border-2 border-panel px-3 text-lg focus:border-marca focus:outline-none"
        />
      </div>
      {error && <p role="alert" className="text-lg font-bold text-peligro">{error}</p>}
      <Boton type="submit" tamano="grande" disabled={!valido || enviando}>
        {enviando ? 'Guardando…' : 'Guardar ajuste'}
      </Boton>
    </form>
  )
}
