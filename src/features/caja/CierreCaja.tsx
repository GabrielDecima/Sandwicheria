import { useState } from 'react'
import { CircleAlert, CircleCheck } from 'lucide-react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link } from 'react-router'
import {
  cerrarCaja,
  CAJA_ACTUAL_KEY,
  obtenerPreparados,
  obtenerResumenCaja,
  useCajaActual,
  type ResumenCaja,
  type Sobrante,
} from '../../api/caja'
import { formatearPesos } from '../../lib/dinero'
import { mensajeError } from '../../lib/errores'
import { Boton } from '../../ui/Boton'
import { CampoNumero } from '../../ui/CampoNumero'
import { Dialogo } from '../../ui/Dialogo'
import { Monto } from '../../ui/Monto'
import { Tarjeta } from '../../ui/Tarjeta'

type Accion = Sobrante['accion']
type Edicion = { cantidad: number | null; accion: Accion }

function Diferencia({ diferencia }: { diferencia: number }) {
  const [estilo, Icono, texto] =
    diferencia === 0
      ? ['border-exito/30 bg-exito-suave text-exito', CircleCheck, 'Cuadra']
      : diferencia > 0
        ? ['border-miga/60 bg-miga-suave text-amber-800', CircleAlert, `Sobran ${formatearPesos(diferencia)}`]
        : ['border-peligro/30 bg-peligro-suave text-peligro', CircleAlert, `Faltan ${formatearPesos(-diferencia)}`]
  return (
    <span className={`inline-flex items-center gap-3 rounded-lg border px-4 py-2 text-3xl font-semibold tracking-tight tabular-nums ${estilo}`}>
      <Icono aria-hidden="true" className="size-8 shrink-0" />
      <span>{texto}</span>
    </span>
  )
}

function ResumenFinal({ resumen }: { resumen: ResumenCaja }) {
  return (
    <Tarjeta className="mx-auto flex max-w-xl flex-col gap-4">
      <h1 className="text-3xl font-semibold tracking-tight text-tinta">Caja cerrada</h1>
      <Diferencia diferencia={resumen.diferencia ?? 0} />
      <dl className="flex flex-col divide-y divide-borde rounded-lg border border-borde text-xl">
        <div className="flex justify-between px-4 py-3"><dt className="text-suave">Ventas ({resumen.cantidadVentas})</dt><dd className="font-semibold tabular-nums">{formatearPesos(resumen.totalVentas)}</dd></div>
        <div className="flex justify-between px-4 py-3"><dt className="text-suave">Efectivo esperado</dt><dd className="font-semibold tabular-nums">{formatearPesos(resumen.efectivoEsperado)}</dd></div>
        <div className="flex justify-between px-4 py-3"><dt className="text-suave">Efectivo contado</dt><dd className="font-semibold tabular-nums">{formatearPesos(resumen.efectivoContado ?? 0)}</dd></div>
      </dl>
      <Link to="/caja" className="flex min-h-[64px] items-center justify-center rounded-xl bg-marca px-5 text-xl font-semibold text-white shadow-sm transition-colors hover:bg-marca-oscuro">
        Volver a Caja
      </Link>
    </Tarjeta>
  )
}

export function CierreCaja() {
  const qc = useQueryClient()
  const caja = useCajaActual()
  const cajaId = caja.data?.id
  const resumenQ = useQuery({
    queryKey: ['resumen_caja', cajaId],
    queryFn: () => obtenerResumenCaja(cajaId!),
    enabled: !!cajaId,
  })
  const preparadosQ = useQuery({ queryKey: ['stock_preparados'], queryFn: obtenerPreparados, enabled: !!cajaId })

  const [contado, setContado] = useState<number | null>(null)
  const [ediciones, setEdiciones] = useState<Record<string, Partial<Edicion>>>({})
  const [confirmando, setConfirmando] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [final, setFinal] = useState<ResumenCaja | null>(null)

  if (final) return <ResumenFinal resumen={final} />
  if (caja.isLoading) return <p className="text-lg text-suave">Cargando…</p>
  if (caja.isError)
    return <p role="alert" className="rounded-lg border border-peligro/30 bg-peligro-suave p-3 text-xl font-medium text-peligro">{mensajeError(caja.error)}</p>
  if (!caja.data)
    return (
      <Tarjeta className="mx-auto flex max-w-xl flex-col gap-4">
        <h1 className="text-3xl font-semibold tracking-tight text-tinta">No hay caja abierta</h1>
        <Link to="/caja" className="text-xl font-semibold text-marca underline">Ir a abrir la caja</Link>
      </Tarjeta>
    )
  if (resumenQ.isError || preparadosQ.isError)
    return <p role="alert" className="rounded-lg border border-peligro/30 bg-peligro-suave p-3 text-xl font-medium text-peligro">{mensajeError(resumenQ.error ?? preparadosQ.error)}</p>
  if (!resumenQ.data || !preparadosQ.data) return <p className="text-lg text-suave">Cargando…</p>

  const resumen = resumenQ.data
  const sobrantes = preparadosQ.data.filter((p) => p.disponibles > 0)
  const editado = (id: string, disponibles: number): Edicion => ({
    cantidad: disponibles,
    accion: 'descartar',
    ...ediciones[id],
  })
  const cantidadInvalida = sobrantes.some((p) => {
    const c = editado(p.productoId, p.disponibles).cantidad
    return c === null || !Number.isInteger(c)
  })
  const diferencia = contado === null ? null : contado - resumen.efectivoEsperado

  function editar(id: string, cambio: Partial<Edicion>) {
    setEdiciones((e) => ({ ...e, [id]: { ...e[id], ...cambio } }))
  }

  async function cerrar() {
    if (contado === null || cantidadInvalida) return
    setEnviando(true)
    setError(null)
    const payload: Sobrante[] = sobrantes.map((p) => {
      const ed = editado(p.productoId, p.disponibles)
      return { producto_id: p.productoId, cantidad_real: ed.cantidad ?? 0, accion: ed.accion }
    })
    try {
      const r = await cerrarCaja(caja.data!.id, contado, payload)
      setConfirmando(false)
      setFinal(r)
      void qc.invalidateQueries({ queryKey: CAJA_ACTUAL_KEY })
      void qc.invalidateQueries({ queryKey: ['stock_preparados'] })
    } catch (e) {
      setConfirmando(false)
      setError(mensajeError(e))
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-6">
      <h1 className="text-3xl font-semibold tracking-tight text-tinta">Cerrar caja</h1>

      <Tarjeta className="flex flex-col gap-3">
        <h2 className="text-xl font-semibold text-tinta">Ventas del turno</h2>
        <ul className="flex flex-col divide-y divide-borde text-xl">
          {resumen.porMedio.map((m) => (
            <li key={m.medioPagoId} className="flex justify-between py-2">
              <span>{m.nombre} <span className="text-suave">({m.cantidad})</span></span>
              <span className="font-semibold tabular-nums">{formatearPesos(m.total)}</span>
            </li>
          ))}
          {resumen.porMedio.length === 0 && <li className="py-2 text-suave">Todavía no hubo ventas.</li>}
        </ul>
        <div className="flex justify-between border-t border-borde pt-3 text-xl">
          <span className="font-semibold">Total vendido</span>
          <span className="text-2xl font-semibold tabular-nums">{formatearPesos(resumen.totalVentas)}</span>
        </div>
      </Tarjeta>

      <Tarjeta className="flex flex-col gap-3">
        <p className="text-sm font-semibold tracking-wider text-suave uppercase">Efectivo esperado en caja</p>
        <Monto valor={resumen.efectivoEsperado} tamano="xl" className="text-tinta" />
        <p className="text-lg text-suave">Inicial {formatearPesos(resumen.efectivoInicial)} + ventas en efectivo {formatearPesos(resumen.ventasEfectivo)}</p>
        <CampoNumero etiqueta="Efectivo contado" sufijo="pesos" valor={contado} alCambiar={setContado} />
        <div aria-live="polite" className="min-h-[48px]">
          {diferencia !== null && <Diferencia diferencia={diferencia} />}
        </div>
      </Tarjeta>

      {sobrantes.length > 0 && (
        <Tarjeta className="flex flex-col gap-4">
          <h2 className="text-xl font-semibold text-tinta">Preparados que sobraron</h2>
          <p className="text-base text-suave">Contá cuántos quedan y decidí si los tirás o los guardás para mañana.</p>
          {sobrantes.map((p) => {
            const ed = editado(p.productoId, p.disponibles)
            return (
              <div key={p.productoId} className="flex flex-col gap-2 border-t border-borde pt-3">
                <CampoNumero
                  etiqueta={p.nombre}
                  sufijo="u."
                  valor={ed.cantidad}
                  alCambiar={(c) => editar(p.productoId, { cantidad: c })}
                />
                <div role="group" aria-label={`Qué hacer con ${p.nombre}`} className="flex gap-2">
                  {(['descartar', 'conservar'] as const).map((a) => (
                    <Boton
                      key={a}
                      tamano="grande"
                      variante={ed.accion === a ? (a === 'descartar' ? 'peligro' : 'exito') : 'secundario'}
                      aria-pressed={ed.accion === a}
                      className="flex-1"
                      onClick={() => editar(p.productoId, { accion: a })}
                    >
                      {a === 'descartar' ? 'Descartar' : 'Conservar'}
                    </Boton>
                  ))}
                </div>
              </div>
            )
          })}
        </Tarjeta>
      )}

      {cantidadInvalida && (
        <p role="alert" className="rounded-lg border border-peligro/30 bg-peligro-suave p-3 text-lg font-medium text-peligro">
          Revisá las cantidades de los preparados: tienen que ser números enteros.
        </p>
      )}
      {error && <p role="alert" className="rounded-lg border border-peligro/30 bg-peligro-suave p-3 text-lg font-medium text-peligro">{error}</p>}

      <Boton tamano="grande" variante="peligro" disabled={contado === null || cantidadInvalida} onClick={() => setConfirmando(true)}>
        Cerrar caja
      </Boton>

      <Dialogo abierto={confirmando} alCerrar={() => setConfirmando(false)} titulo="¿Cerramos la caja?">
        <p className="mb-1 text-lg text-suave">Contaste:</p>
        <Monto valor={contado ?? 0} tamano="lg" />
        {diferencia !== null && <div className="mt-3"><Diferencia diferencia={diferencia} /></div>}
        <p className="mt-4 text-lg text-suave">Después de cerrar no se pueden cargar más ventas en este turno.</p>
        <div className="mt-6">
          <Boton tamano="grande" variante="peligro" className="w-full" disabled={enviando} onClick={() => void cerrar()}>
            {enviando ? 'Cerrando…' : 'Sí, cerrar caja'}
          </Boton>
        </div>
      </Dialogo>
    </div>
  )
}
