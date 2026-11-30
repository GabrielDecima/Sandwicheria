import { useQueryClient, type QueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { borrarPedidoGuardado } from '../features/venta/pedidoGuardado'
import { mensajeError } from '../lib/errores'
import { supabase } from '../lib/supabase'
import { usuarioAEmail } from './usuario'

export type Perfil = { id: string; usuario: string; nombre: string; rol: 'cajero' | 'encargado' }

type Sesion = {
  perfil: Perfil | null
  cargando: boolean
  iniciarSesion(usuario: string, password: string): Promise<void>
  cerrarSesion(): Promise<void>
  /** Error al cargar el perfil (red, JWT). La sesión se mantiene; se puede reintentar. */
  errorSesion: string | null
  reintentar(): void
}

const Contexto = createContext<Sesion | null>(null)

/** Cierra la sesión, borra el pedido guardado y la caché de consultas: en una tablet compartida nada pasa al próximo usuario. */
async function salir(qc: QueryClient) {
  borrarPedidoGuardado()
  qc.clear()
  await supabase.auth.signOut()
}

/** Devuelve el perfil activo; si no existe o está inactivo, cierra la sesión y devuelve null. */
async function cargarPerfil(id: string, qc: QueryClient): Promise<Perfil | null> {
  const { data, error } = await supabase
    .from('perfiles')
    .select('id, usuario, nombre, rol, activo')
    .eq('id', id)
    .maybeSingle()
  if (error) throw error
  if (!data || !data.activo) {
    await salir(qc)
    return null
  }
  return { id: data.id, usuario: data.usuario, nombre: data.nombre, rol: data.rol }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient()
  const [perfil, setPerfil] = useState<Perfil | null>(null)
  const [cargando, setCargando] = useState(true)
  const [errorSesion, setErrorSesion] = useState<string | null>(null)
  const [intento, setIntento] = useState(0)
  const [userId, setUserId] = useState<string | null | undefined>(undefined)

  useEffect(() => {
    // No se llama a supabase dentro del callback (puede bloquear): solo se guarda el id.
    const { data } = supabase.auth.onAuthStateChange((_evento, session) => {
      setUserId(session?.user.id ?? null)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (userId === undefined) return
    if (userId === null) {
      setPerfil(null)
      setCargando(false)
      return
    }
    let vigente = true
    cargarPerfil(userId, qc)
      .then((p) => vigente && setPerfil(p))
      .catch((e) => {
        if (!vigente) return
        // Error de red/JWT: no es un perfil inexistente, así que no se cierra la sesión.
        setPerfil(null)
        setErrorSesion(mensajeError(e))
      })
      .finally(() => vigente && setCargando(false))
    return () => {
      vigente = false
    }
  }, [userId, intento, qc])

  const iniciarSesion = useCallback(async (usuario: string, password: string) => {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: usuarioAEmail(usuario),
      password,
    })
    if (error) throw error
    const p = await cargarPerfil(data.user.id, qc)
    if (!p) throw new Error('NO_AUTORIZADO')
    setPerfil(p)
  }, [qc])

  const cerrarSesion = useCallback(async () => {
    await salir(qc)
    setPerfil(null)
    setErrorSesion(null)
  }, [qc])

  const reintentar = useCallback(() => {
    setErrorSesion(null)
    setCargando(true)
    setIntento((n) => n + 1)
  }, [])

  const valor = useMemo(
    () => ({ perfil, cargando, iniciarSesion, cerrarSesion, errorSesion, reintentar }),
    [perfil, cargando, iniciarSesion, cerrarSesion, errorSesion, reintentar],
  )
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>
}

export function useSesion(): Sesion {
  const ctx = useContext(Contexto)
  if (!ctx) throw new Error('useSesion debe usarse dentro de AuthProvider')
  return ctx
}
