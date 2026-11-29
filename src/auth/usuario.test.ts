import { usuarioAEmail } from './usuario'

describe('usuarioAEmail', () => {
  it('recorta, pasa a minúsculas y agrega el dominio', () => {
    expect(usuarioAEmail('  Maria ')).toBe('maria@caja.local')
  })
})
