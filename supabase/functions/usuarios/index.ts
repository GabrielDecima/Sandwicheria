// Gestión de usuarios (solo encargado activo). Ver contrato en el plan, Tarea 9.
import { createClient } from 'npm:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const responder = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
const fallo = (codigo: string, status = 400) => responder({ error: codigo }, status)

const BAN_PERMANENTE = '876000h'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return fallo('USUARIO_INVALIDO')

  const url = Deno.env.get('SUPABASE_URL')!
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })

  let body: Record<string, unknown>
  try {
    body = await req.json()
  } catch {
    return fallo('USUARIO_INVALIDO')
  }

  // Autorización: encargado activo, o arranque (perfiles vacía y se crea un encargado).
  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  let autorizado = false
  if (jwt) {
    const { data } = await admin.auth.getUser(jwt)
    if (data.user) {
      const { data: perfil } = await admin
        .from('perfiles').select('rol, activo').eq('id', data.user.id).maybeSingle()
      autorizado = perfil?.rol === 'encargado' && perfil.activo === true
    }
  }
  if (!autorizado && body.accion === 'crear' && body.rol === 'encargado') {
    const { count } = await admin.from('perfiles').select('id', { count: 'exact', head: true })
    autorizado = count === 0
  }
  if (!autorizado) return fallo('NO_AUTORIZADO', 403)

  const password = typeof body.password === 'string' ? body.password : ''

  switch (body.accion) {
    case 'crear': {
      const usuario = String(body.usuario ?? '').toLowerCase()
      if (!/^[a-z0-9._-]{3,30}$/.test(usuario)) return fallo('USUARIO_INVALIDO')
      if (body.rol !== 'cajero' && body.rol !== 'encargado') return fallo('USUARIO_INVALIDO')
      const nombre = String(body.nombre ?? '').trim()
      if (!nombre) return fallo('USUARIO_INVALIDO')
      if (password.length < 6) return fallo('PASSWORD_CORTA')

      const { data: existente } = await admin.from('perfiles').select('id').eq('usuario', usuario).maybeSingle()
      if (existente) return fallo('USUARIO_EXISTE')

      const { data, error } = await admin.auth.admin.createUser({
        email: `${usuario}@caja.local`, password, email_confirm: true,
      })
      if (error || !data.user) return fallo('USUARIO_EXISTE')

      const { error: errPerfil } = await admin.from('perfiles')
        .insert({ id: data.user.id, usuario, nombre, rol: body.rol })
      if (errPerfil) {
        await admin.auth.admin.deleteUser(data.user.id)
        return fallo('USUARIO_EXISTE')
      }
      return responder({ id: data.user.id })
    }

    case 'cambiar_password': {
      if (password.length < 6) return fallo('PASSWORD_CORTA')
      const { error } = await admin.auth.admin.updateUserById(String(body.usuario_id), { password })
      return error ? fallo('USUARIO_INVALIDO') : responder({ ok: true })
    }

    case 'activar':
    case 'desactivar': {
      const activo = body.accion === 'activar'
      const id = String(body.usuario_id)
      const { data: perfil } = await admin.from('perfiles').select('id').eq('id', id).maybeSingle()
      if (!perfil) return fallo('USUARIO_INVALIDO')
      const { error: errAuth } = await admin.auth.admin.updateUserById(id, {
        ban_duration: activo ? 'none' : BAN_PERMANENTE,
      })
      if (errAuth) return fallo('USUARIO_INVALIDO')
      const { error } = await admin.from('perfiles').update({ activo }).eq('id', id)
      return error ? fallo('USUARIO_INVALIDO') : responder({ ok: true })
    }

    default:
      return fallo('USUARIO_INVALIDO')
  }
})
