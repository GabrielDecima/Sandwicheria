import { useRef, useState } from 'react'
import { mensajeError } from '../../lib/errores'

/** Envío con guarda contra doble toque: un ref bloquea al instante y el estado deshabilita el botón. */
export function useEnvio(alCambiar?: (enviando: boolean) => void) {
  const enCurso = useRef(false)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function enviar(accion: () => Promise<unknown>, alExito: () => void) {
    if (enCurso.current) return
    enCurso.current = true
    setEnviando(true)
    alCambiar?.(true)
    setError(null)
    try {
      await accion()
    } catch (e) {
      setError(mensajeError(e))
      return
    } finally {
      enCurso.current = false
      setEnviando(false)
      alCambiar?.(false)
    }
    alExito()
  }

  return { enviando, error, enviar }
}
