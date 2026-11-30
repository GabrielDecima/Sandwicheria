import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { reporteClientes } from '../../api/ventas'
import { formatearPesos } from '../../lib/dinero'

export function ClientesPage() {
  const clientes = useQuery({ queryKey: ['reporte_clientes'], queryFn: reporteClientes })
  const [busqueda, setBusqueda] = useState('')
  const q = busqueda.trim().toLocaleLowerCase('es')
  const digitos = busqueda.replace(/\D/g, '')
  const filtrados = (clientes.data ?? []).filter(
    (c) =>
      !q ||
      (c.nombre ?? '').toLocaleLowerCase('es').includes(q) ||
      (digitos !== '' && (c.telefono ?? '').replace(/\D/g, '').includes(digitos)),
  )

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-3xl font-semibold tracking-tight text-tinta">Clientes</h1>
      <input type="search" aria-label="Buscar por nombre o teléfono" placeholder="Buscar por nombre o teléfono"
        value={busqueda} onChange={(e) => setBusqueda(e.target.value)}
        className="min-h-[56px] rounded-lg border border-borde bg-white px-4 shadow-sm text-xl focus:border-marca focus:ring-3 focus:ring-marca/20 focus:outline-none" />
      {clientes.isLoading && <p className="text-lg text-suave">Cargando…</p>}
      {clientes.isError && <p role="alert" className="rounded-lg border border-peligro/30 bg-peligro-suave p-3 text-xl font-medium text-peligro">No pudimos cargar los clientes. Probá de nuevo.</p>}
      {clientes.data && filtrados.length === 0 && <p className="rounded-xl border border-dashed border-borde bg-white p-6 text-lg text-suave">No hay clientes para mostrar.</p>}
      <ul className="flex flex-col divide-y divide-borde overflow-hidden rounded-xl border border-borde bg-white shadow-sm empty:hidden">
        {filtrados.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-lg">
            <span className="font-semibold">{c.nombre ?? 'Sin nombre'}</span>
            <span className="tabular-nums text-suave">{c.telefono ?? '—'}</span>
            <span className="text-suave">{c.compras} compras</span>
            <span className="text-base text-suave">última: {new Date(c.ultimaCompra).toLocaleDateString('es-AR')}</span>
            <span className="ml-auto text-xl font-semibold tabular-nums">{formatearPesos(c.total)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
