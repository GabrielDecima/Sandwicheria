import type { ExtraCatalogo, LineaPedido, Removible } from '../../domain/pedido'
import { formatearPesos } from '../../lib/dinero'
import { Boton } from '../../ui/Boton'
import { Dialogo } from '../../ui/Dialogo'

type Props = {
  linea: LineaPedido | null
  alCerrar: () => void
  alCambiarCantidad: (cantidad: number) => void
  alAlternarQuitar: (productoId: string, insumoId: string) => void
  alCambiarExtra: (productoId: string, extraId: string, cantidad: number) => void
  alEliminar: () => void
  /** false si no quedan preparados para sumar otra unidad. */
  puedeSumar?: boolean
}

type Parte = { productoId: string; titulo: string | null; removibles: Removible[]; extras: ExtraCatalogo[] }

const redondo =
  'flex min-h-[56px] min-w-[56px] items-center justify-center rounded-lg border text-3xl font-medium transition-colors disabled:opacity-40 disabled:pointer-events-none focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-marca'

export function EditorLinea({ linea, alCerrar, alCambiarCantidad, alAlternarQuitar, alCambiarExtra, alEliminar, puedeSumar = true }: Props) {
  return (
    <Dialogo abierto={linea !== null} alCerrar={alCerrar} titulo={linea?.producto.nombre ?? ''}>
      {linea && (
        <Contenido
          linea={linea}
          alCerrar={alCerrar}
          alCambiarCantidad={alCambiarCantidad}
          alAlternarQuitar={alAlternarQuitar}
          alCambiarExtra={alCambiarExtra}
          alEliminar={alEliminar}
          puedeSumar={puedeSumar}
        />
      )}
    </Dialogo>
  )
}

function Contenido({ linea, alCerrar, alCambiarCantidad, alAlternarQuitar, alCambiarExtra, alEliminar, puedeSumar }: Props & { linea: LineaPedido }) {
  const p = linea.producto
  const partes: Parte[] = [
    { productoId: p.id, titulo: null, removibles: p.removibles, extras: p.extras },
    ...p.componentes.map((c) => ({
      productoId: c.productoId,
      titulo: c.cantidad > 1 ? `${c.cantidad} × ${c.nombre}` : c.nombre,
      removibles: c.removibles,
      extras: c.extras,
    })),
  ].filter((x) => x.removibles.length > 0 || x.extras.length > 0)

  const quitado = (productoId: string, insumoId: string) =>
    linea.mods.some((m) => m.tipo === 'quitar' && m.productoId === productoId && m.insumoId === insumoId)
  const cantidadExtra = (productoId: string, extraId: string) => {
    const m = linea.mods.find((x) => x.tipo === 'extra' && x.productoId === productoId && x.extraId === extraId)
    return m?.tipo === 'extra' ? m.cantidad : 0
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between gap-4">
        <span className="text-xl font-semibold">Cantidad</span>
        <div className="flex items-center gap-4">
          <button
            type="button"
            aria-label="Restar uno"
            disabled={linea.cantidad <= 1}
            onClick={() => alCambiarCantidad(linea.cantidad - 1)}
            className={`${redondo} border-borde bg-white text-tinta hover:bg-panel`}
          >
            −
          </button>
          <span data-testid="cantidad-linea" className="min-w-[2ch] text-center text-4xl font-semibold tabular-nums">
            {linea.cantidad}
          </span>
          <button
            type="button"
            aria-label="Sumar uno"
            disabled={!puedeSumar}
            onClick={() => alCambiarCantidad(linea.cantidad + 1)}
            className={`${redondo} border-marca bg-marca text-white hover:bg-marca-oscuro`}
          >
            +
          </button>
        </div>
      </div>
      {!puedeSumar && (
        <p className="-mt-3 text-right text-base font-medium text-peligro">No quedan preparados para sumar otro.</p>
      )}

      {partes.map((parte) => {
        const en = parte.titulo ? ` en ${parte.titulo}` : ''
        return (
          <section key={parte.productoId} className="flex flex-col gap-3 rounded-lg border border-borde p-4">
            {parte.titulo && <h3 className="text-xl font-semibold text-tinta">{parte.titulo}</h3>}
            {parte.removibles.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {parte.removibles.map((r) => {
                  const activo = quitado(parte.productoId, r.insumoId)
                  return (
                    <button
                      key={r.insumoId}
                      type="button"
                      aria-pressed={activo}
                      aria-label={`Sin ${r.nombre.toLocaleLowerCase('es')}${en}`}
                      onClick={() => alAlternarQuitar(parte.productoId, r.insumoId)}
                      className={`min-h-[56px] rounded-lg border px-4 text-lg font-semibold transition-colors focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-marca ${
                        activo ? 'border-peligro bg-peligro-suave text-peligro ring-2 ring-peligro line-through decoration-2' : 'border-borde bg-white text-tinta hover:border-peligro/50'
                      }`}
                    >
                      Sin {r.nombre.toLocaleLowerCase('es')}
                    </button>
                  )
                })}
              </div>
            )}
            {parte.extras.map((x) => {
              const n = cantidadExtra(parte.productoId, x.id)
              return (
                <div key={x.id} className="flex items-center justify-between gap-3 rounded-lg border border-borde bg-panel/50 p-3">
                  <span className="flex flex-col">
                    <span className="text-lg font-semibold">{x.nombre}</span>
                    <span className="text-lg font-medium tabular-nums text-exito">+{formatearPesos(x.precio)}</span>
                  </span>
                  <span className="flex items-center gap-3">
                    <button
                      type="button"
                      aria-label={`Sacar ${x.nombre}${en}`}
                      disabled={n === 0}
                      onClick={() => alCambiarExtra(parte.productoId, x.id, n - 1)}
                      className={`${redondo} border-borde bg-white text-tinta hover:bg-panel`}
                    >
                      −
                    </button>
                    <span className="min-w-[2ch] text-center text-2xl font-semibold tabular-nums">{n}</span>
                    <button
                      type="button"
                      aria-label={`Agregar ${x.nombre}${en}`}
                      onClick={() => alCambiarExtra(parte.productoId, x.id, n + 1)}
                      className={`${redondo} border-exito bg-exito text-white hover:brightness-110`}
                    >
                      +
                    </button>
                  </span>
                </div>
              )
            })}
          </section>
        )
      })}

      <div className="grid grid-cols-2 gap-3">
        <Boton variante="peligroSuave" tamano="grande" onClick={alEliminar}>
          Quitar del pedido
        </Boton>
        <Boton tamano="grande" onClick={alCerrar}>
          Listo
        </Boton>
      </div>
    </div>
  )
}
