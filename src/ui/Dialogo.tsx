import { useEffect, useRef, type ReactNode } from 'react'
import { Boton } from './Boton'

type Props = { abierto: boolean; alCerrar: () => void; titulo: string; children: ReactNode }

export function Dialogo({ abierto, alCerrar, titulo, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (abierto && !d.open) d.showModal()
    if (!abierto && d.open) d.close()
  }, [abierto])

  return (
    <dialog
      ref={ref}
      onClose={alCerrar}
      className="m-auto w-[min(32rem,92vw)] rounded-2xl p-6 shadow-xl backdrop:bg-black/50"
    >
      <h2 className="mb-4 text-2xl font-extrabold text-marca-oscuro">{titulo}</h2>
      <div>{children}</div>
      <div className="mt-6 flex justify-end">
        <Boton variante="secundario" onClick={alCerrar}>Cerrar</Boton>
      </div>
    </dialog>
  )
}
