import { useEffect, useId, useRef, type ReactNode } from 'react'
import { Boton } from './Boton'

type Props = {
  abierto: boolean
  alCerrar: () => void
  titulo: string
  children: ReactNode
  /** Mientras es true no se puede cerrar (ni con el botón ni con Esc): p. ej. con una venta en curso. */
  bloqueado?: boolean
}

export function Dialogo({ abierto, alCerrar, titulo, children, bloqueado = false }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const tituloId = useId()

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (abierto && !d.open) d.showModal()
    if (!abierto && d.open) d.close()
  }, [abierto])

  return (
    <dialog
      ref={ref}
      aria-labelledby={tituloId}
      onCancel={(e) => {
        if (bloqueado) e.preventDefault()
      }}
      // Solo el cierre iniciado por el usuario (Esc) avisa; el cierre programático ya lo pidió el padre.
      onClose={() => {
        if (abierto) alCerrar()
      }}
      className="m-auto w-[min(32rem,92vw)] rounded-2xl p-6 shadow-xl backdrop:bg-black/50"
    >
      <h2 id={tituloId} className="mb-4 text-2xl font-extrabold text-marca-oscuro">{titulo}</h2>
      <div>{abierto && children}</div>
      <div className="mt-6 flex justify-end">
        <Boton variante="secundario" disabled={bloqueado} onClick={alCerrar}>
          Cerrar
        </Boton>
      </div>
    </dialog>
  )
}
