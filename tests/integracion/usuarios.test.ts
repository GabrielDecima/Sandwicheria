// @vitest-environment node
// Requiere el stack local: SUPABASE_URL y SUPABASE_ANON_KEY (de `npx supabase status -o env`:
// API_URL y ANON_KEY) y `npx supabase functions serve` corriendo. Si faltan, se salta.
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const url = process.env.SUPABASE_URL
const anon = process.env.SUPABASE_ANON_KEY
const hayEntorno = Boolean(url && anon)

const nuevoCliente = () =>
  createClient(url!, anon!, { auth: { persistSession: false, autoRefreshToken: false } })

async function loginComo(usuario: string, password: string): Promise<SupabaseClient> {
  const c = nuevoCliente()
  const { error } = await c.auth.signInWithPassword({ email: `${usuario}@caja.local`, password })
  if (error) throw error
  return c
}

async function estado(r: { error: any }) {
  const res = r.error?.context as Response | undefined
  return { status: res?.status, body: res ? await res.json() : null }
}

describe.skipIf(!hayEntorno)('función usuarios', () => {
  const nombre = `maria${Date.now().toString(36)}`

  test('cajero no puede crear usuarios', async () => {
    const c = await loginComo('cajero', 'cajero123')
    const r = await c.functions.invoke('usuarios', {
      body: { accion: 'crear', usuario: 'nuevo', nombre: 'N', rol: 'cajero', password: '123456' },
    })
    const e = await estado(r)
    expect(e.status).toBe(403)
    expect(e.body).toEqual({ error: 'NO_AUTORIZADO' })
  })

  test('sin sesión no puede crear usuarios', async () => {
    const r = await nuevoCliente().functions.invoke('usuarios', {
      body: { accion: 'crear', usuario: 'nuevo', nombre: 'N', rol: 'cajero', password: '123456' },
    })
    expect((await estado(r)).status).toBe(403)
  })

  test('encargado crea un cajero que puede iniciar sesión', async () => {
    const enc = await loginComo('encargado', 'encargado123')
    const r = await enc.functions.invoke('usuarios', {
      body: { accion: 'crear', usuario: nombre.toUpperCase(), nombre: 'María', rol: 'cajero', password: 'secreto1' },
    })
    expect(r.error).toBeNull()
    expect(r.data.id).toBeTruthy()
    await expect(loginComo(nombre, 'secreto1')).resolves.toBeTruthy()
    const { data } = await enc.from('perfiles').select('usuario, rol, activo').eq('usuario', nombre).single()
    expect(data).toEqual({ usuario: nombre, rol: 'cajero', activo: true })
  })

  test('usuario repetido, inválido y password corta', async () => {
    const enc = await loginComo('encargado', 'encargado123')
    const crear = (body: object) => enc.functions.invoke('usuarios', { body: { accion: 'crear', nombre: 'X', rol: 'cajero', password: '123456', ...body } })
    expect(await estado(await crear({ usuario: nombre }))).toEqual({ status: 400, body: { error: 'USUARIO_EXISTE' } })
    expect(await estado(await crear({ usuario: 'a b' }))).toEqual({ status: 400, body: { error: 'USUARIO_INVALIDO' } })
    expect(await estado(await crear({ usuario: 'otro.user', password: '123' }))).toEqual({ status: 400, body: { error: 'PASSWORD_CORTA' } })
  })

  test('cambiar password', async () => {
    const enc = await loginComo('encargado', 'encargado123')
    const { data: p } = await enc.from('perfiles').select('id').eq('usuario', nombre).single()
    const r = await enc.functions.invoke('usuarios', { body: { accion: 'cambiar_password', usuario_id: p!.id, password: 'nueva123' } })
    expect(r.data).toEqual({ ok: true })
    await expect(loginComo(nombre, 'nueva123')).resolves.toBeTruthy()
    await expect(loginComo(nombre, 'secreto1')).rejects.toBeTruthy()
  })

  test('usuario desactivado no puede iniciar sesión; reactivado sí', async () => {
    const enc = await loginComo('encargado', 'encargado123')
    const { data: p } = await enc.from('perfiles').select('id').eq('usuario', nombre).single()
    const d = await enc.functions.invoke('usuarios', { body: { accion: 'desactivar', usuario_id: p!.id } })
    expect(d.data).toEqual({ ok: true })
    await expect(loginComo(nombre, 'nueva123')).rejects.toBeTruthy()
    const { data: off } = await enc.from('perfiles').select('activo').eq('id', p!.id).single()
    expect(off!.activo).toBe(false)
    const a = await enc.functions.invoke('usuarios', { body: { accion: 'activar', usuario_id: p!.id } })
    expect(a.data).toEqual({ ok: true })
    await expect(loginComo(nombre, 'nueva123')).resolves.toBeTruthy()
  })

  test('no se puede desactivar el propio usuario', async () => {
    const enc = await loginComo('encargado', 'encargado123')
    const { data: yo } = await enc.from('perfiles').select('id').eq('usuario', 'encargado').single()
    const r = await enc.functions.invoke('usuarios', { body: { accion: 'desactivar', usuario_id: yo!.id } })
    expect(await estado(r)).toEqual({ status: 400, body: { error: 'NO_DESACTIVAR_PROPIO' } })
  })
})
