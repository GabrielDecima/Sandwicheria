# Gregorio — Club de Migas · Caja

Sistema de caja, stock por receta, cajas y reportes de la sandwichería. Reemplaza la hoja escrita a mano.

- **Frontend:** React + TypeScript + Vite + Tailwind (carpeta `src/`).
- **Backend:** Supabase (Postgres con RLS, funciones SQL y la Edge Function `usuarios`, en `supabase/`).
- Diseño y decisiones: `docs/superpowers/specs/2026-11-28-sistema-caja-sandwicheria-design.md`.

## Entorno local

Requisitos: Node 20+, Docker Desktop abierto.

```bash
npm install
npx supabase start                 # levanta la base local
npx supabase db reset              # crea las tablas y carga los datos de ejemplo (supabase/seed.sql)
npx supabase status -o env         # muestra API_URL y ANON_KEY
```

Crear `.env.local` (no se sube a git) con:

```
VITE_SUPABASE_URL=<API_URL>
VITE_SUPABASE_ANON_KEY=<ANON_KEY>
```

Después:

```bash
npx supabase functions serve       # en otra terminal: la gestión de usuarios
npm run dev                        # http://localhost:5173
```

Usuarios de ejemplo (solo local): `encargado` / `encargado123` y `cajero` / `cajero123`.

## Pruebas

```bash
npx supabase db reset && npx supabase test db   # pruebas de la base (pgTAP)
npm test -- --run                               # pruebas del frontend
npm run build
```

Las pruebas de integración de `tests/integracion` necesitan `SUPABASE_URL` y `SUPABASE_ANON_KEY` en el entorno y
`npx supabase functions serve` corriendo; si no están, se saltean.

## Publicación

1. Crear un proyecto en [supabase.com](https://supabase.com) (región São Paulo). Se recomienda el **plan pago** por las
   copias de seguridad diarias.
2. Vincular y subir la base y la función:
   ```bash
   npx supabase link --project-ref <ref>
   npx supabase db push --remote                              # NO correr seed.sql en producción
   npx supabase functions deploy usuarios --no-verify-jwt --remote
   ```
   Con la CLI v3, sin `--remote` los comandos apuntan a la base local. En Windows con PowerShell, si aparece
   "la ejecución de scripts está deshabilitada", usar `npx.cmd` en lugar de `npx`.
   La función valida la sesión por su cuenta (y permite el arranque sin sesión), por eso se despliega con
   `--no-verify-jwt` (también queda declarado en `supabase/config.jsonc`).
3. En Supabase → Authentication → Sign In / Providers: desactivar **"Allow new users to sign up"**. Los usuarios los
   crea solo el encargado desde la función `usuarios` (la creación por administración sigue funcionando con los
   registros cerrados). "Confirm email" puede quedar como está: la función crea los usuarios ya confirmados.
4. **Crear el primer encargado enseguida** después de desplegar la función (ver abajo): mientras la tabla `perfiles`
   está vacía, cualquiera que conozca la URL podría reclamar ese primer lugar.
5. Publicar el frontend en Vercel o Netlify: build `npm run build`, carpeta `dist`, variables `VITE_SUPABASE_URL` y
   `VITE_SUPABASE_ANON_KEY` (la clave **anon/publishable**, nunca la `service_role`; sin ellas el build de producción
   no arranca). El fallback de rutas a `index.html` (SPA) ya está en `vercel.json` y `public/_redirects` (Netlify).

### Primer encargado

Con la base vacía, la función `usuarios` permite crear un único primer encargado sin sesión. Usar la clave
anon/publishable como `apikey` y como `Authorization`:

```bash
curl -X POST "https://<ref>.supabase.co/functions/v1/usuarios"   -H "apikey: <ANON_KEY>" -H "Authorization: Bearer <ANON_KEY>" -H "Content-Type: application/json"   -d '{"accion":"crear","usuario":"dueno","nombre":"Dueño","rol":"encargado","password":"<contraseña>"}'
```

Después, el resto de los usuarios se crean desde **Admin → Usuarios**.

## Roles

- **Cajero:** vende, aplica descuentos, abre y cierra caja, registra preparaciones y compras de mercadería.
- **Encargado:** todo lo anterior, más ajustes de stock, edición y anulación de ventas, administración y reportes.
