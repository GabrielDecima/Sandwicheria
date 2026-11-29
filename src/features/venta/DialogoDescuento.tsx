import { useId, useState } from 'react'
import { validarCupon } from '../../api/ventas'
import type { DescuentoPedido } from '../../domain/pedido'
import { mensajeError } from '../../lib/errores'
import { Boton } from '../../ui/Boton'
import { CampoNumero } from '../../ui/CampoNumero'
import { Dialogo } from '../../ui/Dialogo'

type Props = {
  abierto: boolean
  descuento: DescuentoPedido
  alAplicar: (d: Exclude<DescuentoPedido, null>) => void
  alQuitar: () => void
  alCerrar: () => void
}

export function DialogoDescuento({ abierto, descuento, alAplicar, alQuitar, alCerrar }: Props) {
  return (
    <Dialogo abierto={abierto} alCerrar={alCerrar} titulo="Descuento">
      <Contenido descuento={descuento} alAplicar={alAplicar} alQuitar={alQuitar} />
    </Dialogo>
  )
}

const claseInput =
  'min-h-[56px] w-full rounded-xl border-2 border-panel px-3 text-xl font-bold focus:border-marca focus:outline-none'

function Pestana({ activa, onClick, children }: { activa: boolean; onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={activa}
      onClick={onClick}
      className={`min-h-[56px] flex-1 rounded-xl text-xl font-extrabold transition focus-visible:outline-4 focus-visible:outline-miga ${
        activa ? 'bg-marca text-white' : 'bg-panel text-marca-oscuro'
      }`}
    >
      {children}
    </button>
  )
}

function Contenido({ descuento, alAplicar, alQuitar }: Omit<Props, 'abierto' | 'alCerrar'>) {
  const [pestana, setPestana] = useState<'cupon' | 'excepcional'>(descuento?.tipo === 'excepcional' ? 'excepcional' : 'cupon')

  return (
    <div className="flex flex-col gap-4">
      <div role="tablist" aria-label="Tipo de descuento" className="flex gap-2">
        <Pestana activa={pestana === 'cupon'} onClick={() => setPestana('cupon')}>
          Cupón
        </Pestana>
        <Pestana activa={pestana === 'excepcional'} onClick={() => setPestana('excepcional')}>
          Excepcional
        </Pestana>
      </div>
      <div role="tabpanel">{pestana === 'cupon' ? <Cupon alAplicar={alAplicar} /> : <Excepcional alAplicar={alAplicar} />}</div>
      {descuento && (
        <Boton variante="peligro" onClick={alQuitar}>
          Quitar descuento
        </Boton>
      )}
    </div>
  )
}

function Cupon({ alAplicar }: { alAplicar: Props['alAplicar'] }) {
  const id = useId()
  const [codigo, setCodigo] = useState('')
  const [validando, setValidando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function aplicar() {
    setValidando(true)
    setError(null)
    try {
      const c = await validarCupon(codigo.trim())
      alAplicar({ tipo: 'cupon', codigo: c.codigo, modo: c.modo, valor: c.valor })
    } catch (e) {
      setError(mensajeError(e))
    } finally {
      setValidando(false)
    }
  }

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        if (codigo.trim() && !validando) void aplicar()
      }}
    >
      <label htmlFor={id} className="font-bold text-marca-oscuro">
        Código del cupón
      </label>
      <input
        id={id}
        value={codigo}
        autoCapitalize="characters"
        autoComplete="off"
        onChange={(e) => setCodigo(e.target.value.toUpperCase())}
        className={`${claseInput} uppercase`}
      />
      {error && (
        <p role="alert" className="rounded-xl bg-peligro/10 p-3 text-lg font-bold text-peligro">
          {error}
        </p>
      )}
      <Boton type="submit" tamano="grande" disabled={!codigo.trim() || validando}>
        {validando ? 'Validando…' : 'Aplicar cupón'}
      </Boton>
    </form>
  )
}

function Excepcional({ alAplicar }: { alAplicar: Props['alAplicar'] }) {
  const idMotivo = useId()
  const [modo, setModo] = useState<'porcentaje' | 'monto'>('porcentaje')
  const [valor, setValor] = useState<number | null>(null)
  const [motivo, setMotivo] = useState('')
  const valorOk = valor !== null && valor > 0 && (modo === 'monto' || valor <= 100)
  const valido = valorOk && motivo.trim() !== ''
  const modoBoton = (m: typeof modo, texto: string) => (
    <button
      type="button"
      aria-pressed={modo === m}
      onClick={() => setModo(m)}
      className={`min-h-[48px] flex-1 rounded-xl text-lg font-extrabold transition focus-visible:outline-4 focus-visible:outline-miga ${
        modo === m ? 'bg-marca-oscuro text-white' : 'border-2 border-marca-oscuro bg-white text-marca-oscuro'
      }`}
    >
      {texto}
    </button>
  )

  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-2">
        {modoBoton('porcentaje', 'En porcentaje')}
        {modoBoton('monto', 'En pesos')}
      </div>
      <CampoNumero etiqueta="Valor" sufijo={modo === 'porcentaje' ? '%' : 'pesos'} valor={valor} alCambiar={setValor} />
      {valor !== null && !valorOk && (
        <p className="text-base font-bold text-peligro">
          {modo === 'porcentaje' ? 'El porcentaje tiene que ser mayor a 0 y hasta 100.' : 'El monto tiene que ser mayor a 0.'}
        </p>
      )}
      <label htmlFor={idMotivo} className="font-bold text-marca-oscuro">
        Motivo
      </label>
      <input
        id={idMotivo}
        value={motivo}
        placeholder="Ej.: error en el pedido"
        onChange={(e) => setMotivo(e.target.value)}
        className={claseInput}
      />
      <Boton
        tamano="grande"
        disabled={!valido}
        onClick={() => {
          if (valido) alAplicar({ tipo: 'excepcional', modo, valor, motivo: motivo.trim() })
        }}
      >
        Aplicar descuento
      </Boton>
    </div>
  )
}
