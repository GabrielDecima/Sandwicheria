import { calcularTotales, subtotalLinea, type LineaPedido, type Pedido } from '../../domain/pedido'
import { formatearPesos } from '../../lib/dinero'
import { Percent, ShoppingBag, Wallet } from 'lucide-react'
import { Boton } from '../../ui/Boton'

/** Textos cortos de las modificaciones de una línea: "Sin tomate", "+2 Queso extra". */
function describirMods(l: LineaPedido): string[] {
  const p = l.producto
  const partes = [{ productoId: p.id, removibles: p.removibles, extras: p.extras }, ...p.componentes]
  return l.mods.map((m) => {
    const parte = partes.find((x) => x.productoId === m.productoId)
    if (m.tipo === 'quitar') {
      const nombre = parte?.removibles.find((r) => r.insumoId === m.insumoId)?.nombre ?? 'ingrediente'
      return `Sin ${nombre.toLocaleLowerCase('es')}`
    }
    const nombre = parte?.extras.find((e) => e.id === m.extraId)?.nombre ?? 'extra'
    return `+${m.cantidad} ${nombre}`
  })
}

/** Monto del pedido con cifras tabulares. */
function MontoVivo({ valor, className, testId }: { valor: number; className: string; testId?: string }) {
  return (
    <span data-testid={testId} className={`inline-block tracking-tight tabular-nums ${className}`}>
      {formatearPesos(valor)}
    </span>
  )
}

type Props = {
  pedido: Pedido
  alTocarLinea: (key: string) => void
  alAbrirDescuento: () => void
  alCobrar: () => void
}

export function PanelPedido({ pedido, alTocarLinea, alAbrirDescuento, alCobrar }: Props) {
  const t = calcularTotales(pedido)
  const vacio = pedido.lineas.length === 0

  return (
    <section aria-label="Pedido" className="flex flex-col overflow-hidden rounded-xl border border-borde bg-white shadow-sm">
      <div className="flex items-center justify-between border-b border-borde px-5 py-4">
        <h2 className="text-xl font-semibold">Pedido</h2>
        {!vacio && (
          <span className="rounded-md bg-panel px-2.5 py-1 text-base font-medium text-suave">
            {pedido.lineas.reduce((n, l) => n + l.cantidad, 0)} ítems
          </span>
        )}
      </div>

      {vacio ? (
        <div className="flex flex-col items-center gap-3 px-5 py-10 text-center text-suave">
          <ShoppingBag aria-hidden="true" className="size-10 text-borde" strokeWidth={1.5} />
          <p className="text-lg">Tocá un producto para empezar el pedido.</p>
        </div>
      ) : (
        <ul className="flex flex-col divide-y divide-borde">
          {pedido.lineas.map((l) => {
            const mods = describirMods(l)
            return (
              <li key={l.key}>
                <button
                  type="button"
                  onClick={() => alTocarLinea(l.key)}
                  className="flex min-h-[68px] w-full items-start justify-between gap-3 px-5 py-3 text-left transition-colors hover:bg-panel focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-marca"
                >
                  <span className="flex items-start gap-3">
                    <span className="mt-0.5 inline-flex min-w-10 shrink-0 justify-center whitespace-nowrap rounded-md bg-marca-suave px-2 py-0.5 text-lg font-semibold tabular-nums text-marca">
                      {l.cantidad} ×
                    </span>
                    {' '}
                    <span className="flex flex-col">
                      <span className="text-lg font-semibold leading-snug">{l.producto.nombre}</span>
                      {mods.map((m, i) => (
                        <span key={i} className={`text-base font-medium ${m.startsWith('Sin') ? 'text-peligro' : 'text-exito'}`}>
                          {m}
                        </span>
                      ))}
                    </span>
                  </span>
                  <span className="shrink-0 whitespace-nowrap text-xl font-semibold tabular-nums">{formatearPesos(subtotalLinea(l))}</span>
                </button>
              </li>
            )
          })}
        </ul>
      )}

      <div className="flex flex-col gap-2 border-t border-borde bg-panel/60 px-5 py-4">
        <div className="flex items-baseline justify-between text-lg text-suave">
          <span>Subtotal</span>
          <MontoVivo valor={t.subtotal} className="text-xl font-medium text-tinta" testId="subtotal-pedido" />
        </div>
        {pedido.descuento && (
          <div data-testid="fila-descuento" className="flex items-baseline justify-between text-lg font-medium text-exito">
            <span>
              Descuento{' '}
              <span className="text-base">
                ({pedido.descuento.tipo === 'cupon' ? pedido.descuento.codigo : 'excepcional'})
              </span>
            </span>
            <span className="text-xl font-semibold tabular-nums">{formatearPesos(-t.descuento)}</span>
          </div>
        )}
        <div className="flex items-baseline justify-between gap-2 border-t border-borde pt-3">
          <span className="text-xl font-semibold">Total</span>
          <MontoVivo valor={t.total} className="text-5xl font-semibold" testId="total-pedido" />
        </div>
      </div>

      <div className="grid grid-cols-[auto_1fr] gap-3 border-t border-borde p-4">
        <Boton tamano="grande" variante="secundario" disabled={vacio} onClick={alAbrirDescuento}>
          <Percent aria-hidden="true" className="size-6" />
          Descuento
        </Boton>
        <Boton tamano="grande" variante="exito" disabled={vacio} onClick={alCobrar} className="text-2xl">
          <Wallet aria-hidden="true" className="size-7" />
          Cobrar
        </Boton>
      </div>
    </section>
  )
}
