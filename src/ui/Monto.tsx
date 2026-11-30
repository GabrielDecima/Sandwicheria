import { formatearPesos } from '../lib/dinero'

const tamanos = { md: 'text-2xl', lg: 'text-4xl', xl: 'text-5xl' } as const

type Props = { valor: number; tamano?: keyof typeof tamanos; className?: string }

export function Monto({ valor, tamano = 'md', className = '' }: Props) {
  return <span className={`${tamanos[tamano]} font-semibold tracking-tight tabular-nums ${className}`}>{formatearPesos(valor)}</span>
}
