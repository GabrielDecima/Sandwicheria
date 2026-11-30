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

/** Clave con permisos de administración. Primero la que inyecta Supabase (claves nuevas sb_secret_…),
 *  después la cargada a mano (CLAVE_SECRETA) y por último las legacy (entorno local). */
function claveAdmin(): string {
  try {
    const mapa = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? 'null') as Record<string, string> | null
    const nueva = mapa?.default ?? (mapa ? Object.values(mapa)[0] : undefined)
    if (nueva) return nueva
  } catch {
    console.error('SUPABASE_SECRET_KEYS con formato inesperado')
  }
  return Deno.env.get('CLAVE_SECRETA') ?? Deno.env.get('SUPABASE_SECRET_KEY') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return fallo('USUARIO_INVALIDO')

  const url = Deno.env.get('SUPABASE_URL')!
  const admin = createClient(url, claveAdmin(), {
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
  let quienId: string | null = null
  if (jwt) {
    const { data, error: errorSesion } = await admin.auth.getUser(jwt)
    if (errorSesion) console.error('getUser falló:', errorSesion.message)
    if (data.user) {
      const { data: perfil, error: errorPerfil } = await admin
        .from('perfiles').select('rol, activo').eq('id', data.user.id).maybeSingle()
      if (errorPerfil) console.error('lectura de perfil falló:', errorPerfil.message)
      autorizado = perfil?.rol === 'encargado' && perfil.activo === true
      if (autorizado) quienId = data.user.id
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
      if (error || !data.user) {
        if (error?.code === 'weak_password') return fallo('PASSWORD_CORTA')
        if (error?.code === 'email_exists' || error?.code === 'user_already_exists') return fallo('USUARIO_EXISTE')
        return fallo('ERROR_USUARIO')
      }

      const { error: errPerfil } = await admin.from('perfiles')
        .insert({ id: data.user.id, usuario, nombre, rol: body.rol })
      if (errPerfil) {
        await admin.auth.admin.deleteUser(data.user.id)
        return fallo(errPerfil.code === '23505' ? 'USUARIO_EXISTE' : 'ERROR_USUARIO')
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
      const { data: perfil } = await admin.from('perfiles').select('id, rol, activo').eq('id', id).maybeSingle()
      if (!perfil) return fallo('USUARIO_INVALIDO')
      if (!activo) {
        if (id === quienId) return fallo('NO_DESACTIVAR_PROPIO')
        if (perfil.rol === 'encargado' && perfil.activo) {
          const { count } = await admin.from('perfiles').select('id', { count: 'exact', head: true })
            .eq('rol', 'encargado').eq('activo', true).neq('id', id)
          if (!count) return fallo('ULTIMO_ENCARGADO')
        }
      }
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
