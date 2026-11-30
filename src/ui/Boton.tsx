import type { ButtonHTMLAttributes } from 'react'

type Variante = 'primario' | 'exito' | 'peligro' | 'peligroSuave' | 'secundario' | 'miga'
type Tamano = 'normal' | 'grande'

const variantes: Record<Variante, string> = {
  primario: 'bg-marca text-white shadow-sm hover:bg-marca-oscuro',
  exito: 'bg-exito text-white shadow-sm hover:brightness-110',
  peligro: 'bg-peligro text-white shadow-sm hover:brightness-110',
  peligroSuave: 'border border-peligro/40 bg-white text-peligro hover:bg-peligro-suave',
  secundario: 'border border-borde bg-white text-tinta hover:border-marca/40 hover:bg-marca-suave',
  miga: 'bg-miga text-tinta shadow-sm hover:brightness-105',
}

const tamanos: Record<Tamano, string> = {
  normal: 'min-h-[48px] min-w-[48px] px-4 text-lg rounded-lg',
  grande: 'min-h-[72px] min-w-[72px] px-6 text-xl rounded-xl',
}

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variante?: Variante
  tamano?: Tamano
}

export function Boton({ variante = 'primario', tamano = 'normal', className = '', type = 'button', ...resto }: Props) {
  return (
    <button
      type={type}
      className={`${tamanos[tamano]} ${variantes[variante]} inline-flex items-center justify-center gap-2 font-semibold transition-colors active:brightness-95 disabled:opacity-45 disabled:pointer-events-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-marca ${className}`}
      {...resto}
    />
  )
}
