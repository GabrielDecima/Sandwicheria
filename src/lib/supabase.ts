import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const clave = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

// En producción un build sin variables apuntaría a una base local inexistente: mejor fallar fuerte y claro.
if (import.meta.env.PROD && (!url || !clave)) {
  throw new Error(
    'Falta configurar VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en las variables de entorno del despliegue.',
  )
}

export const supabase = createClient(url ?? 'http://127.0.0.1:54321', clave ?? 'sin-clave')
