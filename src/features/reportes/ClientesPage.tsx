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
      <h1 className="text-3xl font-extrabold text-marca-oscuro">Clientes</h1>
      <input type="search" aria-label="Buscar por nombre o teléfono" placeholder="Buscar por nombre o teléfono"
        value={busqueda} onChange={(e) => setBusqueda(e.target.value)}
        className="min-h-[56px] rounded-xl border-2 border-panel px-4 text-xl focus:border-marca focus:outline-none" />
      {clientes.isLoading && <p className="text-xl">Cargando…</p>}
      {clientes.isError && <p role="alert" className="text-xl font-bold text-peligro">No pudimos cargar los clientes. Probá de nuevo.</p>}
      {clientes.data && filtrados.length === 0 && <p className="text-xl">No hay clientes para mostrar.</p>}
      <ul className="flex flex-col gap-2">
        {filtrados.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-white p-3 text-xl shadow">
            <span className="font-extrabold">{c.nombre ?? 'Sin nombre'}</span>
            <span>{c.telefono ?? '—'}</span>
            <span className="text-marca-oscuro">{c.compras} compras</span>
            <span className="text-lg">última: {new Date(c.ultimaCompra).toLocaleDateString('es-AR')}</span>
            <span className="ml-auto text-2xl font-extrabold text-marca">{formatearPesos(c.total)}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
