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
        <label className="flex flex-col gap-1 font-semibold text-tinta">
          Día
          <input type="date" value={fecha} onChange={(e) => e.target.value && setFecha(e.target.value)}
            className="min-h-[48px] rounded-lg border border-borde bg-white px-3 shadow-sm text-xl" />
        </label>
      </div>
      <p className="text-2xl">
        {registradas.length} {registradas.length === 1 ? 'venta' : 'ventas'}
        {anuladas > 0 && ` (${anuladas} ${anuladas === 1 ? 'anulada' : 'anuladas'})`} · <span className="font-semibold text-marca">{formatearPesos(total)}</span>
      </p>
      {ventas.isLoading && <p className="text-xl">Cargando…</p>}
      {ventas.isError && <p role="alert" className="text-xl font-semibold text-peligro">No pudimos cargar las ventas. Probá de nuevo.</p>}
      {ventas.data?.length === 0 && <p className="text-xl">No hay ventas ese día.</p>}
      <ul className="flex flex-col gap-2">
        {(ventas.data ?? []).map((v) => (
          <li key={v.id}>
            <Link to={`/ventas/${v.id}`}
              className={`flex min-h-[64px] flex-wrap items-center gap-3 rounded-xl bg-white p-3 text-xl shadow-sm hover:ring-4 hover:ring-miga ${v.estado === 'anulada' ? 'opacity-60' : ''}`}>
              <span className="font-semibold">#{v.numero}</span>
              <span>{hora(v.creadoEn)}</span>
              <span className="text-tinta">{medio(v.medioPagoId)}</span>
              <span className="text-tinta">{cajero(v.usuarioId)}</span>
              {v.estado === 'anulada' && <span className="rounded-lg bg-peligro px-2 text-xl font-semibold text-white">Anulada</span>}
              {v.editada && <span className="rounded-lg bg-miga px-2 font-semibold">Editada</span>}
              {v.conDescuento && <span className="rounded-lg bg-panel px-2 font-semibold">Con descuento</span>}
              <span className={`ml-auto text-2xl font-semibold ${v.estado === 'anulada' ? 'line-through' : 'text-marca'}`}>{formatearPesos(v.total)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
