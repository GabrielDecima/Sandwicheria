import type { HTMLAttributes } from 'react'

export function Tarjeta({ className = '', ...resto }: HTMLAttributes<HTMLDivElement>) {
  return <div className={`rounded-2xl bg-white p-4 shadow-md border border-panel ${className}`} {...resto} />
}
