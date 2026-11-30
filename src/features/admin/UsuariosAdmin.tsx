import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { useSesion } from '../../auth/AuthProvider'
import { gestionarUsuario, listarUsuarios, type Usuario } from '../../api/admin'
import { Boton } from '../../ui/Boton'
import { Dialogo } from '../../ui/Dialogo'
import { useEnvio } from '../stock/useEnvio'

const USUARIOS_KEY = ['admin', 'usuarios'] as const
type Modo = { tipo: 'crear' } | { tipo: 'password'; usuario: Usuario }

function Campo({ etiqueta, valor, alCambiar, tipo = 'text' }: { etiqueta: string; valor: string; alCambiar: (v: string) => void; tipo?: string }) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="font-medium text-tinta">{etiqueta}</label>
      <input id={id} type={tipo} value={valor} onChange={(e) => alCambiar(e.target.value)} autoComplete="off"
        className="min-h-[48px] w-full rounded-lg border border-borde bg-white px-3 shadow-sm text-xl focus:border-marca focus:ring-3 focus:ring-marca/20 focus:outline-none" />
    </div>
  )
}

export function UsuariosAdmin() {
  const qc = useQueryClient()
  const { perfil } = useSesion()
  const [aDesactivar, setADesactivar] = useState<Usuario | null>(null)
  const lista = useQuery({ queryKey: USUARIOS_KEY, queryFn: listarUsuarios })
  const [modo, setModo] = useState<Modo | null>(null)
  const [form, setForm] = useState({ usuario: '', nombre: '', rol: 'cajero' as 'cajero' | 'encargado', password: '' })
  const { enviando, error, enviar } = useEnvio()
  const refrescar = () => void qc.invalidateQueries({ queryKey: USUARIOS_KEY })

  function abrir(m: Modo) {
    setForm({ usuario: '', nombre: '', rol: 'cajero', password: '' })
    setModo(m)
  }

  function confirmar() {
    if (!modo) return
    const accion =
      modo.tipo === 'crear'
        ? gestionarUsuario({ accion: 'crear', ...form })
        : gestionarUsuario({ accion: 'cambiar_password', usuario_id: modo.usuario.id, password: form.password })
    void enviar(() => accion, () => { refrescar(); setModo(null) })
  }

  const incompleto = modo?.tipo === 'crear' ? !form.usuario.trim() || !form.nombre.trim() || !form.password : !form.password

  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold tracking-tight text-tinta">Usuarios</h1>
        <Boton variante="exito" tamano="grande" onClick={() => abrir({ tipo: 'crear' })}>+ Nuevo usuario</Boton>
      </div>
      {error && !modo && !aDesactivar && <p role="alert" className="rounded-lg border border-peligro/30 bg-peligro-suave p-3 text-xl font-medium text-peligro">{error}</p>}
      <ul className="flex flex-col divide-y divide-borde overflow-hidden rounded-xl border border-borde bg-white shadow-sm empty:hidden">
        {(lista.data ?? []).map((u) => (
          <li key={u.id} className={`flex flex-wrap items-center gap-3 px-4 py-3  ${u.activo ? '' : 'opacity-60'}`}>
            <div className="flex flex-1 flex-wrap items-center gap-3 text-lg">
              <span className="font-semibold">{u.usuario}</span>
              <span className="text-suave">{u.nombre}</span>
              <span className={`rounded-md px-2.5 py-0.5 text-base font-semibold ${u.rol === 'encargado' ? 'bg-marca-suave text-marca' : 'bg-panel text-suave'}`}>
                {u.rol === 'encargado' ? 'Encargado' : 'Cajero'}
              </span>
            </div>
            <Boton variante="secundario" onClick={() => abrir({ tipo: 'password', usuario: u })}>Cambiar contraseña</Boton>
            {u.id === perfil?.id ? (
              <span className="inline-flex min-h-[48px] min-w-[8.5rem] items-center justify-center rounded-lg bg-panel px-3 text-base font-medium text-suave">Sos vos</span>
            ) : (
              <Boton
                variante="secundario"
                className="min-w-[8.5rem]"
                aria-pressed={u.activo}
                disabled={enviando}
                onClick={() => (u.activo ? setADesactivar(u) : void enviar(() => gestionarUsuario({ accion: 'activar', usuario_id: u.id }), refrescar))}
              >
                <span aria-hidden="true" className={`size-2.5 rounded-full ${u.activo ? 'bg-exito' : 'bg-borde'}`} />
                {u.activo ? 'Activo' : 'Inactivo'}
              </Boton>
            )}
          </li>
        ))}
      </ul>
      <Dialogo abierto={aDesactivar !== null} alCerrar={() => setADesactivar(null)} titulo="Desactivar usuario" bloqueado={enviando}>
        {aDesactivar && (
          <div className="flex flex-col gap-4">
            <p className="text-lg">
              <strong>{aDesactivar.usuario}</strong> no va a poder ingresar hasta que lo vuelvas a activar. ¿Desactivarlo?
            </p>
            {error && <p role="alert" className="rounded-lg border border-peligro/30 bg-peligro-suave p-3 text-lg font-medium text-peligro">{error}</p>}
            <div className="flex flex-wrap gap-3">
              <Boton
                variante="peligro" tamano="grande" disabled={enviando}
                onClick={() => void enviar(() => gestionarUsuario({ accion: 'desactivar', usuario_id: aDesactivar.id }), () => { refrescar(); setADesactivar(null) })}
              >
                {enviando ? 'Desactivando…' : 'Sí, desactivar'}
              </Boton>
              <Boton variante="secundario" tamano="grande" disabled={enviando} onClick={() => setADesactivar(null)}>Cancelar</Boton>
            </div>
          </div>
        )}
      </Dialogo>
      <Dialogo
        abierto={modo !== null}
        alCerrar={() => setModo(null)}
        titulo={modo?.tipo === 'password' ? `Nueva contraseña para ${modo.usuario.usuario}` : 'Nuevo usuario'}
        bloqueado={enviando}
      >
        {modo && (
          <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); confirmar() }}>
            {modo.tipo === 'crear' && (
              <>
                <Campo etiqueta="Usuario (para ingresar)" valor={form.usuario} alCambiar={(v) => setForm({ ...form, usuario: v })} />
                <Campo etiqueta="Nombre" valor={form.nombre} alCambiar={(v) => setForm({ ...form, nombre: v })} />
                <fieldset className="flex gap-2">
                  <legend className="mb-1 font-semibold text-tinta">Rol</legend>
                  {(['cajero', 'encargado'] as const).map((r) => (
                    <Boton key={r} variante={form.rol === r ? 'primario' : 'secundario'} aria-pressed={form.rol === r} onClick={() => setForm({ ...form, rol: r })}>
                      {r === 'cajero' ? 'Cajero' : 'Encargado'}
                    </Boton>
                  ))}
                </fieldset>
              </>
            )}
            <Campo etiqueta="Contraseña (mínimo 6)" tipo="password" valor={form.password} alCambiar={(v) => setForm({ ...form, password: v })} />
            {error && <p role="alert" className="rounded-lg border border-peligro/30 bg-peligro-suave p-3 text-lg font-medium text-peligro">{error}</p>}
            <Boton type="submit" variante="exito" tamano="grande" disabled={enviando || incompleto}>{enviando ? 'Guardando…' : 'Guardar'}</Boton>
          </form>
        )}
      </Dialogo>
    </section>
  )
}
