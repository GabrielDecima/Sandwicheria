import { useEffect, useId, useRef, type ReactNode } from 'react'
import { X } from 'lucide-react'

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
      className="m-auto w-[min(34rem,94vw)] rounded-xl border border-borde bg-white p-0 text-tinta shadow-2xl backdrop:bg-tinta/60"
    >
      <div className="flex items-center justify-between gap-4 border-b border-borde px-6 py-4">
        <h2 id={tituloId} className="text-xl font-semibold">{titulo}</h2>
        <button
          type="button"
          aria-label="Cerrar"
          disabled={bloqueado}
          onClick={alCerrar}
          className="-mr-2 inline-flex size-12 items-center justify-center rounded-lg text-suave transition-colors hover:bg-panel hover:text-tinta disabled:opacity-40 focus-visible:outline-3 focus-visible:outline-marca"
        >
          <X className="size-6" strokeWidth={2.25} />
        </button>
      </div>
      <div className="px-6 py-5">{abierto && children}</div>
    </dialog>
  )
}
