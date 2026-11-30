import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router'
import { Boton } from '../ui/Boton'
import { mensajeError } from '../lib/errores'
import { useSesion } from './AuthProvider'

const campo =
  'w-full min-h-[56px] rounded-lg border border-borde bg-white px-4 text-xl text-tinta shadow-sm focus:border-marca focus:ring-3 focus:ring-marca/20 focus:outline-none'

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
    <main className="grid min-h-screen bg-panel lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <section className="relative hidden flex-col justify-between overflow-hidden bg-marca p-12 text-white lg:flex">
        <div aria-hidden="true" className="absolute -right-32 -bottom-32 size-[28rem] rounded-full bg-white/5" />
        <img src="/logo-gregorio.png" alt="" className="size-24 rounded-full ring-2 ring-white/30" />
        <div className="relative flex flex-col gap-3">
          <p className="text-sm font-semibold tracking-[0.2em] text-amber-700 uppercase">Club de Migas</p>
          <h1 className="text-5xl font-semibold leading-tight tracking-tight">Gregorio<br />Caja y stock</h1>
          <p className="max-w-sm text-xl text-white/75">Ventas, cajas y mercadería del local en un solo lugar.</p>
        </div>
      </section>
      <section className="flex items-center justify-center p-4 sm:p-8">
        <div className="flex w-full max-w-md flex-col gap-8 rounded-xl border border-borde bg-white p-8 shadow-sm">
          <div className="flex items-center gap-4 lg:block">
            <img src="/logo-gregorio.png" alt="Gregorio — Club de Migas" className="size-16 rounded-full lg:hidden" />
            <div>
              <h2 className="text-3xl font-semibold tracking-tight">Ingresar</h2>
              <p className="mt-1 text-lg text-suave">Usá tu usuario del local.</p>
            </div>
          </div>
          <form onSubmit={enviar} className="flex w-full flex-col gap-5">
            <label className="flex flex-col gap-1.5 font-medium">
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
            <label className="flex flex-col gap-1.5 font-medium">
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
              <p role="alert" className="rounded-lg border border-peligro/30 bg-peligro-suave p-3 text-lg font-medium text-peligro">
                {error}
              </p>
            )}
            <Boton type="submit" variante="primario" tamano="grande" disabled={enviando}>
              {enviando ? 'Ingresando…' : 'Ingresar'}
            </Boton>
          </form>
        </div>
      </section>
    </main>
  )
}
