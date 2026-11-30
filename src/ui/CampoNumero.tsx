import { useId, useState } from 'react'

type Props = {
  valor: number | null
  alCambiar: (valor: number | null) => void
  etiqueta: string
  sufijo?: string
}

export function CampoNumero({ valor, alCambiar, etiqueta, sufijo }: Props) {
  const id = useId()
  const [texto, setTexto] = useState(valor === null ? '' : String(valor).replace('.', ','))

  // Si el padre cambia `valor` por su cuenta, el texto se actualiza; lo que el usuario tipea no se pisa.
  const [valorPrevio, setValorPrevio] = useState(valor)
  if (valor !== valorPrevio) {
    setValorPrevio(valor)
    const n = parseFloat(texto.replace(',', '.'))
    if ((Number.isNaN(n) ? null : n) !== valor) setTexto(valor === null ? '' : String(valor).replace('.', ','))
  }

  function cambiar(nuevo: string) {
    if (!/^\d*[.,]?\d*$/.test(nuevo)) return
    setTexto(nuevo)
    const n = parseFloat(nuevo.replace(',', '.'))
    alCambiar(Number.isNaN(n) ? null : n)
  }

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-base font-medium text-tinta">{etiqueta}</label>
      <div className="flex items-center gap-2">
        <input
          id={id}
          type="text"
          inputMode="decimal"
          value={texto}
          onChange={(e) => cambiar(e.target.value)}
          className="min-h-[48px] w-full rounded-lg border border-borde bg-white px-3 text-xl font-medium text-tinta shadow-sm focus:border-marca focus:ring-3 focus:ring-marca/20 focus:outline-none"
        />
        {sufijo && <span className="font-medium text-suave">{sufijo}</span>}
      </div>
    </div>
  )
}
