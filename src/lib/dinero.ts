export function redondear2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100
}

export function formatearPesos(monto: number): string {
  const entero = Number.isInteger(monto)
  const texto = new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    minimumFractionDigits: entero ? 0 : 2,
  })
    .format(monto)
    .replace(/\u00a0/g, ' ')
  return texto
}
