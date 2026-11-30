import { useQuery } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import {
  calcularRango, reporteBalance, reporteCajas, reporteCajeros, reporteDescuentos, reporteDesperdicio,
  reporteProductos, reporteUnidades, type Rango,
} from '../../api/reportes'
import { formatearPesos } from '../../lib/dinero'
import { PanelHoy } from './PanelHoy'

const RANGOS: [Rango, string][] = [['hoy', 'Hoy'], ['ayer', 'Ayer'], ['7dias', 'Últimos 7 días'], ['mes', 'Este mes'], ['personalizado', 'Personalizado']]

const fechaHora = (iso: string) =>
  new Intl.DateTimeFormat('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso))

function Seccion({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section aria-label={titulo} className="flex flex-col gap-4 rounded-xl border border-borde bg-white p-5 shadow-sm">
      <h2 className="text-lg font-semibold text-tinta">{titulo}</h2>
      {children}
    </section>
  )
}

/** Barra horizontal: largo proporcional al máximo, valor escrito al lado (no depende del color). */
function Barras({ filas }: { filas: { clave: string; etiqueta: string; valor: number; texto: string }[] }) {
  const max = Math.max(1, ...filas.map((f) => f.valor))
  if (filas.length === 0) return <p className="text-lg text-suave">Sin datos en este rango.</p>
  return (
    <ul className="flex flex-col gap-3">
      {filas.map((f) => (
        <li key={f.clave} className="flex flex-col gap-1 text-lg">
          <span className="flex items-baseline justify-between gap-3">
            <span className="font-medium leading-tight">{f.etiqueta}</span>
            <span className="whitespace-nowrap font-semibold tabular-nums">{f.texto}</span>
          </span>
          <span className="h-2.5 w-full overflow-hidden rounded-full bg-panel">
            <span className="block h-full rounded-full bg-marca" style={{ width: `${Math.max(2, (f.valor / max) * 100)}%` }} />
          </span>
        </li>
      ))}
    </ul>
  )
}

function useReporte<T>(nombre: string, fn: (d: string, h: string) => Promise<T>, desde: string, hasta: string) {
  return useQuery({ queryKey: ['reporte', nombre, desde, hasta], queryFn: () => fn(desde, hasta), enabled: Boolean(desde && hasta) })
}

function Estado({ q }: { q: { isLoading: boolean; isError: boolean } }) {
  if (q.isLoading) return <p className="text-lg text-suave">Cargando…</p>
  if (q.isError) return <p role="alert" className="rounded-lg border border-peligro/30 bg-peligro-suave p-3 text-lg font-medium text-peligro">No pudimos cargar este reporte.</p>
  return null
}

export function ReportesPage() {
  const [rango, setRango] = useState<Rango>('hoy')
  const [personal, setPersonal] = useState(calcularRango('hoy'))
  const { desde, hasta } = rango === 'personalizado' ? personal : calcularRango(rango)

  const balance = useReporte('balance', reporteBalance, desde, hasta)
  const productos = useReporte('productos', reporteProductos, desde, hasta)
  const unidades = useReporte('unidades', reporteUnidades, desde, hasta)
  const cajeros = useReporte('cajeros', reporteCajeros, desde, hasta)
  const cajas = useReporte('cajas', reporteCajas, desde, hasta)
  const descuentos = useReporte('descuentos', reporteDescuentos, desde, hasta)
  const desperdicio = useReporte('desperdicio', reporteDesperdicio, desde, hasta)

  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-3xl font-semibold tracking-tight text-tinta">Reportes</h1>
      <PanelHoy />

      <div role="group" aria-label="Rango de fechas" className="sin-barra flex w-fit max-w-full gap-1 overflow-x-auto rounded-lg border border-borde bg-white p-1">
        {RANGOS.map(([r, t]) => (
          <button key={r} type="button" aria-pressed={rango === r} onClick={() => setRango(r)}
            className={`min-h-[48px] shrink-0 rounded-md px-4 text-lg font-semibold transition-colors focus-visible:outline-3 focus-visible:outline-marca ${rango === r ? 'bg-marca text-white shadow-sm' : 'text-suave hover:bg-panel hover:text-tinta'}`}>{t}</button>
        ))}
      </div>
      {rango === 'personalizado' && (
        <div className="flex flex-wrap gap-3">
          {(['desde', 'hasta'] as const).map((k) => (
            <label key={k} className="flex flex-col gap-1.5 font-medium text-tinta">
              {k === 'desde' ? 'Desde' : 'Hasta'}
              <input type="date" value={personal[k]} onChange={(e) => e.target.value && setPersonal({ ...personal, [k]: e.target.value })}
                className="min-h-[48px] rounded-lg border border-borde bg-white px-3 text-lg shadow-sm focus:border-marca focus:ring-3 focus:ring-marca/20 focus:outline-none" />
            </label>
          ))}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Seccion titulo="Balance">
          <Estado q={balance} />
          {balance.data && (
            <>
              <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-borde bg-borde">
                <p className="flex flex-col gap-1 bg-white p-4"><span className="text-sm font-semibold tracking-wider text-suave uppercase">Total</span><span className="text-3xl font-semibold tracking-tight tabular-nums text-marca">{formatearPesos(balance.data.totalVentas)}</span></p>
                <p className="flex flex-col gap-1 bg-white p-4"><span className="text-sm font-semibold tracking-wider text-suave uppercase">Ventas</span><span className="text-3xl font-semibold tracking-tight tabular-nums">{balance.data.cantidadVentas}</span></p>
                <p className="flex flex-col gap-1 bg-white p-4"><span className="text-sm font-semibold tracking-wider text-suave uppercase">Ticket promedio</span><span className="text-2xl font-semibold tabular-nums">{formatearPesos(Math.round(balance.data.ticketPromedio))}</span></p>
                <p className="flex flex-col gap-1 bg-white p-4"><span className="text-sm font-semibold tracking-wider text-suave uppercase">Descuentos</span><span className="text-2xl font-semibold tabular-nums">{formatearPesos(balance.data.totalDescuentos)}</span></p>
              </div>
              <h3 className="text-base font-semibold text-suave">Por medio de pago</h3>
              <Barras filas={balance.data.porMedio.map((m) => ({ clave: m.nombre, etiqueta: m.nombre, valor: m.total, texto: `${formatearPesos(m.total)} (${m.cantidad})` }))} />
              {balance.data.anuladas.cantidad > 0 && (
                <p className="text-base text-suave">Anuladas: {balance.data.anuladas.cantidad} por {formatearPesos(balance.data.anuladas.total)}</p>
              )}
            </>
          )}
        </Seccion>

        <Seccion titulo="Más vendidos">
          <Estado q={productos} />
          {productos.data && (
            <Barras filas={productos.data.slice(0, 10).map((p) => ({ clave: p.id, etiqueta: p.nombre, valor: p.cantidad, texto: `${p.cantidad} · ${formatearPesos(p.facturacion)}` }))} />
          )}
        </Seccion>

        <Seccion titulo="Unidades (incluye las de combos)">
          <Estado q={unidades} />
          {unidades.data && <Barras filas={unidades.data.map((p) => ({ clave: p.id, etiqueta: p.nombre, valor: p.unidades, texto: `${p.unidades} u` }))} />}
        </Seccion>

        <Seccion titulo="Por cajero">
          <Estado q={cajeros} />
          {cajeros.data && <Barras filas={cajeros.data.map((c) => ({ clave: c.id, etiqueta: c.nombre, valor: c.total, texto: `${formatearPesos(c.total)} (${c.cantidad})` }))} />}
        </Seccion>

        <Seccion titulo="Cajas">
          <Estado q={cajas} />
          {cajas.data?.length === 0 && <p className="text-lg text-suave">No hubo cajas en este rango.</p>}
          <ul className="flex flex-col divide-y divide-borde">
            {(cajas.data ?? []).map((c) => (
              <li key={c.id} className="flex flex-col gap-1 py-3 text-base first:pt-0 last:pb-0">
                <span><strong>{c.abiertaPor}</strong> abrió {fechaHora(c.abiertaEn)}{c.cerradaEn ? ` · ${c.cerradaPor ?? '—'} cerró ${fechaHora(c.cerradaEn)}` : ' · abierta'}</span>
                <span className="text-suave">
                  Esperado {formatearPesos(c.esperado)}
                  {c.contado !== null && ` · contado ${formatearPesos(c.contado)}`}
                  {c.diferencia !== null && (
                    <span className={`ml-2 rounded-md px-2.5 py-0.5 font-semibold ${c.diferencia === 0 ? 'bg-exito-suave text-exito' : c.diferencia > 0 ? 'bg-miga-suave text-amber-900' : 'bg-peligro-suave text-peligro'}`}>
                      {c.diferencia === 0 ? 'Cuadra' : c.diferencia > 0 ? `Sobran ${formatearPesos(c.diferencia)}` : `Faltan ${formatearPesos(-c.diferencia)}`}
                    </span>
                  )}
                </span>
                {c.modificadaPostCierre && (
                  <span className="font-medium text-peligro">
                    Modificada después del cierre
                    {c.esperadoActual !== null && ` · esperado original ${formatearPesos(c.esperado)}, esperado actual ${formatearPesos(c.esperadoActual)}`}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </Seccion>

        <Seccion titulo="Descuentos">
          <Estado q={descuentos} />
          {descuentos.data && (
            <>
              <h3 className="text-base font-semibold text-suave">Cupones</h3>
              <Barras filas={descuentos.data.cupones.map((c) => ({ clave: c.codigo, etiqueta: c.codigo, valor: c.usos, texto: `${c.usos} ${c.usos === 1 ? "uso" : "usos"} · ${formatearPesos(c.total)}` }))} />
              <h3 className="text-base font-semibold text-suave">Excepcionales</h3>
              {descuentos.data.excepcionales.length === 0 && <p className="text-lg text-suave">No hubo descuentos excepcionales.</p>}
              <ul className="flex flex-col gap-2">
                {descuentos.data.excepcionales.map((e) => (
                  <li key={e.ventaId} className="rounded-lg border border-borde p-3 text-base">
                    <Link to={`/ventas/${e.ventaId}`} className="font-semibold text-marca hover:underline">Venta #{e.numero}</Link>
                    {' '}· {fechaHora(e.creadoEn)} · {e.usuario} · <strong>-{formatearPesos(e.monto)}</strong>
                    <br />Motivo: {e.motivo}
                  </li>
                ))}
              </ul>
            </>
          )}
        </Seccion>

        <Seccion titulo="Desperdicio (preparados descartados)">
          <Estado q={desperdicio} />
          {desperdicio.data && <Barras filas={desperdicio.data.map((p) => ({ clave: p.id, etiqueta: p.nombre, valor: p.unidades, texto: `${p.unidades} u` }))} />}
        </Seccion>
      </div>
    </div>
  )
}
