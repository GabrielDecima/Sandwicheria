import { useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { CATALOGO_KEY, obtenerCatalogo, useCatalogo } from '../../api/catalogo'
import { CAJA_ACTUAL_KEY } from '../../api/caja'
import { registrarVenta, validarCupon } from '../../api/ventas'
import {
  actualizarProductos, agregarProducto, alcanzanPreparados, alternarQuitar, aplicarDescuento, aPayloadVenta, calcularTotales,
  cambiarCantidad, cambiarExtra, eliminarLinea, pedidoVacio, preparadosRestantes, type DescuentoPedido, type Pedido,
} from '../../domain/pedido'
import { formatearPesos } from '../../lib/dinero'
import { esError, mensajeError } from '../../lib/errores'
import { nuevoUuid } from '../../lib/uuid'
import { Check } from 'lucide-react'
import { Boton } from '../../ui/Boton'
import { DialogoCobro, type DatosCobro, type ErrorCobro } from './DialogoCobro'
import { DialogoDescuento } from './DialogoDescuento'
import { EditorLinea } from './EditorLinea'
import { GrillaProductos } from './GrillaProductos'
import { PanelPedido } from './PanelPedido'
import { guardarPedido, leerPedidoGuardado } from './pedidoGuardado'

type Dialogo = 'descuento' | 'cobro' | null

export function PantallaVenta() {
  const qc = useQueryClient()
  const catalogo = useCatalogo()
  const [guardado] = useState(leerPedidoGuardado)
  const [pedido, setPedido] = useState<Pedido>(guardado.pedido)
  const [lineaEditada, setLineaEditada] = useState<string | null>(null)
  const [dialogo, setDialogo] = useState<Dialogo>(null)
  const [enviando, setEnviando] = useState(false)
  const [errorCobro, setErrorCobro] = useState<ErrorCobro>(null)
  const [ventaOk, setVentaOk] = useState<number | null>(null)
  // Si el pedido cambió mientras se cobraba, se avisa qué se cobró y el pedido queda para revisar.
  const [avisoVenta, setAvisoVenta] = useState<string | null>(null)
  const [hojaAbierta, setHojaAbierta] = useState(false)
  // Candado síncrono contra el doble toque: el estado `enviando` tarda un render en deshabilitar el botón.
  const enviandoRef = useRef(false)
  // client_uuid del último intento fallido y el pedido exacto que se mandó: si el pedido no cambió, se reutiliza.
  // Se guarda junto al pedido, así un reintento después de recargar usa el mismo uuid (no duplica la venta).
  const intentoRef = useRef<{ pedido: Pedido; uuid: string } | null>(
    guardado.uuidIntento ? { pedido: guardado.pedido, uuid: guardado.uuidIntento } : null,
  )
  const uuidVigente = (p: Pedido) => (intentoRef.current?.pedido === p ? intentoRef.current.uuid : null)

  // Pedido vigente para leer después de un await (el de la closure es el del momento del toque).
  const pedidoActual = useRef(pedido)
  useEffect(() => {
    pedidoActual.current = pedido
  }, [pedido])

  // Cualquier cambio del pedido descarta el uuid del intento anterior (deja de coincidir la referencia).
  useEffect(() => guardarPedido(pedido, uuidVigente(pedido)), [pedido])

  useEffect(() => {
    if (ventaOk === null) return
    const t = setTimeout(() => setVentaOk(null), 2000)
    return () => clearTimeout(t)
  }, [ventaOk])

  const totales = calcularTotales(pedido)
  const linea = pedido.lineas.find((l) => l.key === lineaEditada) ?? null
  const cantidadItems = pedido.lineas.reduce((acc, l) => acc + l.cantidad, 0)

  /** Tras TOTAL_CAMBIO: trae el catálogo nuevo, cambia los productos de las líneas y revalida el cupón. */
  async function refrescarPrecios(enviado: Pedido, mensaje: string) {
    try {
      const cat = await qc.fetchQuery({ queryKey: CATALOGO_KEY, queryFn: obtenerCatalogo, staleTime: 0 })
      let descuento: DescuentoPedido = enviado.descuento
      if (descuento?.tipo === 'cupon') {
        try {
          const c = await validarCupon(descuento.codigo)
          descuento = { ...descuento, modo: c.modo, valor: c.valor }
        } catch (e) {
          descuento = null
          setErrorCobro({ mensaje: `${mensaje} ${mensajeError(e)} Sacamos el cupón del pedido.`, sinCaja: false })
        }
      }
      setPedido((p) => {
        const base = actualizarProductos(p, cat.productos)
        // Si el descuento cambió mientras tanto, manda el cambio del cajero.
        return p.descuento === enviado.descuento ? aplicarDescuento(base, descuento) : base
      })
    } catch (e) {
      setErrorCobro({ mensaje: mensajeError(e), sinCaja: false })
    }
  }

  async function confirmar(datos: DatosCobro) {
    if (enviandoRef.current) return
    enviandoRef.current = true
    setEnviando(true)
    setErrorCobro(null)
    const enviado = pedido
    const uuid = uuidVigente(enviado) ?? nuevoUuid()
    intentoRef.current = { pedido: enviado, uuid }
    // Antes de mandar: si la respuesta se pierde y se recarga, el reintento reutiliza este uuid.
    guardarPedido(enviado, uuid)
    try {
      const venta = await registrarVenta(aPayloadVenta(enviado, { clientUuid: uuid, ...datos }))
      intentoRef.current = null
      // Se vacía solo lo que se mandó: si el pedido cambió durante el envío, queda para revisar.
      const cambio = pedidoActual.current !== enviado
      setPedido((p) => (p === enviado ? pedidoVacio() : p))
      setDialogo(null)
      setHojaAbierta(false)
      if (cambio) {
        setAvisoVenta(
          `Venta #${venta.numero} registrada por ${formatearPesos(venta.total)}. El pedido cambió mientras se cobraba: revisalo y sacá lo que ya se cobró antes de cobrar de nuevo.`,
        )
      } else setVentaOk(venta.numero)
      // Los preparados vienen con el catálogo: la venta pudo haberlos descontado.
      void qc.invalidateQueries({ queryKey: CATALOGO_KEY })
    } catch (e) {
      const mensaje = mensajeError(e)
      setErrorCobro({ mensaje, sinCaja: esError(e, 'SIN_CAJA_ABIERTA') })
      if (esError(e, 'TOTAL_CAMBIO')) await refrescarPrecios(enviado, mensaje)
      // Otra caja pudo vender los preparados: se traen los disponibles actuales.
      if (esError(e, 'SIN_PREPARADOS')) void qc.invalidateQueries({ queryKey: CATALOGO_KEY })
    } finally {
      enviandoRef.current = false
      setEnviando(false)
    }
  }

  function abrirCobro() {
    setErrorCobro(null)
    setDialogo('cobro')
  }

  if (catalogo.isLoading) return <p className="text-xl">Cargando productos…</p>
  // Solo sin datos se reemplaza la pantalla: un refresco fallido (con datos viejos) se avisa sin cortar la venta.
  if (!catalogo.data)
    return (
      <div className="flex flex-col items-start gap-3">
        <p role="alert" className="rounded-lg border border-peligro/30 bg-peligro-suave p-3 text-xl font-medium text-peligro">
          {mensajeError(catalogo.error)}
        </p>
        <Boton onClick={() => void catalogo.refetch()}>Reintentar</Boton>
      </div>
    )

  const { categorias, productos, mediosPago, preparados } = catalogo.data
  const restantes = preparadosRestantes(preparados, pedido)

  return (
    <div className="grid grid-cols-1 gap-4 pb-28 lg:grid-cols-3 lg:items-start lg:pb-0">
      {(avisoVenta || catalogo.isError) && (
        <div className="flex flex-col gap-2 lg:col-span-3">
          {avisoVenta && (
            <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-miga/60 bg-miga-suave p-3 text-lg font-medium text-amber-950">
              <span>{avisoVenta}</span>
              <Boton variante="secundario" onClick={() => setAvisoVenta(null)}>
                Entendido
              </Boton>
            </div>
          )}
          {catalogo.isError && (
            <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-peligro/30 bg-peligro-suave p-3 text-lg font-medium text-peligro">
              <span>No pudimos actualizar los productos. {mensajeError(catalogo.error)}</span>
              <Boton variante="secundario" onClick={() => void catalogo.refetch()}>
                Reintentar
              </Boton>
            </div>
          )}
        </div>
      )}
      <div className="min-w-0 lg:col-span-2">
        <GrillaProductos
          categorias={categorias}
          productos={productos}
          preparados={restantes}
          alElegir={(p) => setPedido((actual) => (alcanzanPreparados(p, preparadosRestantes(preparados, actual)) ? agregarProducto(actual, p) : actual))}
        />
      </div>

      {/* En pantallas chicas el pedido es una hoja inferior que se abre desde la barra. */}
      {hojaAbierta && (
        <div aria-hidden="true" className="fixed inset-0 z-20 bg-tinta/50 lg:hidden" onClick={() => setHojaAbierta(false)} />
      )}
      <aside
        className={`${
          hojaAbierta ? 'fixed inset-x-0 bottom-0 z-30 max-h-[88vh] overflow-y-auto rounded-t-2xl bg-panel p-3 shadow-2xl' : 'hidden'
        } lg:sticky lg:top-[96px] lg:z-auto lg:block lg:max-h-none lg:overflow-visible lg:rounded-none lg:bg-transparent lg:p-0 lg:shadow-none`}
      >
        <div className="mb-2 flex justify-center lg:hidden">
          <Boton variante="secundario" onClick={() => setHojaAbierta(false)}>
            Ocultar pedido
          </Boton>
        </div>
        <PanelPedido
          pedido={pedido}
          alTocarLinea={setLineaEditada}
          alAbrirDescuento={() => setDialogo('descuento')}
          alCobrar={abrirCobro}
        />
      </aside>

      {!hojaAbierta && (
        <button
          type="button"
          onClick={() => setHojaAbierta(true)}
          className="fixed inset-x-3 bottom-[calc(var(--alto-nav,80px)+12px)] z-20 flex min-h-[72px] items-center justify-between gap-3 rounded-xl bg-marca px-5 text-white shadow-xl transition-colors active:bg-marca-oscuro lg:hidden"
        >
          <span className="flex items-center gap-2 text-xl font-semibold">
            Ver pedido{cantidadItems > 0 && <span className="rounded-md bg-white/20 px-2 text-lg tabular-nums">{cantidadItems}</span>}
          </span>
          <span className="text-3xl font-semibold tracking-tight tabular-nums">{formatearPesos(totales.total)}</span>
        </button>
      )}

      <EditorLinea
        linea={linea}
        alCerrar={() => setLineaEditada(null)}
        puedeSumar={!linea || alcanzanPreparados(linea.producto, restantes)}
        alCambiarCantidad={(n) =>
          linea &&
          setPedido((p) => {
            const actual = p.lineas.find((l) => l.key === linea.key)
            const nueva = Math.max(1, Math.trunc(n))
            const suma = nueva - (actual?.cantidad ?? 0)
            if (suma > 0 && !alcanzanPreparados(linea.producto, preparadosRestantes(preparados, p), suma)) return p
            return cambiarCantidad(p, linea.key, nueva)
          })
        }
        alAlternarQuitar={(prod, insumo) => linea && setPedido((p) => alternarQuitar(p, linea.key, prod, insumo))}
        alCambiarExtra={(prod, extra, n) => linea && setPedido((p) => cambiarExtra(p, linea.key, prod, extra, Math.trunc(n)))}
        alEliminar={() => {
          if (linea) setPedido((p) => eliminarLinea(p, linea.key))
          setLineaEditada(null)
        }}
      />
      <DialogoDescuento
        abierto={dialogo === 'descuento'}
        descuento={pedido.descuento}
        alAplicar={(d) => {
          setPedido((p) => aplicarDescuento(p, d))
          setDialogo(null)
        }}
        alQuitar={() => {
          setPedido((p) => aplicarDescuento(p, null))
          setDialogo(null)
        }}
        alCerrar={() => setDialogo(null)}
      />
      <DialogoCobro
        abierto={dialogo === 'cobro'}
        total={totales.total}
        mediosPago={mediosPago}
        enviando={enviando}
        error={errorCobro}
        alConfirmar={(d) => void confirmar(d)}
        // Al no haber caja, la página de caja muestra la apertura; el pedido queda guardado.
        alIrAAbrirCaja={() => void qc.invalidateQueries({ queryKey: CAJA_ACTUAL_KEY })}
        alCerrar={() => setDialogo(null)}
      />

      {ventaOk !== null && (
        <div
          role="status"
          className="fixed inset-x-0 top-6 z-50 mx-auto flex w-fit items-center gap-4 rounded-xl border border-exito/30 bg-white py-4 pr-8 pl-5 text-2xl font-semibold text-tinta shadow-2xl"
        >
          <span aria-hidden="true" className="inline-flex size-11 items-center justify-center rounded-full bg-exito text-white">
            <Check className="size-7" strokeWidth={3} />
          </span>
          Venta #{ventaOk} registrada
        </div>
      )}
    </div>
  )
}
