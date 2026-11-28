import { render, screen } from '@testing-library/react'
import { Boton } from './Boton'

test('el tamaño grande cumple el mínimo táctil', () => {
  render(<Boton tamano="grande">Jamón</Boton>)
  expect(screen.getByRole('button', { name: 'Jamón' }).className).toMatch(/min-h-\[72px\]/)
})
