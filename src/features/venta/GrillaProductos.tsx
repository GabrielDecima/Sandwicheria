import { useState } from 'react'
import type { Categoria } from '../../api/catalogo'
import type { ProductoCatalogo } from '../../domain/pedido'
import { formatearPesos } from '../../lib/dinero'

const OTROS: Categoria = { id: '__otros', nombre: 'Otros' }

type Props = {
  categorias: Categoria[]
  productos: ProductoCatalogo[]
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
      <div role="tablist" aria-label="Categorías" className="flex gap-2 overflow-x-auto pb-1">
        {pestanas.map((c) => {
          const sel = c.id === activa?.id
          return (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={sel}
              onClick={() => setElegida(c.id)}
              className={`min-h-[56px] shrink-0 rounded-xl px-5 text-xl font-extrabold transition active:scale-95 focus-visible:outline-4 focus-visible:outline-miga ${
                sel ? 'bg-marca text-white shadow-md' : 'bg-white text-marca-oscuro hover:bg-white/70'
              }`}
            >
              {c.nombre}
            </button>
          )
        })}
      </div>

      {activa ? (
        <div role="tabpanel" aria-label={activa.nombre} className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {deCategoria(activa).map((p) => {
            const hechos = preparados[p.id] ?? 0
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => alElegir(p)}
                className="flex min-h-[132px] flex-col justify-between gap-2 rounded-2xl border-b-4 border-marca-oscuro bg-marca p-4 text-left text-white shadow-md transition active:scale-95 hover:brightness-110 focus-visible:outline-4 focus-visible:outline-miga"
              >
                <span className="text-[22px] font-extrabold leading-tight">{p.nombre}</span>
                <span className="flex flex-wrap items-end justify-between gap-2">
                  <span className="text-2xl font-extrabold tabular-nums text-miga">{formatearPesos(p.precio)}</span>
                  {p.deAntemano && (
                    <span
                      className={`rounded-full px-3 py-1 text-base font-extrabold ${
                        hechos > 0 ? 'bg-miga text-tinta' : 'bg-peligro text-white'
                      }`}
                    >
                      {hechos} hechos
                    </span>
                  )}
                </span>
              </button>
            )
          })}
        </div>
      ) : (
        <p className="text-xl">Todavía no hay productos para vender. Pedile al encargado que los cargue.</p>
      )}
    </section>
  )
}
