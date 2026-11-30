import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router'
import { panelHoy } from '../../api/reportes'
import { formatearPesos } from '../../lib/dinero'

export function PanelHoy() {
  const panel = useQuery({ queryKey: ['panel_hoy'], queryFn: panelHoy, refetchInterval: 60_000 })
  if (panel.isLoading) return <p className="text-xl">Cargando el día…</p>
  if (!panel.data) return <p role="alert" className="text-xl font-semibold text-peligro">No pudimos cargar el resumen de hoy.</p>
  const p = panel.data
  return (
    <section aria-label="Hoy" className="grid gap-3 rounded-xl bg-marca p-4 text-white shadow-sm sm:grid-cols-3">
      <div className="sm:col-span-1">
        <p className="text-xl font-semibold opacity-90">Vendido hoy</p>
        <p className="text-5xl font-semibold">{formatearPesos(p.totalHoy)}</p>
        <p className="text-xl">{p.cantidadHoy} ventas</p>
      </div>
      <div className="flex flex-col justify-center">
        <p className={`rounded-xl px-3 py-2 text-xl font-semibold ${p.caja ? 'bg-exito' : 'bg-tinta'}`}>
          {p.caja ? `Caja abierta por ${p.caja.abiertaPor}` : 'Caja cerrada'}
        </p>
      </div>
      <div className="flex flex-col justify-center">
        {p.alertasStock > 0 ? (
          <Link to="/stock" className="rounded-xl bg-miga px-3 py-2 text-xl font-semibold text-tinta">
            ⚠ {p.alertasStock} {p.alertasStock === 1 ? 'insumo' : 'insumos'} con stock bajo — ver stock
          </Link>
        ) : (
          <p className="rounded-xl bg-white/15 px-3 py-2 text-xl font-semibold">Stock sin alertas</p>
        )}
      </div>
    </section>
  )
}
