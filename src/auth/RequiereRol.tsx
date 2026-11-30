import type { ReactNode } from 'react'
import { Navigate } from 'react-router'
import { Boton } from '../ui/Boton'
import { useSesion } from './AuthProvider'

type Props = { rol?: 'encargado'; children: ReactNode }

export function RequiereRol({ rol, children }: Props) {
  const { perfil, cargando, errorSesion, reintentar } = useSesion()
  if (cargando) return <p className="p-8 text-center text-xl">Cargando…</p>
  if (!perfil && errorSesion) {
    return (
      <div role="alert" className="flex flex-col items-center gap-4 p-8 text-center">
        <p className="text-xl font-semibold text-peligro">{errorSesion}</p>
        <Boton variante="primario" tamano="grande" onClick={reintentar}>
          Reintentar
        </Boton>
      </div>
    )
  }
  if (!perfil) return <Navigate to="/login" replace />
  if (rol === 'encargado' && perfil.rol !== 'encargado') return <Navigate to="/caja" replace />
  return <>{children}</>
}
