import { useState } from 'react'
import type { Categoria } from '../../api/catalogo'
import { alcanzanPreparados, type ProductoCatalogo } from '../../domain/pedido'
import { formatearPesos } from '../../lib/dinero'

const OTROS: Categoria = { id: '__otros', nombre: 'Otros' }

/** Color por categoría (según su orden): vivos pero sobrios, todos con contraste AA sobre blanco. */
const COLORES = ['#2B4C95', '#0F766E', '#B45309', '#7C3AED', '#BE123C', '#0369A1', '#4D7C0F']

type Props = {
  categorias: Categoria[]
  productos: ProductoCatalogo[]
  /** Preparados que quedan libres (ya descontados los del pedido en curso). */
  preparados: Record<string, number>
  alElegir: (p: ProductoCatalogo) => void
}

export function GrillaProductos({ categorias, productos, preparados, alElegir }: Props) {
  const conocidas = new Set(categorias.map((c) => c.id))
  const deCategoria = (c: Categoria) =>
    productos.filter((p) => (c.id === OTROS.id ? !p.categoriaId || !conocidas.has(p.categoriaId) : p.categoriaId === c.id))
  const pestanas = [...categorias, OTROS].filter((c) => deCategoria(c).length > 0)
  const [elegida, setElegida] = useState<string | null>(null)
  const activa = pestanas.find((c) => c.id === elegida) ?? pestanas[0]

  return (
    <section aria-label="Productos" className="flex flex-col gap-4">
      <div role="tablist" aria-label="Categorías" className="sin-barra flex gap-2 overflow-x-auto pb-1">
        {pestanas.map((c, i) => {
          const sel = c.id === activa?.id
          const color = COLORES[i % COLORES.length]
          return (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={sel}
              onClick={() => setElegida(c.id)}
              style={sel ? { backgroundColor: color, borderColor: color } : undefined}
              className={`inline-flex min-h-[56px] shrink-0 items-center gap-2.5 rounded-lg border px-5 text-lg font-semibold transition-colors focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-marca ${
                sel ? 'text-white shadow-sm' : 'border-borde bg-white text-tinta hover:bg-marca-suave'
              }`}
            >
              <span aria-hidden="true" className="size-2.5 rounded-full" style={{ backgroundColor: sel ? '#fff' : color }} />
              {c.nombre}
            </button>
          )
        })}
      </div>

      {activa ? (
        <div role="tabpanel" aria-label={activa.nombre} className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {deCategoria(activa).map((p) => {
            const hechos = Math.max(0, preparados[p.id] ?? 0)
            // Lo preparado de antemano solo se vende si hay: sin preparados no se puede cargar.
            const alcanza = alcanzanPreparados(p, preparados)
            const conPreparados = p.deAntemano || p.componentes.some((c) => c.deAntemano)
            const color = COLORES[pestanas.indexOf(activa) % COLORES.length]
            return (
              <button
                key={p.id}
                type="button"
                disabled={!alcanza}
                onClick={() => alElegir(p)}
                style={{ borderTopColor: alcanza ? color : undefined }}
                className="flex min-h-[132px] flex-col justify-between gap-3 rounded-xl border border-t-[6px] border-borde bg-white p-4 text-left shadow-sm transition-[box-shadow,background-color] hover:shadow-md active:bg-marca-suave focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-marca disabled:cursor-not-allowed disabled:bg-panel disabled:shadow-none disabled:hover:shadow-none"
              >
                <span className={`text-xl font-semibold leading-snug ${alcanza ? 'text-tinta' : 'text-suave'}`}>{p.nombre}</span>
                <span className="flex flex-wrap items-end justify-between gap-2">
                  <span className={`text-2xl font-semibold tracking-tight tabular-nums ${alcanza ? 'text-marca' : 'text-suave'}`}>{formatearPesos(p.precio)}</span>
                  {conPreparados && (
                    <span
                      className={`rounded-md px-2.5 py-1 text-base font-semibold ${
                        alcanza ? 'bg-miga-suave text-amber-900' : 'bg-peligro-suave text-peligro'
                      }`}
                    >
                      {!alcanza ? 'Sin preparados' : p.deAntemano ? `${hechos} hechos` : 'Hay preparados'}
                    </span>
                  )}
                </span>
              </button>
            )
          })}
        </div>
      ) : (
        <p className="rounded-xl border border-dashed border-borde bg-white p-6 text-xl text-suave">Todavía no hay productos para vender. Pedile al encargado que los cargue.</p>
      )}
    </section>
  )
}
