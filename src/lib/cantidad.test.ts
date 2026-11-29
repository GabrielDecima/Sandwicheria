import { formatearCantidad } from './cantidad'

test('formatea gramos con separador de miles argentino', () => {
  expect(formatearCantidad(1500, 'g')).toBe('1.500 g')
  expect(formatearCantidad(200, 'g')).toBe('200 g')
  expect(formatearCantidad(1234567, 'g')).toBe('1.234.567 g')
})
test('unidades y ml', () => {
  expect(formatearCantidad(12, 'unidad')).toBe('12 u')
  expect(formatearCantidad(2500, 'ml')).toBe('2.500 ml')
})
test('decimales con coma y negativos', () => {
  expect(formatearCantidad(1.5, 'unidad')).toBe('1,5 u')
  expect(formatearCantidad(-20, 'g')).toBe('-20 g')
})
