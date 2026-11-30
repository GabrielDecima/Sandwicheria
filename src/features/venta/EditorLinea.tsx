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
}

type Parte = { productoId: string; titulo: string | null; removibles: Removible[]; extras: ExtraCatalogo[] }

const redondo =
  'flex min-h-[56px] min-w-[56px] items-center justify-center rounded-full text-3xl font-extrabold transition active:scale-90 disabled:opacity-40 disabled:pointer-events-none focus-visible:outline-4 focus-visible:outline-miga'

export function EditorLinea({ linea, alCerrar, alCambiarCantidad, alAlternarQuitar, alCambiarExtra, alEliminar }: Props) {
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
        />
      )}
    </Dialogo>
  )
}

function Contenido({ linea, alCerrar, alCambiarCantidad, alAlternarQuitar, alCambiarExtra, alEliminar }: Props & { linea: LineaPedido }) {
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
    <div className="flex max-h-[65vh] flex-col gap-5 overflow-y-auto">
      <div className="flex items-center justify-between gap-4">
        <span className="text-xl font-bold">Cantidad</span>
        <div className="flex items-center gap-4">
          <button
            type="button"
            aria-label="Restar uno"
            disabled={linea.cantidad <= 1}
            onClick={() => alCambiarCantidad(linea.cantidad - 1)}
            className={`${redondo} bg-panel text-marca-oscuro`}
          >
            −
          </button>
          <span data-testid="cantidad-linea" className="min-w-[2ch] text-center text-4xl font-extrabold tabular-nums">
            {linea.cantidad}
          </span>
          <button
            type="button"
            aria-label="Sumar uno"
            onClick={() => alCambiarCantidad(linea.cantidad + 1)}
            className={`${redondo} bg-marca text-white`}
          >
            +
          </button>
        </div>
      </div>

      {partes.map((parte) => {
        const en = parte.titulo ? ` en ${parte.titulo}` : ''
        return (
          <section key={parte.productoId} className="flex flex-col gap-3 rounded-xl bg-panel p-3">
            {parte.titulo && <h3 className="text-xl font-extrabold text-marca-oscuro">{parte.titulo}</h3>}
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
                      className={`min-h-[56px] rounded-xl px-4 text-xl font-extrabold transition active:scale-95 focus-visible:outline-4 focus-visible:outline-miga ${
                        activo ? 'bg-peligro text-white' : 'border-2 border-peligro bg-white text-peligro'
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
                <div key={x.id} className="flex items-center justify-between gap-3 rounded-xl bg-white p-2">
                  <span className="flex flex-col">
                    <span className="text-lg font-extrabold">{x.nombre}</span>
                    <span className="text-2xl font-extrabold tabular-nums text-exito">+{formatearPesos(x.precio)}</span>
                  </span>
                  <span className="flex items-center gap-3">
                    <button
                      type="button"
                      aria-label={`Sacar ${x.nombre}${en}`}
                      disabled={n === 0}
                      onClick={() => alCambiarExtra(parte.productoId, x.id, n - 1)}
                      className={`${redondo} bg-panel text-marca-oscuro`}
                    >
                      −
                    </button>
                    <span className="min-w-[2ch] text-center text-2xl font-extrabold tabular-nums">{n}</span>
                    <button
                      type="button"
                      aria-label={`Agregar ${x.nombre}${en}`}
                      onClick={() => alCambiarExtra(parte.productoId, x.id, n + 1)}
                      className={`${redondo} bg-exito text-white`}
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
        <Boton variante="peligro" tamano="grande" onClick={alEliminar}>
          Quitar del pedido
        </Boton>
        <Boton tamano="grande" onClick={alCerrar}>
          Listo
        </Boton>
      </div>
    </div>
  )
}
