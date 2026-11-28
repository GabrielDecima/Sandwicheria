import { formatearPesos, redondear2 } from './dinero'
test('formatea sin decimales si es entero', () => {
  expect(formatearPesos(1500)).toBe('$ 1.500')
  expect(formatearPesos(0)).toBe('$ 0')
  expect(formatearPesos(1234567)).toBe('$ 1.234.567')
})
test('muestra decimales solo si existen', () => {
  expect(formatearPesos(1500.5)).toBe('$ 1.500,50')
})
test('negativos', () => { expect(formatearPesos(-200)).toBe('-$ 200') })
test('redondear2 redondea medio hacia arriba', () => {
  expect(redondear2(10.005)).toBe(10.01)
  expect(redondear2(3.333333)).toBe(3.33)
})
