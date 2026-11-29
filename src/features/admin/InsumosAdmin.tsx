import { formatearCantidad } from '../../lib/cantidad'
import { AdminLista } from './AdminLista'

export const UNIDADES = [
  { valor: 'g', texto: 'Gramos (g)' },
  { valor: 'ml', texto: 'Mililitros (ml)' },
  { valor: 'unidad', texto: 'Unidades (u)' },
]

export function InsumosAdmin() {
  return (
    <AdminLista
      titulo="Insumos"
      tabla="insumos"
      nuevo={{ nombre: '', unidad: 'g', stock_minimo: 0, activo: true }}
      campos={[
        { clave: 'nombre', etiqueta: 'Nombre', tipo: 'texto' },
        { clave: 'unidad', etiqueta: 'Unidad', tipo: 'opciones', opciones: UNIDADES },
        { clave: 'stock_minimo', etiqueta: 'Stock mínimo (avisa cuando baja de acá)', tipo: 'numero' },
      ]}
      validar={(f) => (String(f.nombre ?? '').trim() ? null : 'Escribí un nombre.')}
      resumen={(f) => (
        <span>
          <span className="font-bold">{String(f.nombre)}</span>
          <span className="ml-3 text-lg text-marca-oscuro">
            mínimo {formatearCantidad(Number(f.stock_minimo ?? 0), f.unidad as 'g' | 'ml' | 'unidad')}
          </span>
        </span>
      )}
    />
  )
}
