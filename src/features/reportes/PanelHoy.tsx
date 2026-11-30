import { useQuery } from '@tanstack/react-query'
import { CircleCheck, TriangleAlert } from 'lucide-react'
import { Link } from 'react-router'
import { panelHoy } from '../../api/reportes'
import { formatearPesos } from '../../lib/dinero'

export function PanelHoy() {
  const panel = useQuery({ queryKey: ['panel_hoy'], queryFn: panelHoy, refetchInterval: 60_000 })
  if (panel.isLoading) return <p className="text-lg text-suave">Cargando el día…</p>
  if (!panel.data) return <p role="alert" className="rounded-lg border border-peligro/30 bg-peligro-suave p-3 text-xl font-medium text-peligro">No pudimos cargar el resumen de hoy.</p>
  const p = panel.data
  return (
    <section aria-label="Hoy" className="grid gap-3 sm:grid-cols-3">
      <div className="flex flex-col gap-1 rounded-xl border border-borde border-l-[6px] border-l-marca bg-white p-5 shadow-sm">
        <p className="text-sm font-semibold tracking-wider text-suave uppercase">Vendido hoy</p>
        <p className="text-4xl font-semibold tracking-tight tabular-nums">{formatearPesos(p.totalHoy)}</p>
        <p className="text-lg text-suave">{p.cantidadHoy} ventas</p>
      </div>
      <div className="flex flex-col gap-2 rounded-xl border border-borde bg-white p-5 shadow-sm">
        <p className="text-sm font-semibold tracking-wider text-suave uppercase">Caja</p>
        <p className="flex items-center gap-2 text-xl font-semibold">
          <span aria-hidden="true" className={`size-3 rounded-full ${p.caja ? 'bg-exito' : 'bg-peligro'}`} />
          <span>{p.caja ? `Caja abierta por ${p.caja.abiertaPor}` : 'Caja cerrada'}</span>
        </p>
      </div>
      {p.alertasStock > 0 ? (
        <Link to="/stock" className="flex flex-col gap-2 rounded-xl border border-miga/60 bg-miga-suave p-5 shadow-sm transition-colors hover:border-miga">
          <p className="text-sm font-semibold tracking-wider text-amber-900 uppercase">Stock</p>
          <p className="flex items-center gap-2 text-xl font-semibold text-amber-950">
            <TriangleAlert aria-hidden="true" className="size-6 shrink-0" />
            {p.alertasStock} {p.alertasStock === 1 ? 'insumo' : 'insumos'} con stock bajo — ver stock
          </p>
        </Link>
      ) : (
        <div className="flex flex-col gap-2 rounded-xl border border-borde bg-white p-5 shadow-sm">
          <p className="text-sm font-semibold tracking-wider text-suave uppercase">Stock</p>
          <p className="flex items-center gap-2 text-xl font-semibold text-exito">
            <CircleCheck aria-hidden="true" className="size-6 shrink-0" />
            Stock sin alertas
          </p>
        </div>
      )}
    </section>
  )
}
