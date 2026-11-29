import type { ReactNode } from 'react'
import { Navigate } from 'react-router'
import { useSesion } from './AuthProvider'

type Props = { rol?: 'encargado'; children: ReactNode }

export function RequiereRol({ rol, children }: Props) {
  const { perfil, cargando } = useSesion()
  if (cargando) return <p className="p-8 text-center text-xl">Cargando…</p>
  if (!perfil) return <Navigate to="/login" replace />
  if (rol === 'encargado' && perfil.rol !== 'encargado') return <Navigate to="/caja" replace />
  return <>{children}</>
}
