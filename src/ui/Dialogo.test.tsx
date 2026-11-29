import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { Dialogo } from './Dialogo'
import { CampoNumero } from './CampoNumero'

function Padre({ alCerrar }: { alCerrar: () => void }) {
  const [abierto, setAbierto] = useState(true)
  return (
    <Dialogo
      abierto={abierto}
      alCerrar={() => {
        alCerrar()
        setAbierto(false)
      }}
      titulo="Confirmar"
    >
      contenido
    </Dialogo>
  )
}

describe('Dialogo', () => {
  it('llama alCerrar una sola vez y está rotulado por su título', async () => {
    const alCerrar = vi.fn()
    render(<Padre alCerrar={alCerrar} />)
    expect(screen.getByRole('dialog', { name: 'Confirmar' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar' }))
    await new Promise((r) => setTimeout(r, 0))
    expect(alCerrar).toHaveBeenCalledTimes(1)
  })
})

describe('Dialogo bloqueado', () => {
  it('no deja cerrar con el botón ni con Esc', () => {
    const alCerrar = vi.fn()
    render(
      <Dialogo abierto alCerrar={alCerrar} titulo="Cobrar" bloqueado>
        contenido
      </Dialogo>,
    )
    expect(screen.getByRole('button', { name: 'Cerrar' })).toBeDisabled()
    const cancel = new Event('cancel', { cancelable: true })
    fireEvent(screen.getByRole('dialog'), cancel)
    expect(cancel.defaultPrevented).toBe(true)
    expect(alCerrar).not.toHaveBeenCalled()
  })
})

describe('CampoNumero', () => {
  it('se actualiza cuando cambia el valor desde afuera', () => {
    const { rerender } = render(<CampoNumero etiqueta="Cant" valor={3} alCambiar={() => {}} />)
    expect(screen.getByLabelText('Cant')).toHaveValue('3')
    rerender(<CampoNumero etiqueta="Cant" valor={7} alCambiar={() => {}} />)
    expect(screen.getByLabelText('Cant')).toHaveValue('7')
    rerender(<CampoNumero etiqueta="Cant" valor={null} alCambiar={() => {}} />)
    expect(screen.getByLabelText('Cant')).toHaveValue('')
  })

  it('no pisa lo que se está tipeando', async () => {
    function P() {
      const [v, setV] = useState<number | null>(null)
      return <CampoNumero etiqueta="Monto" valor={v} alCambiar={setV} />
    }
    render(<P />)
    await userEvent.type(screen.getByLabelText('Monto'), '1,')
    expect(screen.getByLabelText('Monto')).toHaveValue('1,')
  })
})
