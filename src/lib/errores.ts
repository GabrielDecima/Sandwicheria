const TEXTOS: Record<string, string> = {
  NO_AUTORIZADO: 'No tenés permiso para hacer esto. Pedile ayuda al encargado.',
  CAJA_YA_ABIERTA: 'La caja ya está abierta. Actualizá la pantalla para verla.',
  SIN_CAJA_ABIERTA: 'No hay una caja abierta. Abrí la caja para empezar a vender.',
  CAJA_NO_ABIERTA: 'La caja no está abierta. Abrila para poder cobrar.',
  PEDIDO_VACIO: 'El pedido está vacío. Agregá al menos un producto.',
  PRODUCTO_INACTIVO: 'Un producto del pedido ya no está disponible. Sacalo y probá de nuevo.',
  MOD_INVALIDA: 'Una modificación del pedido no es válida. Revisá los extras y los ingredientes.',
  TOTAL_CAMBIO: 'Los precios cambiaron mientras armabas el pedido. Revisá el pedido y confirmá de nuevo.',
  CUPON_INVALIDO: 'El cupón no existe o no se puede usar. Revisá el código.',
  CUPON_VENCIDO: 'El cupón está vencido.',
  MOTIVO_REQUERIDO: 'Escribí el motivo para continuar.',
  PAGO_INSUFICIENTE: 'El pago no alcanza para cubrir el total. Revisá los montos.',
  SIN_PREPARADOS: 'No hay preparados suficientes para este pedido. Prepará más en Stock o sacalos del pedido.',
  PRODUCTO_NO_DE_ANTEMANO: 'Este producto no se puede vender por adelantado.',
  CANTIDAD_INVALIDA: 'La cantidad no es válida. Revisá el número.',
  VENTA_ANULADA: 'Esta venta ya fue anulada.',
  COMBO_INVALIDO: 'El combo no está bien armado. Revisá las opciones elegidas.',
  MEDIO_PAGO_INVALIDO: 'El medio de pago no es válido. Elegí otro.',
  DESCUENTO_INVALIDO: 'El descuento no es válido. Revisá el monto.',
  VENTA_NO_ENCONTRADA: 'No encontramos la venta. Volvé a la lista y probá de nuevo.',
  USUARIO_INVALIDO: 'El usuario no es válido. Usá solo letras y números, sin espacios.',
  PASSWORD_CORTA: 'La contraseña es muy corta. Usá una más larga.',
  USUARIO_EXISTE: 'Ese usuario ya existe. Elegí otro nombre.',
  ULTIMO_ENCARGADO: 'No se puede desactivar al último encargado activo. Primero creá o activá a otro.',
  NO_DESACTIVAR_PROPIO: 'No podés desactivar tu propio usuario.',
  ERROR_USUARIO: 'No pudimos guardar el usuario. Revisá los datos y probá de nuevo.',
  NOMBRE_REQUERIDO: 'Escribí un nombre para continuar.',
  PRODUCTO_NO_ENCONTRADO: 'No encontramos el producto. Actualizá la lista y probá de nuevo.',
  // Errores de Postgres al guardar en admin (se buscan como texto dentro del mensaje).
  'duplicate key value': 'Ya existe uno con ese nombre o código. Elegí otro.',
  'violates check constraint': 'Algún valor no es válido. Revisá los números ingresados.',
}

const SIN_CONEXION = 'Sin conexión. Revisá internet y probá de nuevo.'
const SESION_VENCIDA = 'Tu sesión venció. Volvé a ingresar.'
const GENERICO = 'Ocurrió un error. Probá de nuevo.'
export const LOGIN_INCORRECTO = 'Usuario o contraseña incorrectos'

function textoDe(e: unknown): string {
  if (typeof e === 'string') return e
  if (e && typeof e === 'object') {
    const o = e as { message?: unknown; error?: unknown }
    if (typeof o.message === 'string') return o.message
    if (typeof o.error === 'string') return o.error
  }
  return ''
}

export function mensajeError(e: unknown): string {
  if (e instanceof TypeError) return SIN_CONEXION
  const texto = textoDe(e)
  const codigo = Object.keys(TEXTOS).find((c) => texto.includes(c))
  if (codigo) return TEXTOS[codigo]
  if (/jwt expired|invalid jwt/i.test(texto)) return SESION_VENCIDA
  if (/invalid login credentials/i.test(texto)) return LOGIN_INCORRECTO
  if (/failed to fetch|networkerror|fetch failed/i.test(texto)) return SIN_CONEXION
  return GENERICO
}

/** ¿El error trae este código de negocio? (mismo criterio que `mensajeError`: el código aparece en el texto). */
export function esError(e: unknown, codigo: string): boolean {
  return textoDe(e).includes(codigo)
}
