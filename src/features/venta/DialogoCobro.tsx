import { useId, useState } from 'react'
import type { MedioPago } from '../../api/catalogo'
import { buscarCliente } from '../../api/ventas'
import { calcularVuelto } from '../../domain/pedido'
import { formatearPesos } from '../../lib/dinero'
import { Boton } from '../../ui/Boton'
import { CampoNumero } from '../../ui/CampoNumero'
import { Dialogo } from '../../ui/Dialogo'

export type DatosCobro = {
  medioPagoId: string
  pagaCon: number | null
  cliente: { nombre: string | null; telefono: string | null } | null
}

export type ErrorCobro = { mensaje: string; sinCaja: boolean } | null

type Props = {
  abierto: boolean
  total: number
  mediosPago: MedioPago[]
  enviando: boolean
  error: ErrorCobro
  alConfirmar: (datos: DatosCobro) => void
  alIrAAbrirCaja: () => void
  alCerrar: () => void
}

const ATAJOS = [1000, 2000, 5000, 10000, 20000]

export function DialogoCobro({ abierto, alCerrar, ...resto }: Props) {
  return (
    // Con la venta en curso no se cierra: el cajero no puede tocar el pedido hasta saber cómo terminó.
    <Dialogo abierto={abierto} alCerrar={alCerrar} titulo="Cobrar" bloqueado={resto.enviando}>
      <Contenido {...resto} />
    </Dialogo>
  )
}

const claseInput =
  'min-h-[56px] w-full rounded-xl border-2 border-panel px-3 text-xl font-bold focus:border-marca focus:outline-none'

function Contenido({ total, mediosPago, enviando, error, alConfirmar, alIrAAbrirCaja }: Omit<Props, 'abierto' | 'alCerrar'>) {
  const idNombre = useId()
  const idTelefono = useId()
  const [medioId, setMedioId] = useState<string | null>(null)
  const [pagaCon, setPagaCon] = useState<number | null>(null)
  const [nombre, setNombre] = useState('')
  const [telefono, setTelefono] = useState('')

  const medio = mediosPago.find((m) => m.id === medioId) ?? null
  const efectivo = medio?.esEfectivo ?? false
  const vuelto = calcularVuelto(total, pagaCon)
  const pagoCorto = efectivo && pagaCon !== null && vuelto === null
  const puedeConfirmar = medio !== null && !pagoCorto && !enviando

  async function completarNombre() {
    if (!telefono.replace(/\D/g, '')) return
    try {
      const c = await buscarCliente(telefono)
      if (c?.nombre) setNombre((actual) => (actual.trim() ? actual : (c.nombre ?? '')))
    } catch {
      // Es solo una ayuda: si falla, el cajero escribe el nombre a mano.
    }
  }

  function confirmar() {
    if (!medio || !puedeConfirmar) return
    const n = nombre.trim() || null
    const t = telefono.trim() || null
    alConfirmar({
      medioPagoId: medio.id,
      pagaCon: efectivo ? pagaCon : null,
      cliente: n || t ? { nombre: n, telefono: t } : null,
    })
  }

  return (
    <div className="flex max-h-[80vh] flex-col gap-4 overflow-y-auto">
      <div className="flex items-baseline justify-between gap-2 rounded-xl bg-panel p-3">
        <span className="text-2xl font-extrabold text-marca-oscuro">Total</span>
        <span data-testid="total-cobro" className="text-5xl font-extrabold tabular-nums text-marca-oscuro">
          {formatearPesos(total)}
        </span>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-xl font-extrabold text-marca-oscuro">¿Cómo paga?</legend>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {mediosPago.map((m) => (
            <button
              key={m.id}
              type="button"
              aria-pressed={m.id === medioId}
              onClick={() => setMedioId(m.id)}
              className={`min-h-[72px] rounded-2xl px-2 text-lg font-extrabold sm:text-[22px] transition active:scale-95 focus-visible:outline-4 focus-visible:outline-miga ${
                m.id === medioId ? 'bg-marca text-white shadow-md' : 'border-2 border-marca bg-white text-marca'
              }`}
            >
              {m.nombre}
            </button>
          ))}
        </div>
      </fieldset>

      {efectivo && (
        <div className="flex flex-col gap-3">
          <CampoNumero etiqueta="Paga con" sufijo="pesos" valor={pagaCon} alCambiar={setPagaCon} />
          {vuelto !== null && (
            <div data-testid="vuelto" className="flex items-baseline justify-between gap-2 rounded-xl bg-exito/10 p-3 text-exito">
              <span className="text-2xl font-extrabold">Vuelto</span>
              <span className="whitespace-nowrap text-4xl font-extrabold tabular-nums sm:text-5xl">{formatearPesos(vuelto)}</span>
            </div>
          )}
          {pagoCorto && pagaCon !== null && (
            <p className="rounded-xl bg-peligro/10 p-3 text-xl font-extrabold text-peligro">
              Faltan {formatearPesos(total - pagaCon)}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Boton variante="miga" onClick={() => setPagaCon(total)}>
              Justo
            </Boton>
            {ATAJOS.filter((a) => a > total).map((a) => (
              <Boton key={a} variante="secundario" onClick={() => setPagaCon(a)}>
                {formatearPesos(a)}
              </Boton>
            ))}
          </div>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1">
          <label htmlFor={idNombre} className="font-bold text-marca-oscuro">
            Nombre (opcional)
          </label>
          <input id={idNombre} value={nombre} autoComplete="off" onChange={(e) => setNombre(e.target.value)} className={claseInput} />
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor={idTelefono} className="font-bold text-marca-oscuro">
            Teléfono (opcional)
          </label>
          <input
            id={idTelefono}
            type="tel"
            inputMode="tel"
            autoComplete="off"
            value={telefono}
            onChange={(e) => setTelefono(e.target.value)}
            onBlur={() => void completarNombre()}
            className={claseInput}
          />
        </div>
      </div>

      {error && (
        <div role="alert" className="flex flex-col gap-3 rounded-xl bg-peligro/10 p-3 text-lg font-bold text-peligro">
          <p>{error.mensaje}</p>
          {error.sinCaja && (
            <Boton variante="primario" tamano="grande" onClick={alIrAAbrirCaja}>
              Ir a abrir caja
            </Boton>
          )}
        </div>
      )}

      <div className="sticky bottom-0 flex flex-col gap-1 bg-white pt-2">
        <Boton tamano="grande" variante="exito" disabled={!puedeConfirmar} onClick={confirmar} className="text-[26px]">
          {enviando ? 'Registrando…' : 'Confirmar venta'}
        </Boton>
        {medio === null && <p className="text-center text-lg font-bold">Elegí cómo paga para confirmar.</p>}
      </div>
    </div>
  )
}
