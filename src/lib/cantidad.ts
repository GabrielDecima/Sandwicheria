export type UnidadInsumo = 'g' | 'ml' | 'unidad'

const ETIQUETA: Record<UnidadInsumo, string> = { g: 'g', ml: 'ml', unidad: 'u' }

const formato = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 3, useGrouping: 'always' })

/** `1500, 'g'` -> `1.500 g`. Siempre agrupa miles (es-AR no agrupa los de 4 cifras por defecto). */
export function formatearCantidad(cantidad: number, unidad: UnidadInsumo | null): string {
  const n = formato.format(cantidad).replace('\u2212', '-')
  return unidad ? `${n} ${ETIQUETA[unidad]}` : n
}
