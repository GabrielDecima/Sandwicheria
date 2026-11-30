import { useState } from 'react'
import { guardarFila, guardarProducto, obtenerProducto, useListaAdmin, useRefrescarAdmin, type Fila, type ProductoEdicion } from '../../api/admin'
import { formatearPesos } from '../../lib/dinero'
import { mensajeError } from '../../lib/errores'
import { Boton } from '../../ui/Boton'
import { Dialogo } from '../../ui/Dialogo'
import { useEnvio } from '../stock/useEnvio'
import { EditorProducto, productoVacio } from './EditorProducto'

const opcion = (f: Fila) => ({ id: String(f.id), nombre: String(f.nombre) })

export function ProductosAdmin() {
  const productos = useListaAdmin('productos')
  const categorias = useListaAdmin('categorias')
  const insumos = useListaAdmin('insumos')
  const extras = useListaAdmin('extras')
  const refrescar = useRefrescarAdmin()
  const [edicion, setEdicion] = useState<ProductoEdicion | null>(null)
  const [errorCarga, setErrorCarga] = useState<string | null>(null)
  const { enviando, error, enviar } = useEnvio()

  async function abrir(id?: string) {
    setErrorCarga(null)
    if (!id) return setEdicion(productoVacio())
    try {
      setEdicion(await obtenerProducto(id))
    } catch (e) {
      setErrorCarga(mensajeError(e))
    }
  }

  const nombreCategoria = (id: unknown): string | undefined => {
    const c = categorias.data?.find((x) => x.id === id)
    return c ? String(c.nombre) : undefined
  }

  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-3xl font-semibold tracking-tight text-tinta">Productos</h1>
        <Boton variante="exito" tamano="grande" onClick={() => void abrir()}>+ Nuevo</Boton>
      </div>
      {productos.isLoading && <p className="text-lg text-suave">Cargando…</p>}
      {(errorCarga || (error && !edicion)) && <p role="alert" className="rounded-lg border border-peligro/30 bg-peligro-suave p-3 text-xl font-medium text-peligro">{errorCarga ?? error}</p>}
      <ul className="flex flex-col divide-y divide-borde overflow-hidden rounded-xl border border-borde bg-white shadow-sm empty:hidden">
        {(productos.data ?? []).map((f) => (
          <li key={String(f.id)} className={`flex flex-wrap items-center gap-3 px-4 py-3  ${f.activo ? '' : 'opacity-60'}`}>
            <div className="flex flex-1 flex-wrap items-center gap-3 text-lg">
              <span className="font-semibold">{String(f.nombre)}</span>
              <span className="text-lg font-semibold tabular-nums text-marca">{formatearPesos(Number(f.precio ?? 0))}</span>
              {f.tipo === 'combo' && <span className="rounded-md bg-miga-suave px-2.5 py-0.5 text-base font-semibold text-amber-900">Combo</span>}
              {Boolean(f.de_antemano) && <span className="rounded-md bg-panel px-2.5 py-0.5 text-base font-medium text-suave">De antemano</span>}
              {nombreCategoria(f.categoria_id) && <span className="text-base text-suave">{String(nombreCategoria(f.categoria_id))}</span>}
            </div>
            <Boton
              variante="secundario"
              className="min-w-[8.5rem]"
              aria-pressed={Boolean(f.activo)}
              onClick={() => void enviar(() => guardarFila('productos', { id: f.id, activo: !f.activo }), () => refrescar('productos'))}
            >
              <span aria-hidden="true" className={`size-2.5 rounded-full ${f.activo ? 'bg-exito' : 'bg-borde'}`} />
              {f.activo ? 'Activo' : 'Inactivo'}
            </Boton>
            <Boton variante="secundario" onClick={() => void abrir(String(f.id))}>Editar</Boton>
          </li>
        ))}
      </ul>
      <Dialogo abierto={edicion !== null} alCerrar={() => setEdicion(null)} titulo={edicion?.id ? 'Editar producto' : 'Nuevo producto'} bloqueado={enviando} ancho="ancho">
        {edicion && (
          <EditorProducto
            key={edicion.id ?? 'nuevo'}
            inicial={edicion}
            categorias={(categorias.data ?? []).map(opcion)}
            insumos={(insumos.data ?? []).filter((f) => f.activo || edicion.receta.some((r) => r.insumo_id === f.id)).map((f) => ({ ...opcion(f), unidad: f.unidad as 'g' | 'ml' | 'unidad' }))}
            extras={(extras.data ?? []).filter((f) => f.activo).map(opcion)}
            productos={(productos.data ?? []).map((f) => ({ ...opcion(f), tipo: f.tipo as 'simple' | 'combo' }))}
            enviando={enviando}
            error={error}
            alGuardar={(p) => void enviar(() => guardarProducto(p), () => { refrescar('productos'); setEdicion(null) })}
          />
        )}
      </Dialogo>
    </section>
  )
}
