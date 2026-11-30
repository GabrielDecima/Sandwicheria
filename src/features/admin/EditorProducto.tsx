import { useId, useState } from 'react'
import type { Componente, ItemReceta, ProductoEdicion } from '../../api/admin'
import { Boton } from '../../ui/Boton'
import { CampoNumero } from '../../ui/CampoNumero'

type Opcion = { id: string; nombre: string }
type InsumoOpcion = Opcion & { unidad: 'g' | 'ml' | 'unidad' }
type ProductoOpcion = Opcion & { tipo: 'simple' | 'combo' }

const SUFIJO = { g: 'g', ml: 'ml', unidad: 'u' } as const

export function productoVacio(): ProductoEdicion {
  return { nombre: '', categoria_id: null, precio: 0, tipo: 'simple', de_antemano: false, activo: true, receta: [], extras: [], componentes: [] }
}

/** Mientras se edita, el precio puede quedar vacío. */
export type BorradorProducto = Omit<ProductoEdicion, 'precio'> & { precio: number | null }

export function validarProducto(p: BorradorProducto): string | null {
  if (!p.nombre.trim()) return 'Escribí el nombre del producto.'
  if (p.precio === null) return 'Escribí el precio.'
  if (!(p.precio >= 0)) return 'El precio no puede ser negativo.'
  if (p.tipo === 'combo' && p.componentes.length === 0) return 'Agregá al menos un producto al combo'
  if (p.tipo === 'combo' && p.componentes.some((c) => !c.producto_id || !(c.cantidad >= 1) || !Number.isInteger(c.cantidad)))
    return 'Elegí cada producto del combo con una cantidad entera.'
  if (p.tipo === 'simple' && p.receta.some((r) => !r.insumo_id || !(r.cantidad > 0)))
    return 'Cada ingrediente de la receta necesita insumo y una cantidad mayor a cero.'
  if (p.tipo === 'simple' && new Set(p.receta.map((r) => r.insumo_id)).size < p.receta.length)
    return 'Un insumo está repetido en la receta. Dejalo una sola vez.'
  if (p.tipo === 'combo' && new Set(p.componentes.map((c) => c.producto_id)).size < p.componentes.length)
    return 'Un producto está repetido en el combo. Dejalo una sola vez y subí la cantidad.'
  return null
}

type Props = {
  inicial: ProductoEdicion
  categorias: Opcion[]
  insumos: InsumoOpcion[]
  extras: Opcion[]
  productos: ProductoOpcion[]
  enviando?: boolean
  error?: string | null
  alGuardar: (p: ProductoEdicion) => void
}

export function EditorProducto({ inicial, categorias, insumos, extras, productos, enviando = false, error, alGuardar }: Props) {
  const [p, setP] = useState<BorradorProducto>(inicial)
  const [intentado, setIntentado] = useState(false)
  const idNombre = useId()
  const idCategoria = useId()
  const invalido = validarProducto(p)
  const simples = productos.filter((x) => x.tipo === 'simple' && x.id !== p.id)
  const cambiar = (parcial: Partial<BorradorProducto>) => setP({ ...p, ...parcial })
  const cambiarReceta = (i: number, parcial: Partial<ItemReceta>) =>
    cambiar({ receta: p.receta.map((r, j) => (j === i ? { ...r, ...parcial } : r)) })
  const cambiarComp = (i: number, parcial: Partial<Componente>) =>
    cambiar({ componentes: p.componentes.map((c, j) => (j === i ? { ...c, ...parcial } : c)) })
  const campo = 'min-h-[48px] w-full rounded-lg border border-borde bg-white px-3 text-lg shadow-sm focus:border-marca focus:ring-3 focus:ring-marca/20 focus:outline-none'

  function guardar() {
    setIntentado(true)
    if (invalido || enviando || p.precio === null) return
    alGuardar({ ...p, precio: p.precio, de_antemano: p.tipo === 'combo' ? false : p.de_antemano })
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); guardar() }}>
      <div className="flex flex-col gap-1">
        <label htmlFor={idNombre} className="font-medium text-tinta">Nombre</label>
        <input id={idNombre} className={campo} value={p.nombre} onChange={(e) => cambiar({ nombre: e.target.value })} />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={idCategoria} className="font-medium text-tinta">Categoría</label>
        <select id={idCategoria} className={campo} value={p.categoria_id ?? ''} onChange={(e) => cambiar({ categoria_id: e.target.value || null })}>
          <option value="">Sin categoría</option>
          {categorias.map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
        </select>
      </div>
      <CampoNumero etiqueta="Precio" sufijo="$" valor={p.precio} alCambiar={(v) => cambiar({ precio: v })} />

      <fieldset className="flex gap-2">
        <legend className="mb-1 font-semibold text-tinta">Tipo</legend>
        {(['simple', 'combo'] as const).map((t) => (
          <Boton key={t} variante={p.tipo === t ? 'primario' : 'secundario'} aria-pressed={p.tipo === t} onClick={() => cambiar(t === 'combo' ? { tipo: t, de_antemano: false } : { tipo: t })}>
            {t === 'simple' ? 'Simple' : 'Combo'}
          </Boton>
        ))}
      </fieldset>

      {p.tipo === 'simple' && (
        <label className="flex min-h-[48px] items-center gap-3 text-lg font-medium text-tinta">
          <input type="checkbox" className="size-7 accent-marca" checked={p.de_antemano} onChange={(e) => cambiar({ de_antemano: e.target.checked })} />
          Se prepara de antemano
        </label>
      )}

      {p.tipo === 'simple' ? (
        <>
          <section aria-label="Receta" className="flex flex-col gap-3 rounded-lg border border-borde p-4">
            <h3 className="text-lg font-semibold text-tinta">Receta</h3>
            {p.receta.map((r, i) => {
              const unidad = insumos.find((x) => x.id === r.insumo_id)?.unidad
              return (
                <div key={i} className="flex flex-wrap items-end gap-2 rounded-lg border border-borde bg-panel/50 p-3">
                  <label className="flex min-w-[12rem] flex-1 flex-col gap-1.5 font-medium text-tinta">
                    Insumo
                    <select className={campo} value={r.insumo_id} onChange={(e) => cambiarReceta(i, { insumo_id: e.target.value })}>
                      <option value="">Elegí…</option>
                      {insumos.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
                    </select>
                  </label>
                  <div className="w-40">
                    <CampoNumero etiqueta="Cantidad" sufijo={unidad ? SUFIJO[unidad] : undefined} valor={r.cantidad} alCambiar={(v) => cambiarReceta(i, { cantidad: v ?? 0 })} />
                  </div>
                  <label className="flex min-h-[48px] items-center gap-2 font-medium">
                    <input type="checkbox" className="size-6 accent-marca" checked={r.removible} onChange={(e) => cambiarReceta(i, { removible: e.target.checked })} />
                    Se puede sacar
                  </label>
                  <Boton variante="peligroSuave" aria-label="Quitar ingrediente" onClick={() => cambiar({ receta: p.receta.filter((_, j) => j !== i) })}>✕</Boton>
                </div>
              )
            })}
            <Boton variante="secundario" onClick={() => cambiar({ receta: [...p.receta, { insumo_id: '', cantidad: 0, removible: false }] })}>
              + Agregar ingrediente
            </Boton>
          </section>
          <fieldset className="flex flex-col gap-2 rounded-lg border border-borde p-4">
            <legend className="px-1 text-lg font-semibold text-tinta">Extras permitidos</legend>
            {extras.length === 0 && <p>No hay extras cargados.</p>}
            {extras.map((x) => (
              <label key={x.id} className="flex min-h-[48px] items-center gap-3 text-lg">
                <input
                  type="checkbox"
                  className="size-6 accent-marca"
                  checked={p.extras.includes(x.id)}
                  onChange={(e) => cambiar({ extras: e.target.checked ? [...p.extras, x.id] : p.extras.filter((id) => id !== x.id) })}
                />
                {x.nombre}
              </label>
            ))}
          </fieldset>
        </>
      ) : (
        <section aria-label="Componentes" className="flex flex-col gap-3 rounded-lg border border-borde p-4">
          <h3 className="text-lg font-semibold text-tinta">Productos del combo</h3>
          {p.componentes.map((c, i) => (
            <div key={i} className="flex flex-wrap items-end gap-2 rounded-lg border border-borde bg-panel/50 p-3">
              <label className="flex min-w-[12rem] flex-1 flex-col gap-1.5 font-medium text-tinta">
                Producto
                <select aria-label="Producto del combo" className={campo} value={c.producto_id} onChange={(e) => cambiarComp(i, { producto_id: e.target.value })}>
                  <option value="">Elegí…</option>
                  {simples.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
                </select>
              </label>
              <div className="w-32">
                <CampoNumero etiqueta="Cantidad" valor={c.cantidad} alCambiar={(v) => cambiarComp(i, { cantidad: v ?? 0 })} />
              </div>
              <Boton variante="peligroSuave" aria-label="Quitar producto" onClick={() => cambiar({ componentes: p.componentes.filter((_, j) => j !== i) })}>✕</Boton>
            </div>
          ))}
          <Boton variante="secundario" onClick={() => cambiar({ componentes: [...p.componentes, { producto_id: '', cantidad: 1 }] })}>
            + Agregar producto
          </Boton>
        </section>
      )}

      {((intentado && invalido) || error) && <p role="alert" className="rounded-lg border border-peligro/30 bg-peligro-suave p-3 text-lg font-medium text-peligro">{(intentado && invalido) || error}</p>}
      <Boton type="submit" variante="exito" tamano="grande" disabled={enviando}>{enviando ? 'Guardando…' : 'Guardar producto'}</Boton>
    </form>
  )
}
