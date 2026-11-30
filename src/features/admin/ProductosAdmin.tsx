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
      {productos.isLoading && <p className="text-xl">Cargando…</p>}
      {(errorCarga || (error && !edicion)) && <p role="alert" className="text-xl font-semibold text-peligro">{errorCarga ?? error}</p>}
      <ul className="flex flex-col gap-2">
        {(productos.data ?? []).map((f) => (
          <li key={String(f.id)} className={`flex flex-wrap items-center gap-3 rounded-xl bg-white p-3 shadow-sm ${f.activo ? '' : 'opacity-60'}`}>
            <div className="flex flex-1 flex-wrap items-center gap-3 text-xl">
              <span className="font-semibold">{String(f.nombre)}</span>
              <span className="text-2xl font-semibold text-marca">{formatearPesos(Number(f.precio ?? 0))}</span>
              {f.tipo === 'combo' && <span className="rounded-lg bg-miga px-2 font-semibold">Combo</span>}
              {Boolean(f.de_antemano) && <span className="rounded-lg bg-panel px-2 font-semibold">De antemano</span>}
              {nombreCategoria(f.categoria_id) && <span className="text-lg text-tinta">{String(nombreCategoria(f.categoria_id))}</span>}
            </div>
            <Boton
              variante={f.activo ? 'exito' : 'secundario'}
              aria-pressed={Boolean(f.activo)}
              onClick={() => void enviar(() => guardarFila('productos', { id: f.id, activo: !f.activo }), () => refrescar('productos'))}
            >
              {f.activo ? 'Activo' : 'Inactivo'}
            </Boton>
            <Boton variante="secundario" onClick={() => void abrir(String(f.id))}>Editar</Boton>
          </li>
        ))}
      </ul>
      <Dialogo abierto={edicion !== null} alCerrar={() => setEdicion(null)} titulo={edicion?.id ? 'Editar producto' : 'Nuevo producto'} bloqueado={enviando}>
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
