import { useState } from 'react'
import { registrarPreparacion, useRefrescarStock, type Preparado } from '../../api/stock'
import { Boton } from '../../ui/Boton'
import { CampoNumero } from '../../ui/CampoNumero'
import { useEnvio } from './useEnvio'

type Props = { producto: Preparado; alTerminar: () => void; alCambiarEnvio?: (enviando: boolean) => void }

export function FormPreparacion({ producto, alTerminar, alCambiarEnvio }: Props) {
  const refrescar = useRefrescarStock()
  const [cantidad, setCantidad] = useState<number | null>(null)
  const { enviando, error, enviar } = useEnvio(alCambiarEnvio)
  const valida = cantidad !== null && Number.isInteger(cantidad) && cantidad >= 1

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (!valida || cantidad === null) return
        // Al confirmarse el registro se cierra al instante; refrescar es de mejor esfuerzo y nunca invita a reenviar.
        void enviar(
          async () => {
            await registrarPreparacion(producto.productoId, cantidad)
          },
          () => {
            alTerminar()
            void refrescar().catch(() => undefined)
          },
        )
      }}
    >
      <p className="text-xl font-semibold">{producto.nombre}</p>
      <CampoNumero valor={cantidad} alCambiar={setCantidad} etiqueta="Cantidad" sufijo="u" />
      <p className="text-base text-suave">Descuenta de los insumos lo que lleva la receta.</p>
      {error && <p role="alert" className="rounded-lg border border-peligro/30 bg-peligro-suave p-3 text-lg font-medium text-peligro">{error}</p>}
      <Boton type="submit" tamano="grande" disabled={!valida || enviando}>
        {enviando ? 'Guardando…' : 'Registrar preparación'}
      </Boton>
    </form>
  )
}
