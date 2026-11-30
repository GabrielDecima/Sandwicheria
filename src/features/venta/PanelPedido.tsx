import { calcularTotales, subtotalLinea, type LineaPedido, type Pedido } from '../../domain/pedido'
import { formatearPesos } from '../../lib/dinero'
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

/** Monto que late brevemente cada vez que cambia (la `key` reinicia la animación). */
function MontoVivo({ valor, className, testId }: { valor: number; className: string; testId?: string }) {
  return (
    <span key={valor} data-testid={testId} className={`inline-block tabular-nums motion-safe:animate-pulso ${className}`}>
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
    <section aria-label="Pedido" className="flex flex-col gap-4 rounded-2xl bg-white p-4 shadow-md">
      <h2 className="text-2xl font-extrabold text-marca-oscuro">Pedido</h2>

      {vacio ? (
        <p className="rounded-xl bg-panel p-4 text-lg">Tocá un producto para empezar el pedido.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {pedido.lineas.map((l) => {
            const mods = describirMods(l)
            return (
              <li key={l.key}>
                <button
                  type="button"
                  onClick={() => alTocarLinea(l.key)}
                  className="flex min-h-[64px] w-full items-start justify-between gap-3 rounded-xl border-2 border-panel px-3 py-2 text-left transition hover:border-marca active:scale-[0.98] focus-visible:outline-4 focus-visible:outline-miga"
                >
                  <span className="flex flex-col">
                    <span className="text-xl font-extrabold">
                      <span className="text-marca">{l.cantidad} ×</span> {l.producto.nombre}
                    </span>
                    {mods.map((m, i) => (
                      <span key={i} className={`text-base font-bold ${m.startsWith('Sin') ? 'text-peligro' : 'text-exito'}`}>
                        {m}
                      </span>
                    ))}
                  </span>
                  <span className="shrink-0 whitespace-nowrap text-2xl font-extrabold tabular-nums">{formatearPesos(subtotalLinea(l))}</span>
                </button>
              </li>
            )
          })}
        </ul>
      )}

      <div className="flex flex-col gap-1 border-t-2 border-panel pt-3">
        <div className="flex items-baseline justify-between text-xl font-bold">
          <span>Subtotal</span>
          <MontoVivo valor={t.subtotal} className="text-2xl font-extrabold" testId="subtotal-pedido" />
        </div>
        {pedido.descuento && (
          <div data-testid="fila-descuento" className="flex items-baseline justify-between text-xl font-bold text-exito">
            <span>
              Descuento{' '}
              <span className="text-base">
                ({pedido.descuento.tipo === 'cupon' ? pedido.descuento.codigo : 'excepcional'})
              </span>
            </span>
            <span className="text-2xl font-extrabold tabular-nums">{formatearPesos(-t.descuento)}</span>
          </div>
        )}
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-2xl font-extrabold text-marca-oscuro">Total</span>
          <MontoVivo valor={t.total} className="text-5xl font-extrabold text-marca-oscuro" testId="total-pedido" />
        </div>
      </div>

      <div className="grid grid-cols-[auto_1fr] gap-3">
        <Boton tamano="grande" variante="miga" disabled={vacio} onClick={alAbrirDescuento}>
          Descuento
        </Boton>
        <Boton tamano="grande" variante="exito" disabled={vacio} onClick={alCobrar} className="text-[26px]">
          Cobrar
        </Boton>
      </div>
    </section>
  )
}
