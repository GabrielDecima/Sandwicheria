import type { ButtonHTMLAttributes } from 'react'

type Variante = 'primario' | 'exito' | 'peligro' | 'secundario' | 'miga'
type Tamano = 'normal' | 'grande'

const variantes: Record<Variante, string> = {
  primario: 'bg-marca text-white hover:bg-marca-oscuro',
  exito: 'bg-exito text-white hover:brightness-95',
  peligro: 'bg-peligro text-white hover:brightness-95',
  secundario: 'bg-panel text-marca-oscuro hover:brightness-95',
  miga: 'bg-miga text-tinta hover:brightness-95',
}

const tamanos: Record<Tamano, string> = {
  normal: 'min-h-[48px] min-w-[48px] px-4 text-xl font-bold rounded-xl',
  grande: 'min-h-[72px] min-w-[72px] px-5 text-[22px] font-extrabold rounded-2xl',
}

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variante?: Variante
  tamano?: Tamano
}

export function Boton({ variante = 'primario', tamano = 'normal', className = '', type = 'button', ...resto }: Props) {
  return (
    <button
      type={type}
      className={`${tamanos[tamano]} ${variantes[variante]} inline-flex items-center justify-center gap-2 transition active:scale-95 disabled:opacity-50 disabled:pointer-events-none focus-visible:outline-4 focus-visible:outline-miga ${className}`}
      {...resto}
    />
  )
}
