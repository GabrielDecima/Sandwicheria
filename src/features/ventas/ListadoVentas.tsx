import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router'
import { useCatalogo } from '../../api/catalogo'
import { hoyAR, listarVentas, nombresDeUsuarios } from '../../api/ventas'
import { formatearPesos } from '../../lib/dinero'

const hora = (iso: string) =>
  new Intl.DateTimeFormat('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', hour: '2-digit', minute: '2-digit' }).format(new Date(iso))

export function ListadoVentas() {
  const [fecha, setFecha] = useState(hoyAR())
  const ventas = useQuery({ queryKey: ['ventas', fecha], queryFn: () => listarVentas(fecha) })
  const nombres = useQuery({ queryKey: ['perfiles', 'nombres'], queryFn: nombresDeUsuarios })
  const catalogo = useCatalogo()
  const cajero = (id: string | null) => (id ? nombres.data?.[id] : undefined) ?? '—'
  const medio = (id: string) => catalogo.data?.mediosPago.find((m) => m.id === id)?.nombre ?? '—'
  const registradas = (ventas.data ?? []).filter((v) => v.estado === 'registrada')
  const anuladas = (ventas.data?.length ?? 0) - registradas.length
  const total = registradas.reduce((s, v) => s + v.total, 0)

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-3xl font-semibold tracking-tight text-tinta">Ventas</h1>
        <label className="flex flex-col gap-1.5 font-medium text-tinta">
          Día
          <input type="date" value={fecha} onChange={(e) => e.target.value && setFecha(e.target.value)}
            className="min-h-[48px] rounded-lg border border-borde bg-white px-3 shadow-sm text-xl" />
        </label>
      </div>
      <p className="text-xl text-suave">
        {registradas.length} {registradas.length === 1 ? 'venta' : 'ventas'}
        {anuladas > 0 && ` (${anuladas} ${anuladas === 1 ? 'anulada' : 'anuladas'})`} · <span className="font-semibold text-tinta tabular-nums">{formatearPesos(total)}</span>
      </p>
      {ventas.isLoading && <p className="text-lg text-suave">Cargando…</p>}
      {ventas.isError && <p role="alert" className="rounded-lg border border-peligro/30 bg-peligro-suave p-3 text-xl font-medium text-peligro">No pudimos cargar las ventas. Probá de nuevo.</p>}
      {ventas.data?.length === 0 && <p className="rounded-xl border border-dashed border-borde bg-white p-6 text-lg text-suave">No hay ventas ese día.</p>}
      <ul className="flex flex-col divide-y divide-borde overflow-hidden rounded-xl border border-borde bg-white shadow-sm empty:hidden">
        {(ventas.data ?? []).map((v) => (
          <li key={v.id}>
            <Link to={`/ventas/${v.id}`}
              className={`flex min-h-[64px] flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-lg transition-colors hover:bg-marca-suave focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-marca ${v.estado === 'anulada' ? 'opacity-60' : ''}`}>
              <span className="min-w-12 font-semibold tabular-nums">#{v.numero}</span>
              <span>{hora(v.creadoEn)}</span>
              <span className="text-suave">{medio(v.medioPagoId)}</span>
              <span className="text-suave">{cajero(v.usuarioId)}</span>
              {v.estado === 'anulada' && <span className="rounded-md bg-peligro-suave px-2.5 py-0.5 text-base font-semibold text-peligro">Anulada</span>}
              {v.editada && <span className="rounded-md bg-miga-suave px-2.5 py-0.5 text-base font-semibold text-amber-900">Editada</span>}
              {v.conDescuento && <span className="rounded-md bg-panel px-2.5 py-0.5 text-base font-medium text-suave">Con descuento</span>}
              <span className={`ml-auto text-xl font-semibold tabular-nums ${v.estado === 'anulada' ? 'line-through' : 'text-tinta'}`}>{formatearPesos(v.total)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
