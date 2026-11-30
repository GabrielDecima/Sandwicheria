import { AdminLista } from './AdminLista'

export function CategoriasAdmin() {
  return (
    <AdminLista
      titulo="Categorías"
      tabla="categorias"
      nuevo={{ nombre: '', orden: 0, activo: true }}
      campos={[
        { clave: 'nombre', etiqueta: 'Nombre', tipo: 'texto' },
        { clave: 'orden', etiqueta: 'Orden en la pantalla de venta', tipo: 'numero' },
      ]}
      validar={(f) => (String(f.nombre ?? '').trim() ? null : 'Escribí un nombre.')}
      resumen={(f) => <span className="font-semibold">{String(f.nombre)}</span>}
    />
  )
}
