import { useState } from 'react'
import { useMovimientos, useStockInsumos, useStockPreparados, type Movimiento, type Preparado, type StockInsumo } from '../../api/stock'
import { useSesion } from '../../auth/AuthProvider'
import { formatearCantidad } from '../../lib/cantidad'
import { Boton } from '../../ui/Boton'
import { Dialogo } from '../../ui/Dialogo'
import { Tarjeta } from '../../ui/Tarjeta'
import { FormAjuste } from './FormAjuste'
import { FormCompra } from './FormCompra'
import { FormPreparacion } from './FormPreparacion'

type Pestana = 'preparados' | 'insumos'
type Accion =
  | { tipo: 'preparar'; producto: Preparado }
  | { tipo: 'compra'; insumo: StockInsumo }
  | { tipo: 'ajuste'; insumo: StockInsumo }
  | { tipo: 'historial'; insumo: StockInsumo }

const TIPO_MOVIMIENTO: Record<Movimiento['tipo'], string> = {
  compra: 'Compra',
  venta: 'Venta',
  preparacion: 'Preparación',
  ajuste: 'Ajuste',
  correccion: 'Corrección',
}

/** Alertas arriba: primero los negativos, después los bajo mínimo, después el resto por nombre. */
function ordenar(insumos: StockInsumo[]): StockInsumo[] {
  const peso = (i: StockInsumo) => (i.negativo ? 0 : i.enAlerta ? 1 : 2)
  return [...insumos].sort((a, b) => peso(a) - peso(b) || a.nombre.localeCompare(b.nombre, 'es'))
}

function Cargando({ q }: { q: { isLoading: boolean; isError: boolean } }) {
  if (q.isLoading) return <p className="text-lg text-suave">Cargando…</p>
  if (q.isError) return <p role="alert" className="rounded-lg border border-peligro/30 bg-peligro-suave p-3 text-xl font-medium text-peligro">No pudimos cargar el stock. Revisá la conexión y probá de nuevo.</p>
  return null
}

function Historial({ insumo }: { insumo: StockInsumo }) {
  const q = useMovimientos(insumo.insumoId)
  const movimientos = q.data ?? []
  return (
    <div className="flex flex-col gap-3">
      <p className="text-lg text-suave">
        Stock actual: <span className="text-2xl font-semibold text-tinta tabular-nums">{formatearCantidad(insumo.stock, insumo.unidad)}</span>
      </p>
      <Cargando q={q} />
      {q.data && movimientos.length === 0 && <p className="text-lg">Todavía no hay movimientos.</p>}
      <ul className="flex max-h-[50vh] flex-col divide-y divide-borde overflow-y-auto rounded-lg border border-borde">
        {movimientos.map((m) => (
          <li key={m.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
            <div>
              <p className="font-semibold">{TIPO_MOVIMIENTO[m.tipo]}</p>
              <p className="text-base text-suave">
                {new Date(m.creadoEn).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' })}
                {m.motivo ? ` · ${m.motivo}` : ''}
              </p>
            </div>
            <span className={`text-xl font-semibold tabular-nums ${m.cantidad < 0 ? 'text-peligro' : 'text-exito'}`}>
              {m.cantidad > 0 ? '+' : ''}
              {formatearCantidad(m.cantidad, insumo.unidad)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function TarjetaPreparado({ producto, alPreparar }: { producto: Preparado; alPreparar: () => void }) {
  const negativo = producto.disponibles < 0
  return (
    <Tarjeta className="flex flex-col gap-3">
      <h3 className="text-xl font-semibold text-tinta">{producto.nombre}</h3>
      <div className="flex items-baseline gap-2">
        <span className={`text-5xl font-semibold tracking-tight tabular-nums ${negativo ? 'text-peligro' : producto.disponibles === 0 ? 'text-amber-700' : 'text-tinta'}`}>
          {producto.disponibles}
        </span>
        <span className="text-lg text-suave">disponibles</span>
        {negativo && <span className="rounded-md bg-peligro-suave px-2.5 py-0.5 text-base font-semibold text-peligro">Negativo</span>}
      </div>
      <Boton tamano="grande" onClick={alPreparar}>Registrar preparación</Boton>
    </Tarjeta>
  )
}

function FilaInsumo({
  insumo,
  esEncargado,
  alAbrir,
}: {
  insumo: StockInsumo
  esEncargado: boolean
  alAbrir: (a: Accion) => void
}) {
  const estado = insumo.negativo ? 'Negativo' : insumo.enAlerta ? 'Bajo mínimo' : null
  const franja = insumo.negativo ? 'border-l-peligro' : insumo.enAlerta ? 'border-l-miga' : 'border-l-borde'
  return (
    <li className={`flex flex-wrap items-center gap-3 rounded-xl border border-l-[6px] border-borde bg-white p-4 shadow-sm ${franja}`}>
      <button
        type="button"
        onClick={() => alAbrir({ tipo: 'historial', insumo })}
        aria-label={`Ver movimientos de ${insumo.nombre}`}
        className="flex min-h-[48px] min-w-[12rem] flex-1 flex-col items-start text-left"
      >
        <span className="text-lg font-semibold">{insumo.nombre}</span>
        <span className="flex flex-wrap items-center gap-2">
          <span className={`text-2xl font-semibold tracking-tight tabular-nums ${insumo.negativo ? 'text-peligro' : ''}`}>
            {formatearCantidad(insumo.stock, insumo.unidad)}
          </span>
          {estado && (
            <span className={`rounded-md px-2.5 py-0.5 text-base font-semibold ${insumo.negativo ? 'bg-peligro-suave text-peligro' : 'bg-miga-suave text-amber-900'}`}>
              {estado}
            </span>
          )}
        </span>
        <span className="text-base text-suave">Mínimo: {formatearCantidad(insumo.stockMinimo, insumo.unidad)}</span>
      </button>
      <div className="flex gap-2">
        <Boton onClick={() => alAbrir({ tipo: 'compra', insumo })}>Cargar compra</Boton>
        {esEncargado && (
          <Boton variante="secundario" onClick={() => alAbrir({ tipo: 'ajuste', insumo })}>
            Ajustar
          </Boton>
        )}
      </div>
    </li>
  )
}

export function StockPage() {
  const { perfil } = useSesion()
  const esEncargado = perfil?.rol === 'encargado'
  const [pestana, setPestana] = useState<Pestana>('preparados')
  const [accion, setAccion] = useState<Accion | null>(null)
  const [enviando, setEnviando] = useState(false)
  const preparados = useStockPreparados()
  const insumos = useStockInsumos()

  const cerrar = () => setAccion(null)
  const titulo =
    accion?.tipo === 'preparar' ? 'Registrar preparación'
    : accion?.tipo === 'compra' ? 'Cargar compra'
    : accion?.tipo === 'ajuste' ? 'Ajustar stock'
    : accion ? `Movimientos de ${accion.insumo.nombre}`
    : ''

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-5">
      <h1 className="text-3xl font-semibold tracking-tight text-tinta">Stock</h1>
      <div role="tablist" className="flex gap-1 rounded-lg border border-borde bg-white p-1">
        {(['preparados', 'insumos'] as const).map((p) => (
          <button
            key={p}
            role="tab"
            type="button"
            aria-selected={pestana === p}
            onClick={() => setPestana(p)}
            className={`min-h-[52px] flex-1 rounded-md px-4 text-lg font-semibold transition-colors ${pestana === p ? 'bg-marca text-white shadow-sm' : 'text-suave hover:bg-panel hover:text-tinta'}`}
          >
            {p === 'preparados' ? 'Preparados de hoy' : 'Insumos'}
          </button>
        ))}
      </div>

      {pestana === 'preparados' && (
        <section role="tabpanel" className="flex flex-col gap-3">
          <Cargando q={preparados} />
          {preparados.data?.length === 0 && <p className="rounded-xl border border-dashed border-borde bg-white p-6 text-lg text-suave">No hay productos que se preparen de antemano.</p>}
          <div className="grid gap-3 sm:grid-cols-2">
            {preparados.data?.map((p) => (
              <TarjetaPreparado key={p.productoId} producto={p} alPreparar={() => setAccion({ tipo: 'preparar', producto: p })} />
            ))}
          </div>
        </section>
      )}

      {pestana === 'insumos' && (
        <section role="tabpanel" className="flex flex-col gap-3">
          <Cargando q={insumos} />
          <ul className="flex flex-col gap-3">
            {insumos.data &&
              ordenar(insumos.data).map((i) => (
                <FilaInsumo key={i.insumoId} insumo={i} esEncargado={esEncargado} alAbrir={setAccion} />
              ))}
          </ul>
        </section>
      )}

      <Dialogo abierto={accion !== null} alCerrar={cerrar} titulo={titulo} bloqueado={enviando}>
        {accion?.tipo === 'preparar' && <FormPreparacion producto={accion.producto} alTerminar={cerrar} alCambiarEnvio={setEnviando} />}
        {accion?.tipo === 'compra' && <FormCompra insumo={accion.insumo} alTerminar={cerrar} alCambiarEnvio={setEnviando} />}
        {accion?.tipo === 'ajuste' && esEncargado && <FormAjuste insumo={accion.insumo} alTerminar={cerrar} alCambiarEnvio={setEnviando} />}
        {accion?.tipo === 'historial' && <Historial insumo={accion.insumo} />}
      </Dialogo>
    </div>
  )
}
