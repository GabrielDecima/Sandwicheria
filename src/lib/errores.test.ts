import { esError, mensajeError } from './errores'

const CODIGOS = [
  'NO_AUTORIZADO', 'CAJA_YA_ABIERTA', 'SIN_CAJA_ABIERTA', 'CAJA_NO_ABIERTA', 'PEDIDO_VACIO',
  'PRODUCTO_INACTIVO', 'MOD_INVALIDA', 'TOTAL_CAMBIO', 'CUPON_INVALIDO', 'CUPON_VENCIDO',
  'MOTIVO_REQUERIDO', 'PAGO_INSUFICIENTE', 'PRODUCTO_NO_DE_ANTEMANO', 'CANTIDAD_INVALIDA',
  'VENTA_ANULADA', 'COMBO_INVALIDO', 'MEDIO_PAGO_INVALIDO', 'DESCUENTO_INVALIDO',
  'VENTA_NO_ENCONTRADA', 'USUARIO_INVALIDO', 'PASSWORD_CORTA', 'USUARIO_EXISTE',
]
const GENERICO = 'Ocurrió un error. Probá de nuevo.'

describe('mensajeError', () => {
  it('TOTAL_CAMBIO habla de precios', () => {
    expect(mensajeError(new Error('TOTAL_CAMBIO'))).toMatch(/precio/i)
  })
  it.each(CODIGOS)('traduce %s', (c) => {
    const m = mensajeError(new Error(c))
    expect(m).not.toBe(GENERICO)
    expect(m).not.toContain(c)
  })
  it('encuentra el código dentro de un mensaje más largo', () => {
    expect(mensajeError({ message: 'P0001: CUPON_VENCIDO' })).toBe(mensajeError(new Error('CUPON_VENCIDO')))
  })
  it('acepta cuerpos de Edge Function { error }', () => {
    expect(mensajeError({ error: 'USUARIO_EXISTE' })).toBe(mensajeError(new Error('USUARIO_EXISTE')))
  })
  it('errores de red', () => {
    expect(mensajeError(new TypeError('Failed to fetch'))).toMatch(/conexión/i)
  })
  it('JWT vencido', () => {
    expect(mensajeError({ message: 'JWT expired' })).toBe('Tu sesión venció. Volvé a ingresar.')
  })
  it('credenciales malas', () => {
    expect(mensajeError({ message: 'Invalid login credentials' })).toBe('Usuario o contraseña incorrectos')
  })
  it('desconocido', () => {
    expect(mensajeError(new Error('algo raro'))).toBe(GENERICO)
    expect(mensajeError(null)).toBe(GENERICO)
    expect(mensajeError(42)).toBe(GENERICO)
  })
})

describe('esError', () => {
  it('reconoce el código dentro del mensaje', () => {
    expect(esError({ message: 'P0001: TOTAL_CAMBIO' }, 'TOTAL_CAMBIO')).toBe(true)
    expect(esError(new Error('SIN_CAJA_ABIERTA'), 'TOTAL_CAMBIO')).toBe(false)
    expect(esError(null, 'TOTAL_CAMBIO')).toBe(false)
  })
})
