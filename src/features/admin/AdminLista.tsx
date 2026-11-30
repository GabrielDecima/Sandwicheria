import { useId, useState, type ReactNode } from 'react'
import { guardarFila, useListaAdmin, useRefrescarAdmin, type Fila, type TablaAdmin } from '../../api/admin'
import { Boton } from '../../ui/Boton'
import { CampoNumero } from '../../ui/CampoNumero'
import { Dialogo } from '../../ui/Dialogo'
import { useEnvio } from '../stock/useEnvio'

export type Campo =
  | { clave: string; etiqueta: string; tipo: 'texto' | 'fecha' }
  | { clave: string; etiqueta: string; tipo: 'numero'; sufijo?: string }
  | { clave: string; etiqueta: string; tipo: 'check' }
  | { clave: string; etiqueta: string; tipo: 'opciones'; opciones: { valor: string; texto: string }[] }

type Props = {
  titulo: string
  tabla: TablaAdmin
  campos: Campo[]
  nuevo: Fila
  resumen: (f: Fila) => ReactNode
  /** Ajusta la fila antes de guardar (p. ej. código en mayúsculas). */
  normalizar?: (f: Fila) => Fila
  /** Devuelve un mensaje si la fila no es válida. */
  validar?: (f: Fila) => string | null
  /** Permite inyectar el guardado en tests. */
  guardar?: (tabla: TablaAdmin, f: Fila) => Promise<void>
}

export function AdminLista({ titulo, tabla, campos, nuevo, resumen, normalizar = (f) => f, validar, guardar = guardarFila }: Props) {
  const lista = useListaAdmin(tabla)
  const refrescar = useRefrescarAdmin()
  const [edicion, setEdicion] = useState<Fila | null>(null)
  const { enviando, error, enviar } = useEnvio()
  const errorValidacion = edicion ? (validar?.(normalizar(edicion)) ?? null) : null

  function alternarActivo(f: Fila) {
    void enviar(() => guardar(tabla, { id: f.id, activo: !f.activo }), () => refrescar(tabla))
  }

  function confirmar() {
    if (!edicion || errorValidacion) return
    void enviar(() => guardar(tabla, normalizar(edicion)), () => {
      refrescar(tabla)
      setEdicion(null)
    })
  }

  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold tracking-tight text-tinta">{titulo}</h1>
        <Boton variante="exito" tamano="grande" onClick={() => setEdicion({ ...nuevo })}>+ Nuevo</Boton>
      </div>
      {lista.isLoading && <p className="text-lg text-suave">Cargando…</p>}
      {lista.isError && <p role="alert" className="rounded-lg border border-peligro/30 bg-peligro-suave p-3 text-xl font-medium text-peligro">No pudimos cargar la lista. Probá de nuevo.</p>}
      {error && !edicion && <p role="alert" className="rounded-lg border border-peligro/30 bg-peligro-suave p-3 text-xl font-medium text-peligro">{error}</p>}
      <ul className="flex flex-col divide-y divide-borde overflow-hidden rounded-xl border border-borde bg-white shadow-sm empty:hidden">
        {(lista.data ?? []).map((f) => (
          <li key={String(f.id)} className={`flex items-center gap-3 px-4 py-3  ${f.activo ? '' : 'opacity-60'}`}>
            <div className="flex-1 text-lg">{resumen(f)}</div>
            <Boton variante="secundario" onClick={() => alternarActivo(f)} aria-pressed={Boolean(f.activo)} className="min-w-[8.5rem]">
              <span aria-hidden="true" className={`size-2.5 rounded-full ${f.activo ? 'bg-exito' : 'bg-borde'}`} />
              {f.activo ? 'Activo' : 'Inactivo'}
            </Boton>
            <Boton variante="secundario" onClick={() => setEdicion({ ...f })}>Editar</Boton>
          </li>
        ))}
      </ul>
      <Dialogo abierto={edicion !== null} alCerrar={() => setEdicion(null)} titulo={edicion?.id ? 'Editar' : 'Nuevo'} bloqueado={enviando}>
        {edicion && (
          <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); confirmar() }}>
            {campos.map((c) => (
              <CampoFila key={c.clave} campo={c} valor={edicion[c.clave]} alCambiar={(v) => setEdicion({ ...edicion, [c.clave]: v })} />
            ))}
            {(errorValidacion ?? error) && <p role="alert" className="rounded-lg border border-peligro/30 bg-peligro-suave p-3 text-lg font-medium text-peligro">{errorValidacion ?? error}</p>}
            <Boton type="submit" variante="exito" tamano="grande" disabled={enviando || errorValidacion !== null}>
              {enviando ? 'Guardando…' : 'Guardar'}
            </Boton>
          </form>
        )}
      </Dialogo>
    </section>
  )
}

function CampoFila({ campo, valor, alCambiar }: { campo: Campo; valor: unknown; alCambiar: (v: unknown) => void }) {
  const id = useId()
  const etiqueta = <label htmlFor={id} className="font-medium text-tinta">{campo.etiqueta}</label>
  const clases = 'min-h-[48px] w-full rounded-lg border border-borde bg-white px-3 text-lg shadow-sm focus:border-marca focus:ring-3 focus:ring-marca/20 focus:outline-none'
  switch (campo.tipo) {
    case 'numero':
      return <CampoNumero etiqueta={campo.etiqueta} sufijo={campo.sufijo} valor={valor == null || valor === '' ? null : Number(valor)} alCambiar={alCambiar} />
    case 'check':
      return (
        <label className="flex min-h-[48px] items-center gap-3 text-lg font-medium text-tinta">
          <input type="checkbox" className="size-7 accent-marca" checked={Boolean(valor)} onChange={(e) => alCambiar(e.target.checked)} />
          {campo.etiqueta}
        </label>
      )
    case 'opciones':
      return (
        <div className="flex flex-col gap-1">
          {etiqueta}
          <select id={id} className={clases} value={String(valor ?? '')} onChange={(e) => alCambiar(e.target.value || null)}>
            {campo.opciones.map((o) => <option key={o.valor} value={o.valor}>{o.texto}</option>)}
          </select>
        </div>
      )
    default:
      return (
        <div className="flex flex-col gap-1">
          {etiqueta}
          <input id={id} type={campo.tipo === 'fecha' ? 'date' : 'text'} className={clases} value={String(valor ?? '')} onChange={(e) => alCambiar(e.target.value || null)} />
        </div>
      )
  }
}
