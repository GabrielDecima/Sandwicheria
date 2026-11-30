import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { useCatalogo } from '../../api/catalogo'
import { anularVenta, codigoCupon, editarVenta, obtenerAuditoria, obtenerVentaDetalle, type VentaDetalle } from '../../api/ventas'
import { useSesion } from '../../auth/AuthProvider'
import {
  agregarProducto, aPayloadVenta, alternarQuitar, calcularTotales, cambiarCantidad, cambiarExtra, eliminarLinea, subtotalLinea,
  type ModPedido, type Pedido, type ProductoCatalogo,
} from '../../domain/pedido'
import { formatearPesos } from '../../lib/dinero'
import { nuevoUuid } from '../../lib/uuid'
import { Boton } from '../../ui/Boton'
import { Dialogo } from '../../ui/Dialogo'
import { useEnvio } from '../stock/useEnvio'
import { GrillaProductos } from '../venta/GrillaProductos'
import { EditorLinea } from '../venta/EditorLinea'

const fechaHora = (iso: string) =>
  new Intl.DateTimeFormat('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso))

/** Arma un Pedido editable a partir de la venta guardada. Devuelve null si algún producto ya no está en el catálogo. */
export function ventaAPedido(v: VentaDetalle, productos: ProductoCatalogo[], codigo: string | null): Pedido | null {
  const porId = new Map(productos.map((p) => [p.id, p]))
  const lineas = []
  for (const l of v.lineas) {
    const producto = porId.get(l.producto_id)
    if (!producto) return null
    const mods: ModPedido[] = l.mods.map((m) =>
      m.tipo === 'quitar'
        ? { productoId: m.producto_id, tipo: 'quitar', insumoId: m.insumo_id ?? '' }
        : { productoId: m.producto_id, tipo: 'extra', extraId: m.extra_id ?? '', cantidad: m.cantidad },
    )
    lineas.push({ key: nuevoUuid(), producto, cantidad: l.cantidad, mods })
  }
  let descuento: Pedido['descuento'] = null
  if (v.descuento_tipo === 'cupon' && codigo && v.descuento_modo && v.descuento_valor != null)
    descuento = { tipo: 'cupon', codigo, modo: v.descuento_modo, valor: v.descuento_valor }
  if (v.descuento_tipo === 'excepcional' && v.descuento_modo && v.descuento_valor != null)
    descuento = { tipo: 'excepcional', modo: v.descuento_modo, valor: v.descuento_valor, motivo: v.descuento_motivo ?? '' }
  return { lineas, descuento }
}

export function DetalleVenta() {
  const { id = '' } = useParams()
  const { perfil } = useSesion()
  const esEncargado = perfil?.rol === 'encargado'
  const qc = useQueryClient()
  const venta = useQuery({ queryKey: ['venta', id], queryFn: () => obtenerVentaDetalle(id) })
  const auditoria = useQuery({ queryKey: ['auditoria', id], queryFn: () => obtenerAuditoria(id), enabled: esEncargado })
  const catalogo = useCatalogo()
  const [edicion, setEdicion] = useState<Pedido | null>(null)
  const [medioPagoId, setMedioPagoId] = useState('')
  const [lineaAbierta, setLineaAbierta] = useState<string | null>(null)
  const [agregando, setAgregando] = useState(false)
  const [anulando, setAnulando] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [errorEdicion, setErrorEdicion] = useState<string | null>(null)
  const { enviando, error, enviar } = useEnvio()

  const refrescar = () => {
    void qc.invalidateQueries({ queryKey: ['venta', id] })
    void qc.invalidateQueries({ queryKey: ['auditoria', id] })
    void qc.invalidateQueries({ queryKey: ['ventas'] })
  }

  if (venta.isLoading) return <p className="text-xl">Cargando…</p>
  if (!venta.data) return <p role="alert" className="text-xl font-semibold text-peligro">No pudimos cargar la venta. Probá de nuevo.</p>
  const v = venta.data
  const editable = esEncargado && v.estado === 'registrada'
  const totalNuevo = edicion ? calcularTotales(edicion).total : v.total

  async function empezarEdicion() {
    setErrorEdicion(null)
    const codigo = v.cupon_id ? await codigoCupon(v.cupon_id).catch(() => null) : null
    const pedido = ventaAPedido(v, catalogo.data?.productos ?? [], codigo)
    if (!pedido) return setErrorEdicion('Un producto de esta venta ya no está activo. Activalo en Admin para poder editarla.')
    setMedioPagoId(v.medio_pago_id)
    setEdicion(pedido)
  }

  function guardarEdicion() {
    if (!edicion) return
    const medio = catalogo.data?.mediosPago.find((m) => m.id === medioPagoId)
    // El "paga con" original solo vale si el medio sigue siendo efectivo y alcanza para el total nuevo.
    const pagaCon = medio?.esEfectivo && v.paga_con != null && v.paga_con >= totalNuevo ? v.paga_con : null
    // Sin clave `cliente`: la venta conserva el cliente que tenía.
    const payload = aPayloadVenta(edicion, { clientUuid: v.client_uuid, medioPagoId, pagaCon })
    void enviar(() => editarVenta(v.id, payload), () => { setEdicion(null); refrescar() })
  }

  const linea = edicion?.lineas.find((l) => l.key === lineaAbierta) ?? null

  return (
    <section className="flex flex-col gap-4">
      <Link to="/ventas" className="text-lg font-semibold text-marca underline">← Volver a ventas</Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-semibold tracking-tight text-tinta">Venta #{v.numero}</h1>
        {v.estado === 'anulada' && <span className="rounded-lg bg-peligro px-2 text-xl font-semibold text-white">Anulada</span>}
        {v.editada && <span className="rounded-lg bg-miga px-2 text-xl font-semibold">Editada</span>}
      </div>
      <p className="text-xl">{fechaHora(v.creado_en)} · {v.medio_pago_nombre}{v.cliente_nombre ? ` · ${v.cliente_nombre}` : ''}</p>
      {v.motivo_anulacion && <p className="text-xl">Motivo de anulación: <strong>{v.motivo_anulacion}</strong></p>}

      {!edicion ? (
        <ul className="flex flex-col gap-2 rounded-xl bg-white p-4 shadow-sm">
          {v.lineas.map((l) => (
            <li key={l.id} className="flex flex-wrap items-baseline gap-2 text-xl">
              <span className="font-semibold">{l.cantidad} × {l.producto_nombre}</span>
              {l.mods.length > 0 && (
                <span className="text-lg text-tinta">
                  {l.mods.map((m) => (m.tipo === 'quitar' ? `sin ${m.insumo_nombre}` : `+${m.cantidad} ${m.extra_nombre}`)).join(', ')}
                </span>
              )}
              <span className="ml-auto text-2xl font-semibold">{formatearPesos(l.subtotal)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex flex-col gap-3 rounded-xl bg-white p-4 shadow-sm">
          <p className="text-lg text-tinta">Tocá una línea para cambiar cantidad, ingredientes o extras.</p>
          {edicion.lineas.map((l) => (
            <button key={l.key} type="button" onClick={() => setLineaAbierta(l.key)}
              className="flex min-h-[56px] items-center gap-2 rounded-xl bg-panel px-3 text-left text-xl">
              <span className="font-semibold">{l.cantidad} × {l.producto.nombre}</span>
              <span className="ml-auto text-2xl font-semibold">{formatearPesos(subtotalLinea(l))}</span>
            </button>
          ))}
          <div className="flex flex-wrap gap-3">
            <Boton variante="secundario" onClick={() => setAgregando(true)}>+ Agregar producto</Boton>
            {edicion.descuento && (
              <Boton variante="secundario" onClick={() => setEdicion({ ...edicion, descuento: null })}>Quitar descuento</Boton>
            )}
          </div>
          <label className="flex flex-col gap-1 font-semibold text-tinta">
            Medio de pago
            <select value={medioPagoId} onChange={(e) => setMedioPagoId(e.target.value)} className="min-h-[48px] rounded-lg border border-borde bg-white px-3 shadow-sm text-xl">
              {(catalogo.data?.mediosPago ?? []).map((m) => <option key={m.id} value={m.id}>{m.nombre}</option>)}
            </select>
          </label>
        </div>
      )}

      <div className="flex flex-col items-end gap-1 text-xl">
        {edicion && edicion.descuento && <span>Descuento: -{formatearPesos(calcularTotales(edicion).descuento)}</span>}
        {v.descuento_monto > 0 && !edicion && <span>Descuento {v.descuento_tipo === 'cupon' ? '(cupón)' : `(excepcional: ${v.descuento_motivo})`}: -{formatearPesos(v.descuento_monto)}</span>}
        <span className="text-5xl font-semibold text-marca">{formatearPesos(edicion ? totalNuevo : v.total)}</span>
        {edicion && totalNuevo !== v.total && (
          <span role="status" className="rounded-lg bg-miga px-3 py-1 font-semibold">
            Se recalcula con los precios actuales (antes {formatearPesos(v.total)})
          </span>
        )}
      </div>

      {(errorEdicion || (error && !anulando)) && <p role="alert" className="text-xl font-semibold text-peligro">{errorEdicion ?? error}</p>}

      {editable && !edicion && (
        <div className="flex flex-wrap gap-3">
          <Boton tamano="grande" onClick={() => void empezarEdicion()} disabled={!catalogo.data}>Editar</Boton>
          <Boton tamano="grande" variante="peligro" onClick={() => { setMotivo(''); setAnulando(true) }}>Anular</Boton>
        </div>
      )}
      {edicion && (
        <div className="flex flex-wrap gap-3">
          <Boton tamano="grande" variante="exito" disabled={enviando || edicion.lineas.length === 0} onClick={guardarEdicion}>
            {enviando ? 'Guardando…' : 'Guardar cambios'}
          </Boton>
          <Boton tamano="grande" variante="secundario" disabled={enviando} onClick={() => setEdicion(null)}>Cancelar</Boton>
        </div>
      )}

      <EditorLinea
        linea={linea}
        alCerrar={() => setLineaAbierta(null)}
        alCambiarCantidad={(c) => edicion && lineaAbierta && setEdicion(cambiarCantidad(edicion, lineaAbierta, c))}
        alAlternarQuitar={(pid, iid) => edicion && lineaAbierta && setEdicion(alternarQuitar(edicion, lineaAbierta, pid, iid))}
        alCambiarExtra={(pid, eid, c) => edicion && lineaAbierta && setEdicion(cambiarExtra(edicion, lineaAbierta, pid, eid, c))}
        alEliminar={() => { if (edicion && lineaAbierta) setEdicion(eliminarLinea(edicion, lineaAbierta)); setLineaAbierta(null) }}
      />

      <Dialogo abierto={agregando && edicion !== null} alCerrar={() => setAgregando(false)} titulo="Agregar producto">
        <GrillaProductos
          categorias={catalogo.data?.categorias ?? []}
          productos={catalogo.data?.productos ?? []}
          preparados={catalogo.data?.preparados ?? {}}
          alElegir={(p) => { if (edicion) setEdicion(agregarProducto(edicion, p)); setAgregando(false) }}
        />
      </Dialogo>

      <Dialogo abierto={anulando} alCerrar={() => setAnulando(false)} titulo={`Anular venta #${v.numero}`} bloqueado={enviando}>
        <form className="flex flex-col gap-4" onSubmit={(e) => {
          e.preventDefault()
          if (!motivo.trim()) return
          void enviar(() => anularVenta(v.id, motivo.trim()), () => { setAnulando(false); refrescar() })
        }}>
          <label className="flex flex-col gap-1 font-semibold text-tinta">
            Motivo (obligatorio)
            <textarea value={motivo} onChange={(e) => setMotivo(e.target.value)} rows={3} className="rounded-lg border border-borde bg-white p-3 shadow-sm text-xl" />
          </label>
          {error && <p role="alert" className="text-lg font-semibold text-peligro">{error}</p>}
          <Boton type="submit" tamano="grande" variante="peligro" disabled={enviando || !motivo.trim()}>Confirmar anulación</Boton>
        </form>
      </Dialogo>

      {esEncargado && (auditoria.data?.length ?? 0) > 0 && (
        <section aria-label="Auditoría" className="flex flex-col gap-2 rounded-xl bg-panel p-4">
          <h2 className="text-xl font-semibold text-tinta">Historial de cambios</h2>
          {auditoria.data!.map((a) => (
            <p key={a.id} className="text-lg">
              {fechaHora(a.creadoEn)} — {a.accion === 'anular' ? 'Anulada' : 'Editada'}
              {a.accion === 'editar' && typeof a.antes === 'object' && a.antes && 'total' in a.antes
                ? ` (total antes ${formatearPesos(Number((a.antes as { total: unknown }).total))})` : ''}
            </p>
          ))}
        </section>
      )}
    </section>
  )
}
