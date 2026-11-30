import type { HTMLAttributes } from 'react'

export function Tarjeta({ className = '', ...resto }: HTMLAttributes<HTMLDivElement>) {
  return <div className={`rounded-xl border border-borde bg-white p-5 shadow-sm ${className}`} {...resto} />
}
