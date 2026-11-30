import type { Fila, TablaAdmin } from '../../api/admin'
import { formatearPesos } from '../../lib/dinero'
import { AdminLista } from './AdminLista'

export function normalizarCupon(f: Fila): Fila {
  return { ...f, codigo: String(f.codigo ?? '').trim().toUpperCase(), vence_el: f.vence_el || null }
}

export function validarCupon(f: Fila): string | null {
  if (!String(f.codigo ?? '').trim()) return 'Escribí el código del cupón.'
  const valor = Number(f.valor)
  if (f.valor == null || !(valor > 0)) return 'El valor tiene que ser mayor a cero.'
  if (f.tipo === 'porcentaje' && valor > 100) return 'El porcentaje no puede pasar de 100.'
  return null
}

function hoyAR(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date())
}

/** Inactivo manda sobre Vencido y Activo. */
export function estadoDeCupon(f: { activo?: unknown; vence_el?: unknown }): { texto: string; color: string } {
  if (f.activo === false) return { texto: 'Inactivo', color: 'bg-panel text-marca-oscuro' }
  if (typeof f.vence_el === 'string' && f.vence_el < hoyAR()) return { texto: 'Vencido', color: 'bg-peligro text-white' }
  return { texto: 'Activo', color: 'bg-exito text-white' }
}

export function CuponesAdmin({ guardar }: { guardar?: (tabla: TablaAdmin, f: Fila) => Promise<void> }) {
  return (
    <AdminLista
      titulo="Cupones"
      tabla="cupones"
      guardar={guardar}
      nuevo={{ codigo: '', tipo: 'porcentaje', valor: null, vence_el: null, activo: true }}
      campos={[
        { clave: 'codigo', etiqueta: 'Código', tipo: 'texto' },
        { clave: 'tipo', etiqueta: 'Tipo', tipo: 'opciones', opciones: [
          { valor: 'porcentaje', texto: 'Porcentaje (%)' },
          { valor: 'monto', texto: 'Monto fijo ($)' },
        ] },
        { clave: 'valor', etiqueta: 'Valor', tipo: 'numero' },
        { clave: 'vence_el', etiqueta: 'Vence el (opcional)', tipo: 'fecha' },
      ]}
      normalizar={normalizarCupon}
      validar={validarCupon}
      resumen={(f) => {
        const estadoCupon = estadoDeCupon(f)
        return (
          <span className="flex flex-wrap items-center gap-3">
            <span className="font-extrabold tracking-wide">{String(f.codigo)}</span>
            <span className="text-2xl font-extrabold text-marca">
              {f.tipo === 'porcentaje' ? `${Number(f.valor)}%` : formatearPesos(Number(f.valor))}
            </span>
            {f.vence_el ? <span className="text-lg">hasta {String(f.vence_el)}</span> : null}
            <span className={`rounded-lg px-2 text-xl font-bold ${estadoCupon.color}`}>{estadoCupon.texto}</span>
          </span>
        )
      }}
    />
  )
}
