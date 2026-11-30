import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { EditorProducto, productoVacio, validarProducto } from './EditorProducto'
import type { ProductoEdicion } from '../../api/admin'

const insumos = [
  { id: 'pan', nombre: 'Pan francés', unidad: 'unidad' as const },
  { id: 'jam', nombre: 'Jamón', unidad: 'g' as const },
  { id: 'que', nombre: 'Queso', unidad: 'g' as const },
  { id: 'tom', nombre: 'Tomate', unidad: 'g' as const },
]
const productos = [
  { id: 'jyq', nombre: 'Jamón y queso', tipo: 'simple' as const },
  { id: 'gas', nombre: 'Gaseosa', tipo: 'simple' as const },
  { id: 'cmb', nombre: 'Combo almuerzo', tipo: 'combo' as const },
]

function montar(alGuardar = vi.fn(), inicial: ProductoEdicion = productoVacio()) {
  render(<EditorProducto inicial={inicial} categorias={[]} insumos={insumos} extras={[]} productos={productos} alGuardar={alGuardar} />)
  return alGuardar
}

test('crea "Jamón y queso" con su receta', async () => {
  const u = userEvent.setup()
  const alGuardar = montar()
  await u.type(screen.getByLabelText('Nombre'), 'Jamón y queso')
  const precio = screen.getByLabelText('Precio')
  await u.clear(precio)
  await u.type(precio, '3000')
  const filas: [string, string, boolean][] = [['pan', '1', false], ['jam', '150', false], ['que', '100', false], ['tom', '20', true]]
  for (const [i, [insumo, cant, removible]] of filas.entries()) {
    await u.click(screen.getByRole('button', { name: '+ Agregar ingrediente' }))
    const receta = screen.getByRole('region', { name: 'Receta' })
    await u.selectOptions(within(receta).getAllByLabelText('Insumo')[i], insumo)
    const cantidad = within(receta).getAllByLabelText('Cantidad')[i]
    await u.clear(cantidad)
    await u.type(cantidad, cant)
    if (removible) await u.click(within(receta).getAllByLabelText('Se puede sacar')[i])
  }
  await u.click(screen.getByRole('button', { name: 'Guardar producto' }))
  expect(alGuardar).toHaveBeenCalledWith(expect.objectContaining({
    nombre: 'Jamón y queso',
    precio: 3000,
    tipo: 'simple',
    receta: [
      { insumo_id: 'pan', cantidad: 1, removible: false },
      { insumo_id: 'jam', cantidad: 150, removible: false },
      { insumo_id: 'que', cantidad: 100, removible: false },
      { insumo_id: 'tom', cantidad: 20, removible: true },
    ],
  }))
})

test('tipo Combo oculta la receta y el selector no lista combos', async () => {
  const u = userEvent.setup()
  montar()
  await u.click(screen.getByRole('button', { name: 'Combo' }))
  expect(screen.queryByRole('region', { name: 'Receta' })).toBeNull()
  await u.click(screen.getByRole('button', { name: '+ Agregar producto' }))
  const opciones = within(screen.getByLabelText('Producto del combo')).getAllByRole('option').map((o) => o.textContent)
  expect(opciones).toContain('Jamón y queso')
  expect(opciones).not.toContain('Combo almuerzo')
})

test('combo sin componentes no se guarda', async () => {
  const u = userEvent.setup()
  const alGuardar = montar()
  await u.type(screen.getByLabelText('Nombre'), 'Combo')
  await u.click(screen.getByRole('button', { name: 'Combo' }))
  await u.click(screen.getByRole('button', { name: 'Guardar producto' }))
  expect(screen.getByRole('alert')).toHaveTextContent('Agregá al menos un producto al combo')
  expect(alGuardar).not.toHaveBeenCalled()
})

test('un combo no ofrece "Se prepara de antemano" y guarda de_antemano false', async () => {
  const u = userEvent.setup()
  const alGuardar = montar(vi.fn(), { ...productoVacio(), nombre: 'Combo', precio: 1000, de_antemano: true })
  expect(screen.getByLabelText('Se prepara de antemano')).toBeInTheDocument()
  await u.click(screen.getByRole('button', { name: 'Combo' }))
  expect(screen.queryByLabelText('Se prepara de antemano')).toBeNull()
  await u.click(screen.getByRole('button', { name: '+ Agregar producto' }))
  await u.selectOptions(screen.getByLabelText('Producto del combo'), 'jyq')
  await u.click(screen.getByRole('button', { name: 'Guardar producto' }))
  expect(alGuardar).toHaveBeenCalledWith(expect.objectContaining({ tipo: 'combo', de_antemano: false }))
})

test('insumo repetido en la receta y producto repetido en el combo se rechazan', () => {
  const base = { ...productoVacio(), nombre: 'X', precio: 1 }
  expect(validarProducto({ ...base, receta: [{ insumo_id: 'pan', cantidad: 1, removible: false }, { insumo_id: 'pan', cantidad: 2, removible: false }] }))
    .toMatch(/repetido en la receta/)
  expect(validarProducto({ ...base, tipo: 'combo', componentes: [{ producto_id: 'jyq', cantidad: 1 }, { producto_id: 'jyq', cantidad: 1 }] }))
    .toMatch(/repetido en el combo/)
})
