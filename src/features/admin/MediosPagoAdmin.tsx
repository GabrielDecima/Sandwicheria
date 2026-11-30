import { AdminLista } from './AdminLista'

export function MediosPagoAdmin() {
  return (
    <AdminLista
      titulo="Medios de pago"
      tabla="medios_pago"
      nuevo={{ nombre: '', es_efectivo: false, orden: 0, activo: true }}
      campos={[
        { clave: 'nombre', etiqueta: 'Nombre', tipo: 'texto' },
        { clave: 'es_efectivo', etiqueta: 'Es efectivo (calcula vuelto y entra en el arqueo)', tipo: 'check' },
        { clave: 'orden', etiqueta: 'Orden', tipo: 'numero' },
      ]}
      validar={(f) => (String(f.nombre ?? '').trim() ? null : 'Escribí un nombre.')}
      resumen={(f) => (
        <span className="font-semibold">
          {String(f.nombre)} {f.es_efectivo ? <span className="ml-2 rounded-md bg-exito-suave px-2.5 py-0.5 text-base font-semibold text-exito">Efectivo</span> : null}
        </span>
      )}
    />
  )
}
