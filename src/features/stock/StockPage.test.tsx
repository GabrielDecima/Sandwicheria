import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import * as api from '../../api/stock'
import { StockPage } from './StockPage'
import { FormPreparacion } from './FormPreparacion'
import { FormAjuste } from './FormAjuste'

let rol: 'cajero' | 'encargado' = 'cajero'
vi.mock('../../auth/AuthProvider', () => ({
  useSesion: () => ({ perfil: { id: 'u', usuario: 'x', nombre: 'X', rol } }),
}))
vi.mock('../../api/stock', async (original) => ({
  ...(await original<typeof import('../../api/stock')>()),
  useStockInsumos: vi.fn(),
  useStockPreparados: vi.fn(),
  useMovimientos: vi.fn(),
  registrarPreparacion: vi.fn(),
  registrarCompra: vi.fn(),
  ajustarStock: vi.fn(),
}))

const insumos: api.StockInsumo[] = [
  { insumoId: 'pan', nombre: 'Pan', unidad: 'unidad', stock: 50, stockMinimo: 10, enAlerta: false, negativo: false },
  { insumoId: 'jam', nombre: 'Jamón', unidad: 'g', stock: 200, stockMinimo: 500, enAlerta: true, negativo: false },
  { insumoId: 'que', nombre: 'Queso', unidad: 'g', stock: -20, stockMinimo: 100, enAlerta: true, negativo: true },
]

beforeEach(() => {
  rol = 'cajero'
  const ok = (data: unknown) => ({ data, isLoading: false, isError: false }) as never
  vi.mocked(api.useStockInsumos).mockReturnValue(ok(insumos))
  vi.mocked(api.useStockPreparados).mockReturnValue(ok([{ productoId: 'jyq', nombre: 'JyQ', disponibles: 3 }]))
  vi.mocked(api.useMovimientos).mockReturnValue(ok([]))
  vi.mocked(api.registrarPreparacion).mockResolvedValue('id')
  vi.mocked(api.ajustarStock).mockResolvedValue('id')
})

const envolver = (ui: React.ReactNode) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>
)

async function irAInsumos() {
  await userEvent.click(await screen.findByRole('tab', { name: 'Insumos' }))
}

describe('StockPage', () => {
  it('muestra los preparados de hoy', async () => {
    render(envolver(<StockPage />))
    expect(await screen.findByText('JyQ')).toBeInTheDocument()
    expect(screen.getByText('3')).toBeInTheDocument()
  })

  it('las alertas van primero: bajo mínimo y negativo', async () => {
    render(envolver(<StockPage />))
    await irAInsumos()
    const filas = await screen.findAllByRole('listitem')
    expect(filas).toHaveLength(3)
    expect(within(filas[0]).getByText('Queso')).toBeInTheDocument()
    expect(within(filas[0]).getByText('Negativo')).toBeInTheDocument()
    expect(within(filas[1]).getByText('Jamón')).toBeInTheDocument()
    expect(within(filas[1]).getByText('Bajo mínimo')).toBeInTheDocument()
    expect(within(filas[1]).getByText('200 g')).toBeInTheDocument()
    expect(within(filas[2]).getByText('Pan')).toBeInTheDocument()
  })

  it('cajero no ve Ajustar; encargado sí', async () => {
    const { unmount } = render(envolver(<StockPage />))
    await irAInsumos()
    await screen.findByText('Jamón')
    expect(screen.queryByRole('button', { name: /Ajustar/ })).toBeNull()
    expect(screen.getAllByRole('button', { name: /Cargar compra/ }).length).toBeGreaterThan(0)
    unmount()
    rol = 'encargado'
    render(envolver(<StockPage />))
    await irAInsumos()
    expect((await screen.findAllByRole('button', { name: /Ajustar/ })).length).toBe(3)
  })
})

describe('FormPreparacion', () => {
  it('si falla el refresco igual cierra y no muestra error (evita reenviar)', async () => {
    const alTerminar = vi.fn()
    const qc = new QueryClient()
    vi.spyOn(qc, 'invalidateQueries').mockRejectedValue(new Error('Failed to fetch'))
    render(
      <QueryClientProvider client={qc}>
        <FormPreparacion producto={{ productoId: 'jyq', nombre: 'JyQ', disponibles: 3 }} alTerminar={alTerminar} />
      </QueryClientProvider>,
    )
    await userEvent.type(screen.getByLabelText('Cantidad'), '5')
    await userEvent.click(screen.getByRole('button', { name: 'Registrar preparación' }))
    await waitFor(() => expect(alTerminar).toHaveBeenCalled())
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('registra la preparación y refresca', async () => {
    const alTerminar = vi.fn()
    render(envolver(<FormPreparacion producto={{ productoId: 'jyq', nombre: 'JyQ', disponibles: 3 }} alTerminar={alTerminar} />))
    await userEvent.type(screen.getByLabelText('Cantidad'), '20')
    await userEvent.click(screen.getByRole('button', { name: 'Registrar preparación' }))
    await waitFor(() => expect(api.registrarPreparacion).toHaveBeenCalledWith('jyq', 20))
    await waitFor(() => expect(alTerminar).toHaveBeenCalled())
  })

  it('muestra el error y conserva lo cargado', async () => {
    vi.mocked(api.registrarPreparacion).mockRejectedValue({ message: 'NO_AUTORIZADO' })
    render(envolver(<FormPreparacion producto={{ productoId: 'jyq', nombre: 'JyQ', disponibles: 3 }} alTerminar={vi.fn()} />))
    await userEvent.type(screen.getByLabelText('Cantidad'), '5')
    await userEvent.click(screen.getByRole('button', { name: 'Registrar preparación' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('No tenés permiso')
    expect(screen.getByLabelText('Cantidad')).toHaveValue('5')
  })
})

describe('FormAjuste', () => {
  const insumo = insumos[1]
  it('sin motivo el botón está deshabilitado', async () => {
    render(envolver(<FormAjuste insumo={insumo} alTerminar={vi.fn()} />))
    await userEvent.type(screen.getByLabelText(/Stock contado/), '300')
    expect(screen.getByRole('button', { name: 'Guardar ajuste' })).toBeDisabled()
    await userEvent.type(screen.getByLabelText('Motivo'), 'Conteo del lunes')
    expect(screen.getByRole('button', { name: 'Guardar ajuste' })).toBeEnabled()
  })
  it('llama ajustarStock con lo contado y el motivo', async () => {
    render(envolver(<FormAjuste insumo={insumo} alTerminar={vi.fn()} />))
    await userEvent.type(screen.getByLabelText(/Stock contado/), '300')
    await userEvent.type(screen.getByLabelText('Motivo'), 'Conteo')
    await userEvent.click(screen.getByRole('button', { name: 'Guardar ajuste' }))
    await waitFor(() => expect(api.ajustarStock).toHaveBeenCalledWith('jam', 300, 'Conteo'))
  })
})
