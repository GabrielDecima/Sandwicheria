import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router'
import { Boton } from '../ui/Boton'
import { Tarjeta } from '../ui/Tarjeta'
import { mensajeError } from '../lib/errores'
import { useSesion } from './AuthProvider'

const campo =
  'w-full min-h-[56px] rounded-xl border-2 border-panel bg-white px-4 text-xl focus:border-marca focus:outline-none'

export function LoginPage() {
  const { perfil, iniciarSesion } = useSesion()
  const [usuario, setUsuario] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [enviando, setEnviando] = useState(false)

  if (perfil) return <Navigate to="/caja" replace />

  async function enviar(e: FormEvent) {
    e.preventDefault()
    setError('')
    setEnviando(true)
    try {
      await iniciarSesion(usuario, password)
    } catch (err) {
      setError(mensajeError(err))
    } finally {
      setEnviando(false)
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-panel p-4">
      <Tarjeta className="flex w-full max-w-md flex-col items-center gap-6 p-8">
        <img src="/logo-gregorio.png" alt="Gregorio — Club de Migas" className="h-32 w-auto" />
        <form onSubmit={enviar} className="flex w-full flex-col gap-4">
          <label className="flex flex-col gap-1 font-bold">
            Usuario
            <input
              className={campo}
              value={usuario}
              onChange={(e) => setUsuario(e.target.value)}
              autoCapitalize="none"
              autoComplete="username"
              required
            />
          </label>
          <label className="flex flex-col gap-1 font-bold">
            Contraseña
            <input
              className={campo}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
          </label>
          {error && (
            <p role="alert" className="rounded-xl bg-peligro/10 p-3 text-lg font-bold text-peligro">
              {error}
            </p>
          )}
          <Boton type="submit" variante="exito" tamano="grande" disabled={enviando}>
            {enviando ? 'Ingresando…' : 'Ingresar'}
          </Boton>
        </form>
      </Tarjeta>
    </main>
  )
}
