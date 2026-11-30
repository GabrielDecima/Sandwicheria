import { useListaAdmin } from '../../api/admin'
import { formatearPesos } from '../../lib/dinero'
import { AdminLista } from './AdminLista'

export function ExtrasAdmin() {
  const insumos = useListaAdmin('insumos')
  const opciones = [
    { valor: '', texto: 'Ninguno (no descuenta stock)' },
    ...(insumos.data ?? []).map((i) => ({ valor: String(i.id), texto: String(i.nombre) })),
  ]
  return (
    <AdminLista
      titulo="Extras"
      tabla="extras"
      nuevo={{ nombre: '', precio: 0, insumo_id: null, cantidad_insumo: 0, activo: true }}
      campos={[
        { clave: 'nombre', etiqueta: 'Nombre', tipo: 'texto' },
        { clave: 'precio', etiqueta: 'Precio', tipo: 'numero', sufijo: '$' },
        { clave: 'insumo_id', etiqueta: 'Insumo que descuenta', tipo: 'opciones', opciones },
        { clave: 'cantidad_insumo', etiqueta: 'Cantidad de insumo por extra', tipo: 'numero' },
      ]}
      validar={(f) => {
        if (!String(f.nombre ?? '').trim()) return 'Escribí un nombre.'
        if (f.precio == null || Number(f.precio) < 0) return 'El precio no puede ser negativo.'
        return null
      }}
      resumen={(f) => (
        <span>
          <span className="font-semibold">{String(f.nombre)}</span>
          <span className="ml-3 text-lg font-semibold tabular-nums text-marca">{formatearPesos(Number(f.precio ?? 0))}</span>
        </span>
      )}
    />
  )
}
