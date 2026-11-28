# Sistema de caja y stock — Gregorio Club de Migas — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Una app web en la que el personal cobra pedidos con modificaciones y subtotal en vivo, abre y cierra caja, y lleva el stock por receta y los preparados del día. Los encargados además administran el catálogo y ven reportes desde cualquier lugar.

**Architecture:** Frontend SPA en React + TypeScript (Vite, Tailwind v4) que habla directo con Supabase. Toda operación que toca dinero o stock (venta, edición, anulación, preparación, compra, ajuste, apertura y cierre de caja) es una función PL/pgSQL transaccional llamada por `rpc`. La base es la fuente de verdad del precio y del stock, y el frontend recalcula los totales solo para mostrarlos. Los permisos se aplican con RLS y con chequeos de rol dentro de cada función. Los usuarios se crean con una Edge Function que usa la service key.

**Tech Stack:** Node 24, Vite + React 19 + TypeScript, Tailwind CSS v4 (`@tailwindcss/vite`), React Router 7, TanStack Query 5, `@supabase/supabase-js` 2, Vitest + Testing Library (jsdom), Supabase CLI 3.x con Docker (Postgres local, pgTAP con `supabase test db`), Edge Functions (Deno), `@fontsource/nunito`.

**Spec:** `docs/superpowers/specs/2026-11-28-sistema-caja-sandwicheria-design.md`

## Global Constraints

- Toda la interfaz va en español (Argentina). Los identificadores de dominio en código y SQL también van en español (`venta`, `insumo`, `caja`…).
- Moneda ARS. Los importes se guardan en `numeric(12,2)` y las cantidades de insumo en `numeric(12,3)`. Nunca `float` en SQL.
- `formatearPesos` muestra `$ 1.500` y solo muestra decimales cuando el importe los tiene (`$ 1.500,50`).
- Zona horaria de negocio: `America/Argentina/Buenos_Aires`. Todo "día" de reporte se calcula como `(creado_en at time zone 'America/Argentina/Buenos_Aires')::date`.
- Nada con historial se borra físicamente: se desactiva (`activo = false`) o se anula (`estado = 'anulada'`).
- El stock puede quedar negativo. Ninguna operación se bloquea por falta de stock.
- No hay modo sin conexión, impresión, facturación fiscal, multi-sucursal, pago dividido ni envío de promociones.
- Roles: `cajero` y `encargado`. Un perfil con `activo = false` no tiene ningún permiso.
- Usuario → email interno: `<usuario en minúsculas, sin espacios>@caja.local`.
- Errores de negocio: `raise exception '<CODIGO>'` con un código en MAYÚSCULAS (listado en la Task 2). El frontend los traduce en `src/lib/errores.ts`.
- Identidad visual (spec §6b): azul marca `#2B4C95`, blanco `#FFFFFF`, negro `#0E0E0E`, miga `#F5B82E`, éxito `#1F9D55`, peligro `#D64545`, panel `#E6ECF7`. Texto de botones de producto ≥ 22 px, total del pedido ≥ 48 px, precios y subtotales ≥ 24 px, áreas táctiles de la caja ≥ 72×72 px y ≥ 48×48 px en el resto.
- Las tareas con interfaz cargan la skill `design:design-system` antes de crear componentes nuevos, y `design:ux-copy` para textos de botones, errores y estados vacíos.
- Comandos: `npx supabase start`, `npx supabase db reset`, `npx supabase test db` y `npm test -- --run <archivo>`.

## Review Focus

1. **Doble toque en COBRAR:** dos toques rápidos (o un reintento después de un corte) deben crear una sola venta. `registrar_venta` es idempotente por `client_uuid` (test en Task 4) y el botón se deshabilita mientras la venta está pendiente (test en Task 13).
2. **Precio cambiado con un pedido en pantalla:** si un encargado cambia un precio mientras el cajero arma un pedido, la venta no se registra con un total distinto del mostrado. `registrar_venta` rechaza con `TOTAL_CAMBIO` (test en Task 4), la UI recarga el catálogo y conserva el pedido (test en Task 13).
3. **Dos equipos vendiendo el último preparado:** el preparado nunca baja de 0 por ventas. El excedente se descuenta de insumos con un lock por producto (test de "3 vendidos con 1 preparado" en Task 5).
4. **Fallo de red, sesión vencida o caja cerrada desde otro equipo al cobrar:** el pedido no se pierde y se muestra un mensaje claro (test en Task 13).
5. **Ventas cerca de medianoche:** una venta a las 23:30 hora de Argentina (02:30 UTC del día siguiente) cuenta en el día argentino (test en Task 8).

---

## Estructura de archivos

```
supabase/
  config.toml                      # supabase init; auth.email.enable_confirmations = false
  migrations/
    20261128000100_catalogo.sql     # Task 2
    20261128000200_stock.sql        # Task 3
    20261128000300_ventas.sql       # Task 4
    20261128000400_stock_venta.sql  # Task 5
    20261128000500_cierre.sql       # Task 6
    20261128000600_edicion.sql      # Task 7
    20261128000700_reportes.sql     # Task 8
  seed.sql                          # Task 9: datos de ejemplo + usuarios locales
  tests/
    _helpers.psql                   # incluido con \ir; no es un test
    catalogo.test.sql, stock.test.sql, ventas.test.sql, stock_venta.test.sql,
    cierre.test.sql, edicion.test.sql, reportes.test.sql
  functions/usuarios/index.ts       # Task 9
src/
  main.tsx, App.tsx (rutas), index.css (tema)
  lib/       supabase.ts, dinero.ts, errores.ts, uuid.ts
  ui/        Boton.tsx, Tarjeta.tsx, Dialogo.tsx, CampoNumero.tsx, Monto.tsx, Layout.tsx
  domain/    pedido.ts (+ pedido.test.ts)
  auth/      usuario.ts, AuthProvider.tsx, LoginPage.tsx, RequiereRol.tsx
  api/       catalogo.ts, caja.ts, ventas.ts, stock.ts, admin.ts, reportes.ts
  features/
    caja/       AperturaCaja.tsx, CierreCaja.tsx
    venta/      PantallaVenta.tsx, GrillaProductos.tsx, PanelPedido.tsx, EditorLinea.tsx,
                DialogoDescuento.tsx, DialogoCobro.tsx
    stock/      StockPage.tsx, FormPreparacion.tsx, FormCompra.tsx, FormAjuste.tsx
    ventas/     ListadoVentas.tsx, DetalleVenta.tsx
    admin/      CategoriasAdmin.tsx, InsumosAdmin.tsx, ExtrasAdmin.tsx, ProductosAdmin.tsx,
                EditorProducto.tsx, CuponesAdmin.tsx, MediosPagoAdmin.tsx, UsuariosAdmin.tsx
    reportes/   ReportesPage.tsx, PanelHoy.tsx, (una sección por reporte), ClientesPage.tsx
public/logo-gregorio.png
```

Los tests de componentes van junto al componente (`X.test.tsx`).

---

### Task 1: Proyecto base, tema de marca y kit de UI

**Files:**
- Create: `package.json`, `vite.config.ts`, `tsconfig*.json`, `.gitignore`, `.env.example`, `src/main.tsx`, `src/App.tsx`, `src/index.css`, `src/lib/dinero.ts`, `src/lib/dinero.test.ts`, `src/ui/*.tsx`, `src/test/setup.ts`, `public/logo-gregorio.png`, `supabase/config.toml`
- Test: `src/lib/dinero.test.ts`, `src/ui/Boton.test.tsx`

**Interfaces:**
- Produces: `formatearPesos(monto: number): string`, `redondear2(n: number): number` en `src/lib/dinero.ts`. Componentes `Boton` (`variante: 'primario'|'exito'|'peligro'|'secundario'|'miga'`, `tamano: 'normal'|'grande'`, más los props de `<button>`), `Tarjeta`, `Dialogo` (`abierto`, `alCerrar`, `titulo`, `children`; usa `<dialog>` con `showModal`, nunca `alert/confirm`), `CampoNumero` (`valor: number|null`, `alCambiar`, `etiqueta`, `sufijo?`; teclado numérico en tablet con `inputMode="decimal"`) y `Monto` (`valor`, `tamano: 'md'|'lg'|'xl'`). Tokens Tailwind: `marca`, `marca-oscuro` (`#1E3770`), `miga`, `exito`, `peligro`, `panel` y `tinta`.

- [ ] **Step 1: Inicializar repo y proyecto.** `git init`. Crear la app con `npm create vite@latest . -- --template react-ts`. Instalar `react-router @tanstack/react-query @supabase/supabase-js @fontsource/nunito` y, como dev, `tailwindcss @tailwindcss/vite vitest jsdom @testing-library/react @testing-library/user-event @testing-library/jest-dom`. Agregar el script `"test": "vitest"`. Configurar Vitest con `environment: 'jsdom'` y `setupFiles: ['src/test/setup.ts']`. `.gitignore` incluye `.env*` excepto `.env.example`. `.env.example` tiene `VITE_SUPABASE_URL=` y `VITE_SUPABASE_ANON_KEY=`. Correr `npx supabase init` y poner `enable_confirmations = false` en `[auth.email]`. Copiar el logo desde `C:\Users\gabri\AppData\Local\Temp\claude\42e30ffde4417f2f\6bb8d78a-19c7-405f-987a-7c614e3758c5\images\1.png` a `public/logo-gregorio.png`. Si ya no está, pedírselo al usuario.

- [ ] **Step 2: Test que falla**

```ts
// src/lib/dinero.test.ts
import { formatearPesos, redondear2 } from './dinero'
test('formatea sin decimales si es entero', () => {
  expect(formatearPesos(1500)).toBe('$ 1.500')
  expect(formatearPesos(0)).toBe('$ 0')
  expect(formatearPesos(1234567)).toBe('$ 1.234.567')
})
test('muestra decimales solo si existen', () => {
  expect(formatearPesos(1500.5)).toBe('$ 1.500,50')
})
test('negativos', () => { expect(formatearPesos(-200)).toBe('-$ 200') })
test('redondear2 redondea medio hacia arriba', () => {
  expect(redondear2(10.005)).toBe(10.01)
  expect(redondear2(3.333333)).toBe(3.33)
})
```

```tsx
// src/ui/Boton.test.tsx — el tamaño grande cumple el mínimo táctil
render(<Boton tamano="grande">Jamón</Boton>)
expect(screen.getByRole('button', { name: 'Jamón' }).className).toMatch(/min-h-\[72px\]/)
```

- [ ] **Step 3: Correr y ver el fallo.** `npm test -- --run src/lib src/ui`. Esperado: FAIL (módulos inexistentes).

- [ ] **Step 4: Implementar.** Cargar la skill `design:design-system`. `formatearPesos` usa `Intl.NumberFormat('es-AR', {style:'currency', currency:'ARS', minimumFractionDigits: entero ? 0 : 2})` y reemplaza los espacios duros (`\u00a0`) por espacios comunes. `redondear2` usa `Math.round((n + Number.EPSILON) * 100) / 100`. En `index.css`, `@import "tailwindcss"`, `@theme` con los colores de Global Constraints y `--font-sans: "Nunito", system-ui`. El texto base es de 18 px. `Boton grande`: `min-h-[72px] min-w-[72px] text-[22px] font-extrabold rounded-2xl`, con feedback de toque `active:scale-95` y transición. `App.tsx` por ahora muestra el logo y el texto "Gregorio — Caja".

- [ ] **Step 5: Correr tests y verificar que pasan.** `npm test -- --run src/lib src/ui` → PASS. `npm run build` → sin errores.

- [ ] **Step 6: Commit.** `git add -A && git commit -m "chore: proyecto base, tema de marca y kit de UI"`

---

### Task 2: Esquema de catálogo, perfiles y permisos

**Files:**
- Create: `supabase/migrations/20261128000100_catalogo.sql`, `supabase/tests/_helpers.psql`, `supabase/tests/catalogo.test.sql`

**Interfaces:**
- Produces (tablas; todas con `id uuid primary key default gen_random_uuid()` salvo donde se indica):
  - `perfiles(id uuid pk references auth.users, usuario text unique not null, nombre text not null, rol text check (rol in ('cajero','encargado')), activo bool default true, creado_en timestamptz default now())`
  - `categorias(nombre text unique not null, orden int default 0, activo bool default true)`
  - `insumos(nombre text unique not null, unidad text check (unidad in ('g','ml','unidad')), stock_minimo numeric(12,3) default 0, activo bool default true)`
  - `productos(nombre text not null, categoria_id uuid references categorias, precio numeric(12,2) check (precio >= 0), tipo text check (tipo in ('simple','combo')) default 'simple', de_antemano bool default false, activo bool default true, orden int default 0)`
  - `receta_items(producto_id, insumo_id, cantidad numeric(12,3) check (> 0), removible bool default false, primary key(producto_id, insumo_id))`
  - `extras(nombre text not null, precio numeric(12,2) check (>= 0), insumo_id uuid null references insumos, cantidad_insumo numeric(12,3) default 0, activo bool default true)`
  - `producto_extras(producto_id, extra_id, primary key(producto_id, extra_id))`
  - `combo_componentes(combo_id references productos, producto_id references productos, cantidad int check (> 0) default 1, primary key(combo_id, producto_id))`
  - `medios_pago(nombre text unique not null, es_efectivo bool default false, activo bool default true, orden int default 0)`. La migración inserta: Efectivo (`es_efectivo`), Débito, Crédito, Transferencia y Mercado Pago.
  - `cupones(codigo text not null, tipo text check (tipo in ('porcentaje','monto')), valor numeric(12,2) check (valor > 0), vence_el date null, activo bool default true)`, con índice único en `lower(codigo)` y `check (tipo <> 'porcentaje' or valor <= 100)`.
  - `clientes(nombre text null, telefono text unique null, creado_en timestamptz default now())`
  - `rol_actual() returns text` (null si no hay perfil activo) y `es_encargado() returns boolean`. Ambas son `security definer stable` y leen `perfiles` con `auth.uid()`.
- Códigos de error del sistema (todas las tareas usan estos): `NO_AUTORIZADO, CAJA_YA_ABIERTA, SIN_CAJA_ABIERTA, CAJA_NO_ABIERTA, PEDIDO_VACIO, PRODUCTO_INACTIVO, MOD_INVALIDA, TOTAL_CAMBIO, CUPON_INVALIDO, CUPON_VENCIDO, MOTIVO_REQUERIDO, PAGO_INSUFICIENTE, PRODUCTO_NO_DE_ANTEMANO, CANTIDAD_INVALIDA, VENTA_ANULADA, COMBO_INVALIDO`.
- `_helpers.psql` define `tests.crear_usuario(p_usuario text, p_rol text) returns uuid` (inserta en `auth.users` y `perfiles`) y `tests.login(p_id uuid)` (`set local role authenticated` y `set_config('request.jwt.claims', json_build_object('sub', p_id, 'role','authenticated')::text, true)`). Si `supabase test db` intentara ejecutar `.psql`, renombrarlo para que no coincida con el patrón de tests.

- [ ] **Step 1: Test que falla**

```sql
-- supabase/tests/catalogo.test.sql
begin; \ir _helpers.psql
select plan(7);
-- cajero no puede crear productos; encargado sí
select tests.login(tests.crear_usuario('caje','cajero'));
select throws_ok($$insert into categorias(nombre) values ('X')$$, '42501');
select is((select count(*)::int from medios_pago), 5, 'cajero lee medios de pago');
reset role;
select tests.login(tests.crear_usuario('enca','encargado'));
select lives_ok($$insert into categorias(nombre) values ('Sandwiches')$$);
-- combo dentro de combo prohibido
insert into productos(id,nombre,precio,tipo) values ('00000000-0000-0000-0000-00000000c001','Combo A',100,'combo'),('00000000-0000-0000-0000-00000000c002','Combo B',100,'combo');
select throws_ok($$insert into combo_componentes values ('00000000-0000-0000-0000-00000000c001','00000000-0000-0000-0000-00000000c002',1)$$, 'COMBO_INVALIDO');
-- cupón: código único sin distinguir mayúsculas, porcentaje <= 100
insert into cupones(codigo,tipo,valor) values ('REDES10','porcentaje',10);
select throws_ok($$insert into cupones(codigo,tipo,valor) values ('redes10','monto',5)$$, '23505');
select throws_ok($$insert into cupones(codigo,tipo,valor) values ('X','porcentaje',150)$$, '23514');
-- perfil inactivo pierde permisos
update perfiles set activo=false where usuario='enca';
select is(es_encargado(), false);
select * from finish(); rollback;
```

- [ ] **Step 2: Ver el fallo.** `npx supabase start` y luego `npx supabase test db`. Esperado: FAIL (tablas inexistentes).

- [ ] **Step 3: Implementar la migración.** RLS en todas las tablas. `select` para `authenticated` con un perfil activo (`rol_actual() is not null`). `insert/update` en tablas de catálogo solo si `es_encargado()`. Sin `delete` para nadie. En `perfiles`, cada uno lee el suyo, el encargado lee todos y actualiza `nombre/rol/activo`. En `clientes`, `select` para encargado; la escritura va solo por funciones. Trigger `combo_componentes` → `COMBO_INVALIDO` si `combo_id` no es `tipo='combo'` o `producto_id` no es `tipo='simple'`.

- [ ] **Step 4: Verificar.** `npx supabase db reset && npx supabase test db` → PASS.

- [ ] **Step 5: Commit.** `git commit -am "feat(db): catálogo, perfiles y permisos"` (con `git add supabase` antes).

---

### Task 3: Movimientos de stock, preparaciones, compras y ajustes

**Files:**
- Create: `supabase/migrations/20261128000200_stock.sql`, `supabase/tests/stock.test.sql`

**Interfaces:**
- Consumes: tablas de la Task 2, `rol_actual()` y `es_encargado()`.
- Produces:
  - `movimientos_insumo(insumo_id, cantidad numeric(12,3), tipo text check in ('compra','venta','preparacion','ajuste','correccion'), motivo text, venta_id uuid null, preparacion_id uuid null, usuario_id uuid default auth.uid(), creado_en timestamptz default now())`. La cantidad es con signo: negativo = consumo.
  - `movimientos_preparado(producto_id, cantidad int, tipo text check in ('preparacion','venta','desperdicio','ajuste','correccion'), venta_id null, caja_id null, usuario_id default auth.uid(), creado_en)`
  - `preparaciones(producto_id, cantidad int check (> 0), usuario_id default auth.uid(), creado_en)`
  - Vista `stock_insumos(insumo_id, nombre, unidad, stock numeric, stock_minimo, en_alerta bool, negativo bool)`, con `en_alerta = stock < stock_minimo` y solo insumos activos.
  - Vista `stock_preparados(producto_id, nombre, disponibles int)`, solo productos `de_antemano` activos.
  - `registrar_compra(p_insumo_id uuid, p_cantidad numeric, p_motivo text default null) returns uuid`: cualquier rol; `CANTIDAD_INVALIDA` si ≤ 0.
  - `ajustar_stock(p_insumo_id uuid, p_stock_contado numeric, p_motivo text) returns uuid`: solo encargado; inserta `tipo='ajuste'` con la diferencia hasta llegar a lo contado; `MOTIVO_REQUERIDO` si el motivo está vacío.
  - `registrar_preparacion(p_producto_id uuid, p_cantidad int) returns uuid`: cualquier rol; `PRODUCTO_NO_DE_ANTEMANO`, `CANTIDAD_INVALIDA`; descuenta receta × cantidad (`tipo='preparacion'`) y suma `+cantidad` al preparado.
  - Las tablas de movimientos no aceptan escritura directa: solo `select`, y la escritura va por funciones `security definer`.

- [ ] **Step 1: Test que falla** (`stock.test.sql`, con los datos armados por el test: insumos pan (unidad), jamón (g), queso (g); producto "JyQ" `de_antemano` con receta 1 pan, 150 g jamón y 100 g queso)

```sql
select tests.login(cajero);
select registrar_compra(:jamon, 3000);
select is((select stock from stock_insumos where insumo_id=:jamon), 3000::numeric);
select registrar_preparacion(:jyq, 20);
select is((select stock from stock_insumos where insumo_id=:jamon), 0::numeric, '20×150 g descontados');
select is((select stock from stock_insumos where insumo_id=:pan), -20::numeric, 'stock puede quedar negativo');
select is((select disponibles from stock_preparados where producto_id=:jyq), 20);
select throws_ok(format('select registrar_preparacion(%L, 0)', :jyq), 'CANTIDAD_INVALIDA');
select throws_ok(format('select ajustar_stock(%L, 5, %L)', :pan, 'conteo'), 'NO_AUTORIZADO');
select throws_ok('insert into movimientos_insumo(insumo_id,cantidad,tipo) values (...)', '42501');
-- encargado
select tests.login(encargado);
select throws_ok(format('select ajustar_stock(%L, 5, %L)', :pan, ''), 'MOTIVO_REQUERIDO');
select ajustar_stock(:pan, 5, 'conteo');
select is((select stock from stock_insumos where insumo_id=:pan), 5::numeric);
select is((select en_alerta from stock_insumos where insumo_id=:queso), true, 'queso -2000 < mínimo 500');
```

(Los `:var` del pseudocódigo se resuelven con UUIDs fijos insertados al inicio del test.)

- [ ] **Step 2: Ver el fallo.** `npx supabase test db` → FAIL.
- [ ] **Step 3: Implementar la migración.**
- [ ] **Step 4: Verificar.** `npx supabase db reset && npx supabase test db` → PASS.
- [ ] **Step 5: Commit.** `feat(db): movimientos de stock, preparaciones, compras y ajustes`

---

### Task 4: Cajas y registro de ventas (precios, descuentos, clientes, idempotencia)

**Files:**
- Create: `supabase/migrations/20261128000300_ventas.sql`, `supabase/tests/ventas.test.sql`

**Interfaces:**
- Consumes: Tasks 2-3.
- Produces:
  - `cajas(abierta_por uuid, abierta_en timestamptz default now(), efectivo_inicial numeric(12,2), cerrada_por uuid null, cerrada_en timestamptz null, efectivo_contado numeric(12,2) null, resumen_cierre jsonb null, modificada_post_cierre bool default false)`, con un índice único parcial que asegura una sola fila con `cerrada_en is null`.
  - `ventas(numero bigint generated always as identity unique, caja_id, client_uuid uuid unique not null, usuario_id default auth.uid(), cliente_id null, medio_pago_id, subtotal numeric(12,2), descuento_tipo text null check in ('cupon','excepcional'), cupon_id null, descuento_modo text null check in ('porcentaje','monto'), descuento_valor numeric(12,2) null, descuento_monto numeric(12,2) default 0, descuento_motivo text null, total numeric(12,2), paga_con numeric(12,2) null, estado text default 'registrada' check in ('registrada','anulada'), editada bool default false, creado_en timestamptz default now(), anulada_por, anulada_en, motivo_anulacion)`
  - `venta_lineas(venta_id, producto_id, cantidad int check (> 0), precio_unitario numeric(12,2), extras_unitario numeric(12,2), subtotal numeric(12,2))`
  - `venta_linea_mods(linea_id, producto_id, tipo text check in ('quitar','extra'), insumo_id null, extra_id null, cantidad int default 1, precio numeric(12,2) default 0)`. `producto_id` es el producto de la línea o un componente del combo; `precio` es una copia del precio del extra al momento de la venta.
  - `abrir_caja(p_efectivo_inicial numeric) returns uuid` (`CAJA_YA_ABIERTA`). Vista `caja_actual` con la caja abierta y `abierta_por_nombre`.
  - `validar_cupon(p_codigo text) returns table(id uuid, codigo text, tipo text, valor numeric)` (`CUPON_INVALIDO` si no existe o está inactivo, `CUPON_VENCIDO` si `vence_el < hoy AR`).
  - `registrar_venta(p jsonb) returns jsonb` → `{"id","numero","total"}`. El payload:

```json
{ "client_uuid": "uuid", "medio_pago_id": "uuid", "paga_con": 5000,
  "cliente": {"nombre": "Ana", "telefono": "11 5555-1234"},
  "descuento": {"tipo":"cupon","codigo":"REDES10"}
             | {"tipo":"excepcional","modo":"porcentaje|monto","valor":10,"motivo":"..."} | null,
  "total_esperado": 4500,
  "lineas": [{ "producto_id": "uuid", "cantidad": 2,
               "mods": [{"producto_id":"uuid","tipo":"quitar","insumo_id":"uuid"},
                        {"producto_id":"uuid","tipo":"extra","extra_id":"uuid","cantidad":1}] }] }
```

  - Función interna `guardar_lineas_venta(p_venta_id uuid, p_lineas jsonb) returns numeric` (devuelve el subtotal), reutilizada por la Task 7. No tiene `grant` a `authenticated`.
  - `buscar_cliente(p_telefono text) returns table(id uuid, nombre text)`: cualquier rol; normaliza a dígitos y busca por coincidencia exacta. Sirve para sugerir el nombre al cobrar, porque la tabla `clientes` solo la lee el encargado.
  - RLS: `cajas`, `ventas`, `venta_lineas` y `venta_linea_mods` tienen `select` para cualquier perfil activo. Nadie escribe directo: solo las funciones `security definer`.
- Reglas de cálculo (la Task 10 las replica tal cual):
  - unitario = precio del producto + Σ(precio extra × cantidad de extra) sobre todos los mods de la línea;
  - subtotal de línea = unitario × cantidad, y subtotal = Σ líneas;
  - descuento porcentaje = `round(subtotal × valor / 100, 2)`, monto = valor;
  - `descuento_monto = least(descuento, subtotal)` y total = subtotal − descuento_monto.
  - `TOTAL_CAMBIO` si `total ≠ total_esperado`.
  - Si el medio es efectivo y `paga_con` viene informado y es menor que el total → `PAGO_INSUFICIENTE`.
- Reglas de validación: debe existir una caja abierta (`SIN_CAJA_ABIERTA`); al menos una línea (`PEDIDO_VACIO`); productos activos (`PRODUCTO_INACTIVO`). Un mod `quitar` solo vale para un insumo `removible` de la receta de ese `producto_id`. Un `extra` solo vale si está en `producto_extras` de ese `producto_id`. El `producto_id` del mod tiene que ser el de la línea o un componente del combo de la línea. Si algo de esto no se cumple → `MOD_INVALIDA`. Un descuento excepcional sin motivo → `MOTIVO_REQUERIDO`.
- Cliente: el teléfono se normaliza a solo dígitos. Si hay teléfono, se hace upsert por teléfono y se actualiza el nombre si viene. Si solo hay nombre, se crea un cliente sin teléfono. Si no hay ninguno de los dos, `cliente_id` queda null.
- Idempotencia: si `client_uuid` ya existe, devuelve esa venta sin crear nada.

- [ ] **Step 1: Test que falla** (`ventas.test.sql`; catálogo armado en el test: JyQ $3000 con pan, jamón y queso, tomate removible; extra "queso extra" $500 permitido para JyQ; gaseosa $1500; cupón REDES10 10 %; cupón VIEJO vencido ayer)

```sql
select throws_ok($$select registrar_venta('{...}')$$, 'SIN_CAJA_ABIERTA');
select abrir_caja(10000);
select throws_ok('select abrir_caja(1)', 'CAJA_YA_ABIERTA');
-- 2× JyQ con queso extra + 1 gaseosa = 2×3500 + 1500 = 8500; cupón 10% = 850 → 7650
select is((registrar_venta(:payload_a)->>'total')::numeric, 7650::numeric);
select is((select descuento_monto from ventas where client_uuid=:ua), 850::numeric);
select is((select precio from venta_linea_mods where tipo='extra' limit 1), 500::numeric, 'precio de extra copiado');
-- idempotencia: mismo client_uuid → misma venta
select is(registrar_venta(:payload_a)->>'id', (select id::text from ventas where client_uuid=:ua));
select is((select count(*)::int from ventas), 1);
-- total esperado distinto
select throws_ok(:payload_total_mal, 'TOTAL_CAMBIO');
-- mods inválidos: quitar jamón (no removible), extra no permitido en gaseosa
select throws_ok(:payload_quitar_jamon, 'MOD_INVALIDA');
select throws_ok(:payload_extra_gaseosa, 'MOD_INVALIDA');
-- cupones y descuentos
select throws_ok('select * from validar_cupon(''NOEXISTE'')', 'CUPON_INVALIDO');
select throws_ok('select * from validar_cupon(''viejo'')', 'CUPON_VENCIDO');
select is((select codigo from validar_cupon('redes10')), 'REDES10', 'sin distinguir mayúsculas');
select throws_ok(:payload_excepcional_sin_motivo, 'MOTIVO_REQUERIDO');
-- descuento monto mayor al subtotal → total 0
select is((registrar_venta(:payload_monto_9999_sobre_1500)->>'total')::numeric, 0::numeric);
-- efectivo insuficiente
select throws_ok(:payload_efectivo_paga_100, 'PAGO_INSUFICIENTE');
-- cliente: mismo teléfono con distinto formato → mismo cliente
select registrar_venta(:payload_tel_1155551234); select registrar_venta(:payload_tel_11_5555_1234);
select is((select count(*)::int from clientes), 1);
-- cajero encuentra el cliente por teléfono con cualquier formato
select tests.login(cajero);
select is((select nombre from buscar_cliente('(11) 5555-1234')), 'Ana');
```

- [ ] **Step 2: Ver el fallo.** `npx supabase test db` → FAIL.
- [ ] **Step 3: Implementar.** Funciones `security definer` con `set search_path = public`. `registrar_venta` exige `rol_actual() is not null` (si no, `NO_AUTORIZADO`). Por ahora no descuenta stock: la Task 5 agrega esa llamada.
- [ ] **Step 4: Verificar.** `npx supabase db reset && npx supabase test db` → PASS.
- [ ] **Step 5: Commit.** `feat(db): cajas y registro de ventas`

---

### Task 5: Descuento de stock por venta (preparados, receta, extras, combos)

**Files:**
- Create: `supabase/migrations/20261128000400_stock_venta.sql`, `supabase/tests/stock_venta.test.sql`

**Interfaces:**
- Consumes: `registrar_venta`, `venta_lineas`, `venta_linea_mods` y las tablas de movimientos.
- Produces: `aplicar_stock_venta(p_venta_id uuid) returns void` (interna) y `revertir_stock_venta(p_venta_id uuid) returns void` (interna). Esta última inserta, por insumo y por producto, el negativo de la suma neta de los movimientos con ese `venta_id`, con `tipo='correccion'`, para que la venta quede en neto cero. La migración reemplaza `registrar_venta` (`create or replace`) para que llame a `aplicar_stock_venta` después de guardar las líneas.

**Algoritmo de `aplicar_stock_venta`**, que el test no determina del todo:

```
para cada línea L:
  unidades = (tipo simple) [(L.producto_id, L.cantidad)]
           | (combo)       [(c.producto_id, L.cantidad * c.cantidad) por componente c]
  para cada (prod, n) en unidades:
    quitados = insumos de mods 'quitar' de L con producto_id = prod
    desde_preparados = 0
    si prod.de_antemano y quitados vacío:
      pg_advisory_xact_lock(hashtext(prod::text))
      desde_preparados = least(n, greatest(disponibles(prod), 0))
      si desde_preparados > 0: movimiento_preparado(prod, -desde_preparados, 'venta')
    resto = n - desde_preparados
    si resto > 0: por cada receta_item de prod con insumo no en quitados:
      movimiento_insumo(insumo, -cantidad * resto, 'venta')
    por cada mod 'extra' de L con producto_id = prod y extra.insumo_id no nulo:
      movimiento_insumo(extra.insumo_id, -extra.cantidad_insumo * mod.cantidad * n, 'venta')
```

- [ ] **Step 1: Test que falla** (JyQ de antemano: pan 1, jamón 150, queso 100, tomate 20 removible; extra queso 50 g; gaseosa no de antemano con receta "gaseosa 500" 1 unidad; Combo = 1 JyQ + 1 gaseosa)

```sql
select registrar_preparacion(:jyq, 1);
-- vende 3 JyQ con 1 preparado: 1 del preparado, 2 al momento
select registrar_venta(:tres_jyq);
select is((select disponibles from stock_preparados where producto_id=:jyq), 0, 'preparados no bajan de 0');
select is(neto_venta_insumo(:v1, :jamon), -300::numeric, '2 armados al momento');
-- "sin tomate" ignora preparados aunque haya
select registrar_preparacion(:jyq, 5); select registrar_venta(:un_jyq_sin_tomate);
select is((select disponibles from stock_preparados where producto_id=:jyq), 5);
select is(neto_venta_insumo(:v2, :tomate), 0::numeric);
select is(neto_venta_insumo(:v2, :jamon), -150::numeric);
-- extra se descuenta aunque venga de preparado
select registrar_venta(:un_jyq_con_queso_extra_x2);
select is(neto_venta_insumo(:v3, :queso), -100::numeric, '2×50 g; el sandwich salió de preparados');
-- combo × 2 descuenta componentes
select registrar_venta(:dos_combos);
select is(neto_venta_insumo(:v4, :gaseosa500), -2::numeric);
select is((select disponibles from stock_preparados where producto_id=:jyq), 2, '4 - 2');
-- revertir deja neto cero
select revertir_stock_venta(:v4);
select is(neto_venta_insumo(:v4, :gaseosa500), 0::numeric);
select is((select disponibles from stock_preparados where producto_id=:jyq), 4);
```

(`neto_venta_insumo(venta, insumo)` es un helper SQL del archivo de test: `sum(cantidad)` de `movimientos_insumo` filtrado por esa venta e insumo.)

- [ ] **Step 2: Ver el fallo.** → FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4: Verificar.** `npx supabase db reset && npx supabase test db`, con los tests de las Tasks 2-4 incluidos → PASS.
- [ ] **Step 5: Commit.** `feat(db): descuento de stock por venta con preparados y combos`

---

### Task 6: Cierre de caja

**Files:**
- Create: `supabase/migrations/20261128000500_cierre.sql`, `supabase/tests/cierre.test.sql`

**Interfaces:**
- Consumes: `cajas`, `ventas`, `medios_pago` y `stock_preparados`.
- Produces:
  - `resumen_caja(p_caja_id uuid) returns jsonb` → `{"efectivo_inicial","ventas_efectivo","efectivo_esperado","total_ventas","cantidad_ventas","total_descuentos","por_medio":[{"medio_pago_id","nombre","total","cantidad"}]}`. Excluye las ventas anuladas. `efectivo_esperado = efectivo_inicial + Σ total de ventas con medio es_efectivo`.
  - `cerrar_caja(p_caja_id uuid, p_efectivo_contado numeric, p_sobrantes jsonb) returns jsonb` (devuelve el resumen más `efectivo_contado` y `diferencia = contado − esperado`). `p_sobrantes = [{"producto_id","cantidad_real":int,"accion":"descartar"|"conservar"}]`. Por cada sobrante: si `cantidad_real ≠ disponibles`, se inserta un movimiento `ajuste` por la diferencia; si `accion = descartar` y `cantidad_real > 0`, se inserta un movimiento `desperdicio` de `-cantidad_real` con `caja_id`. Guarda `cerrada_por`, `cerrada_en`, `efectivo_contado` y `resumen_cierre`. Si la caja no está abierta → `CAJA_NO_ABIERTA`. Cualquier rol puede cerrar.

- [ ] **Step 1: Test que falla**

```sql
select abrir_caja(10000);
-- ventas: 3000 efectivo, 2000 débito, 1000 efectivo anulada (update directo con reset role en el test)
select is((resumen_caja(:caja)->>'efectivo_esperado')::numeric, 13000::numeric);
select is(jsonb_array_length(resumen_caja(:caja)->'por_medio'), 2);
select registrar_preparacion(:jyq, 4);
select is((cerrar_caja(:caja, 12800, '[{"producto_id":":jyq","cantidad_real":3,"accion":"descartar"}]')->>'diferencia')::numeric, -200::numeric);
select is((select disponibles from stock_preparados where producto_id=:jyq), 0);
select is((select -sum(cantidad)::int from movimientos_preparado where tipo='desperdicio'), 3);
select is((select abierta_por is not null and cerrada_por is not null from cajas where id=:caja), true);
select throws_ok(format('select cerrar_caja(%L, 0, ''[]'')', :caja), 'CAJA_NO_ABIERTA');
select lives_ok('select abrir_caja(0)', 'se puede abrir otra caja después del cierre');
```

- [ ] **Step 2: Ver el fallo** → FAIL. **Step 3: Implementar.** **Step 4: Verificar** con `db reset` y `test db` → PASS.
- [ ] **Step 5: Commit.** `feat(db): cierre de caja con sobrantes`

---

### Task 7: Edición y anulación de ventas con auditoría

**Files:**
- Create: `supabase/migrations/20261128000600_edicion.sql`, `supabase/tests/edicion.test.sql`

**Interfaces:**
- Consumes: `guardar_lineas_venta`, `aplicar_stock_venta`, `revertir_stock_venta` y las reglas de cálculo de la Task 4.
- Produces:
  - `auditoria(tabla text, registro_id uuid, accion text check in ('editar','anular'), usuario_id default auth.uid(), antes jsonb, despues jsonb, creado_en default now())`. Solo `select` para encargado.
  - `venta_detalle(p_venta_id uuid) returns jsonb`: la venta con `lineas[]`, cada línea con `mods[]` y nombres. La usan la auditoría y la UI.
  - `anular_venta(p_venta_id uuid, p_motivo text) returns void`: solo encargado (`NO_AUTORIZADO`), `MOTIVO_REQUERIDO`, `VENTA_ANULADA` si ya estaba anulada. Llama a `revertir_stock_venta` y audita.
  - `editar_venta(p_venta_id uuid, p jsonb) returns jsonb`: mismo payload que `registrar_venta`, sin `client_uuid`. Solo encargado, `VENTA_ANULADA`. Revierte el stock, reemplaza las líneas y los mods (las filas viejas se mueven a la auditoría y se borran de `venta_linea_*`), recalcula con los **precios actuales del catálogo**, valida `total_esperado` y vuelve a aplicar el stock. Pone `editada = true` y audita antes y después.
  - En ambas: si la caja de la venta ya está cerrada → `cajas.modificada_post_cierre = true`. `resumen_cierre` no se modifica.

- [ ] **Step 1: Test que falla**

```sql
-- como cajero
select throws_ok(:anular_v1, 'NO_AUTORIZADO');
-- como encargado
select throws_ok(format('select anular_venta(%L, %L)', :v1, ''), 'MOTIVO_REQUERIDO');
select anular_venta(:v1, 'cliente se arrepintió');
select is(neto_venta_insumo(:v1, :jamon), 0::numeric, 'stock devuelto');
select is((select estado from ventas where id=:v1), 'anulada');
select throws_ok(format('select anular_venta(%L, %L)', :v1, 'x'), 'VENTA_ANULADA');
select is((select count(*)::int from auditoria where registro_id=:v1 and accion='anular'), 1);
-- editar: 1 JyQ → 2 JyQ
select editar_venta(:v2, :payload_dos_jyq);
select is((select total from ventas where id=:v2), 6000::numeric);
select is(neto_venta_insumo(:v2, :jamon), -300::numeric);
select is((select editada from ventas where id=:v2), true);
select ok((select antes->'lineas' is not null and despues->'lineas' is not null from auditoria where registro_id=:v2));
-- editar venta de caja cerrada marca la caja y no cambia resumen_cierre
select cerrar_caja(:caja, 0, '[]'); select editar_venta(:v2, :payload_un_jyq);
select is((select modificada_post_cierre from cajas where id=:caja), true);
select is((select (resumen_cierre->>'total_ventas')::numeric from cajas where id=:caja), 6000::numeric);
```

- [ ] **Step 2: Ver el fallo** → FAIL. **Step 3: Implementar.** **Step 4: Verificar** → PASS.
- [ ] **Step 5: Commit.** `feat(db): edición y anulación de ventas con auditoría`

---

### Task 8: Funciones de reportes

**Files:**
- Create: `supabase/migrations/20261128000700_reportes.sql`, `supabase/tests/reportes.test.sql`

**Interfaces:**
- Consumes: todas las tablas anteriores.
- Produces (todas solo para encargado, `NO_AUTORIZADO`; rango `p_desde date, p_hasta date` inclusivo, en día argentino; excluyen anuladas salvo donde se indica):
  - `reporte_balance(p_desde, p_hasta) returns jsonb` → `{total_ventas, cantidad_ventas, ticket_promedio, total_descuentos, por_medio:[{nombre,total,cantidad}], anuladas:{cantidad,total}}`
  - `reporte_productos(p_desde, p_hasta) returns table(producto_id uuid, nombre text, cantidad bigint, facturacion numeric)`: por línea, con el combo como producto propio, ordenado por cantidad desc.
  - `reporte_unidades(p_desde, p_hasta) returns table(producto_id uuid, nombre text, unidades bigint)`: productos simples, incluidas las unidades dentro de combos.
  - `reporte_cajeros(p_desde, p_hasta) returns table(usuario_id uuid, nombre text, cantidad bigint, total numeric)`
  - `reporte_cajas(p_desde, p_hasta) returns table(caja_id uuid, abierta_por text, abierta_en timestamptz, cerrada_por text, cerrada_en timestamptz, efectivo_esperado numeric, efectivo_contado numeric, diferencia numeric, modificada_post_cierre bool)`
  - `reporte_descuentos(p_desde, p_hasta) returns jsonb` → `{cupones:[{codigo,usos,total}], excepcionales:[{venta_id,numero,creado_en,usuario,monto,motivo}]}`
  - `reporte_desperdicio(p_desde, p_hasta) returns table(producto_id uuid, nombre text, unidades bigint)`
  - `reporte_clientes() returns table(cliente_id uuid, nombre text, telefono text, compras bigint, total numeric, ultima_compra timestamptz)`
  - `panel_hoy() returns jsonb` → `{total_hoy, cantidad_hoy, caja: {abierta_por, abierta_en} | null, alertas_stock int}`. `alertas_stock` cuenta los insumos con `en_alerta` o `negativo`.

- [ ] **Step 1: Test que falla**

```sql
-- venta con creado_en forzado a '2026-11-29 02:30:00+00' (= 28/11 23:30 AR)
select is((reporte_balance('2026-11-28','2026-11-28')->>'cantidad_ventas')::int, 1, 'cuenta en el día argentino');
select is((reporte_balance('2026-11-29','2026-11-29')->>'cantidad_ventas')::int, 0);
select is((reporte_balance(:hoy,:hoy)->'anuladas'->>'cantidad')::int, 1);
select results_eq('select nombre, cantidad from reporte_productos(:hoy,:hoy) limit 1', $$values ('JyQ'::text, 3::bigint)$$);
select is((select unidades from reporte_unidades(:hoy,:hoy) where nombre='JyQ'), 5::bigint, '3 sueltos + 2 en combos');
select is((reporte_descuentos(:hoy,:hoy)->'excepcionales'->0->>'motivo'), 'cliente frecuente');
select is((select diferencia from reporte_cajas(:hoy,:hoy)), -200::numeric);
-- cajero
select throws_ok('select reporte_balance(current_date, current_date)', 'NO_AUTORIZADO');
```

- [ ] **Step 2: Ver el fallo** → FAIL. **Step 3: Implementar.** **Step 4: Verificar** → PASS.
- [ ] **Step 5: Commit.** `feat(db): reportes`

---

### Task 9: Gestión de usuarios (Edge Function) y datos de ejemplo

**Files:**
- Create: `supabase/functions/usuarios/index.ts`, `supabase/seed.sql`, `tests/integracion/usuarios.test.ts`

**Interfaces:**
- Produces: `POST /functions/v1/usuarios` con header `Authorization` del usuario que llama. Body:
  - `{accion:'crear', usuario, nombre, rol, password}` → `{id}`
  - `{accion:'cambiar_password', usuario_id, password}` → `{ok:true}`
  - `{accion:'activar'|'desactivar', usuario_id}` → `{ok:true}`. Desactivar pone `perfiles.activo = false` y además banea al usuario en Auth (`ban_duration: '876000h'`); activar revierte las dos cosas.
  - Solo puede llamarla un encargado activo. **Excepción de arranque:** si `perfiles` está vacía, `crear` con `rol='encargado'` se permite sin sesión.
  - Validaciones: usuario `^[a-z0-9._-]{3,30}$` (se pasa a minúsculas antes de validar), password de al menos 6 caracteres y usuario único. Los errores se devuelven como `{error:'<CODIGO>'}` con status 400/403, con los códigos `USUARIO_INVALIDO`, `PASSWORD_CORTA`, `USUARIO_EXISTE` y `NO_AUTORIZADO`.
  - Crea con `auth.admin.createUser({email: usuario+'@caja.local', password, email_confirm: true})` e inserta el perfil.
- `seed.sql`: categorías (Sandwiches, Hamburguesas, Bebidas), insumos con stock y mínimos, 4 o 5 productos con receta (incluido "Jamón y queso en pan francés", de antemano, con 150 g de jamón y 100 g de queso), 2 extras, 1 cupón `REDES10` y usuarios locales `encargado/encargado123` y `cajero/cajero123` (insertados directo en `auth.users` y `perfiles`; solo para desarrollo local).

- [ ] **Step 1: Test de integración que falla.** Usa supabase-js contra el entorno local (`SUPABASE_URL` y `SUPABASE_ANON_KEY` de `npx supabase status`). Si no hay entorno, el test se salta con `describe.skipIf`.

```ts
test('cajero no puede crear usuarios', async () => {
  const c = await loginComo('cajero','cajero123')
  const r = await c.functions.invoke('usuarios', { body: { accion:'crear', usuario:'nuevo', nombre:'N', rol:'cajero', password:'123456' } })
  expect(r.error?.context.status).toBe(403)
})
test('encargado crea un cajero que puede iniciar sesión', async () => { /* crear 'maria' y luego signInWithPassword('maria@caja.local') ok */ })
test('usuario desactivado no puede iniciar sesión', async () => { /* desactivar 'maria'; signIn → error */ })
test('usuario inválido', async () => { /* usuario 'a b' → 400 USUARIO_INVALIDO */ })
```

- [ ] **Step 2: Ver el fallo.** `npx supabase db reset`, `npx supabase functions serve` (en segundo plano) y `npm test -- --run tests/integracion` → FAIL.
- [ ] **Step 3: Implementar la función y el seed.**
- [ ] **Step 4: Verificar** → PASS. `npx supabase test db` sigue en PASS.
- [ ] **Step 5: Commit.** `feat: gestión de usuarios y datos de ejemplo`

---

### Task 10: Lógica del pedido en el frontend

**Files:**
- Create: `src/domain/pedido.ts`, `src/domain/pedido.test.ts`, `src/lib/uuid.ts`

**Interfaces:**
- Consumes: `redondear2` (Task 1) y el payload de `registrar_venta` (Task 4).
- Produces:

```ts
export type ExtraCatalogo = { id: string; nombre: string; precio: number }
export type Removible = { insumoId: string; nombre: string }
export type ComponenteCatalogo = { productoId: string; nombre: string; cantidad: number; removibles: Removible[]; extras: ExtraCatalogo[] }
export type ProductoCatalogo = { id: string; nombre: string; categoriaId: string | null; precio: number;
  tipo: 'simple' | 'combo'; deAntemano: boolean; removibles: Removible[]; extras: ExtraCatalogo[]; componentes: ComponenteCatalogo[] }
export type ModPedido = { productoId: string; tipo: 'quitar'; insumoId: string }
                      | { productoId: string; tipo: 'extra'; extraId: string; cantidad: number }
export type LineaPedido = { key: string; producto: ProductoCatalogo; cantidad: number; mods: ModPedido[] }
export type DescuentoPedido = null
  | { tipo: 'cupon'; codigo: string; modo: 'porcentaje' | 'monto'; valor: number }
  | { tipo: 'excepcional'; modo: 'porcentaje' | 'monto'; valor: number; motivo: string }
export type Pedido = { lineas: LineaPedido[]; descuento: DescuentoPedido }
export type Totales = { subtotal: number; descuento: number; total: number }

pedidoVacio(): Pedido
agregarProducto(p: Pedido, producto: ProductoCatalogo): Pedido   // suma 1 a una línea del mismo producto SIN mods; si no hay, crea una línea nueva
cambiarCantidad(p: Pedido, key: string, cantidad: number): Pedido // <= 0 elimina la línea
eliminarLinea(p: Pedido, key: string): Pedido
alternarQuitar(p: Pedido, key: string, productoId: string, insumoId: string): Pedido
cambiarExtra(p: Pedido, key: string, productoId: string, extraId: string, cantidad: number): Pedido // 0 lo saca
aplicarDescuento(p: Pedido, d: DescuentoPedido): Pedido
precioUnitario(l: LineaPedido): number
subtotalLinea(l: LineaPedido): number
calcularTotales(p: Pedido): Totales          // mismas reglas que la Task 4
calcularVuelto(total: number, pagaCon: number | null): number | null // null si pagaCon es null o < total
aPayloadVenta(p: Pedido, datos: { clientUuid: string; medioPagoId: string; pagaCon: number | null;
  cliente: { nombre: string | null; telefono: string | null } | null }): Record<string, unknown>  // forma JSON de la Task 4; total_esperado = calcularTotales(p).total
```

`src/lib/uuid.ts` expone `nuevoUuid(): string` (`crypto.randomUUID()`).

- [ ] **Step 1: Test que falla.** Usar los mismos números que la Task 4 para garantizar que el cálculo del frontend y el de la base coinciden.

```ts
const jyq = prod({ id:'jyq', precio:3000, extras:[{id:'qx',nombre:'Queso extra',precio:500}], removibles:[{insumoId:'tom',nombre:'Tomate'}] })
const gas = prod({ id:'gas', precio:1500 })
test('agregar el mismo producto sin mods suma cantidad', () => {
  const p = agregarProducto(agregarProducto(pedidoVacio(), jyq), jyq)
  expect(p.lineas).toHaveLength(1); expect(p.lineas[0].cantidad).toBe(2)
})
test('si la línea tiene mods, agregar crea una línea nueva', () => { /* alternarQuitar y luego agregar → 2 líneas */ })
test('caso de la Task 4: 8500 − 10% = 7650', () => {
  let p = agregarProducto(agregarProducto(pedidoVacio(), jyq), jyq)
  p = cambiarExtra(p, p.lineas[0].key, 'jyq', 'qx', 1)
  p = agregarProducto(p, gas)
  p = aplicarDescuento(p, { tipo:'cupon', codigo:'REDES10', modo:'porcentaje', valor:10 })
  expect(calcularTotales(p)).toEqual({ subtotal: 8500, descuento: 850, total: 7650 })
})
test('quitar no cambia precio', () => { /* alternarQuitar → subtotal 3000 */ })
test('descuento monto no deja total negativo', () => { /* monto 9999 sobre 1500 → total 0, descuento 1500 */ })
test('porcentaje redondea a 2 decimales', () => { /* 3333 × 10% → 333.3 */ })
test('cantidad 0 elimina la línea', () => {})
test('vuelto', () => { expect(calcularVuelto(7650, 10000)).toBe(2350); expect(calcularVuelto(7650, 5000)).toBeNull() })
test('payload', () => { /* aPayloadVenta → lineas[0].mods[0] = {producto_id:'jyq',tipo:'extra',extra_id:'qx',cantidad:1}; total_esperado 7650 */ })
```

- [ ] **Step 2: Ver el fallo.** `npm test -- --run src/domain` → FAIL.
- [ ] **Step 3: Implementar.** Funciones puras e inmutables. Las `key` se generan con `nuevoUuid()`.
- [ ] **Step 4: Verificar** → PASS.
- [ ] **Step 5: Commit.** `feat: lógica de pedido en frontend`

---

### Task 11: Sesión, roles, navegación y acceso a datos

**Files:**
- Create: `src/lib/supabase.ts`, `src/lib/errores.ts`, `src/auth/usuario.ts`, `src/auth/AuthProvider.tsx`, `src/auth/LoginPage.tsx`, `src/auth/RequiereRol.tsx`, `src/ui/Layout.tsx`, `src/App.tsx` (rutas)
- Test: `src/auth/usuario.test.ts`, `src/lib/errores.test.ts`, `src/auth/RequiereRol.test.tsx`, `src/auth/LoginPage.test.tsx`

**Interfaces:**
- Produces:
  - `supabase` (cliente creado con `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`).
  - `usuarioAEmail(usuario: string): string`.
  - `mensajeError(e: unknown): string`. Busca un código conocido en `e.message` y devuelve un texto en español. Para errores de red (`TypeError`/`fetch`) devuelve "Sin conexión. Revisá internet y probá de nuevo."; para JWT vencido, "Tu sesión venció. Volvé a ingresar."; en cualquier otro caso, "Ocurrió un error. Probá de nuevo." Cada código de la Task 2 tiene su texto, escrito con la skill `design:ux-copy`.
  - `type Perfil = { id: string; usuario: string; nombre: string; rol: 'cajero'|'encargado' }`.
  - `useSesion(): { perfil: Perfil | null; cargando: boolean; iniciarSesion(usuario: string, password: string): Promise<void>; cerrarSesion(): Promise<void> }`. Si el perfil no existe o está inactivo, cierra la sesión.
  - `<RequiereRol rol="encargado">`: redirige a `/caja` si el rol no alcanza, y a `/login` si no hay sesión.
  - Rutas: `/login`, `/caja`, `/caja/cierre`, `/stock`, `/ventas`, `/ventas/:id`, `/admin/{categorias,insumos,extras,productos,cupones,medios-pago,usuarios}`, `/reportes` y `/clientes`. Admin, reportes y clientes son solo para encargado; `/ventas` es para todos, pero editar y anular solo para encargado.
  - `Layout`: barra superior negra (`tinta`) con el logo, nombre del usuario y caja abierta o cerrada, y navegación con botones grandes según el rol. En tablet y celular la navegación pasa abajo.
  - `QueryClientProvider` en `main.tsx`.

- [ ] **Step 1: Tests que fallan**

```ts
expect(usuarioAEmail('  Maria ')).toBe('maria@caja.local')
expect(mensajeError(new Error('TOTAL_CAMBIO'))).toMatch(/precio/i)
expect(mensajeError(new TypeError('Failed to fetch'))).toMatch(/conexión/i)
// RequiereRol: con perfil cajero en /admin/productos se ve la ruta /caja
// LoginPage: credenciales malas → muestra "Usuario o contraseña incorrectos"; el botón Ingresar se deshabilita mientras carga
```

- [ ] **Step 2: Ver el fallo.** `npm test -- --run src/auth src/lib` → FAIL.
- [ ] **Step 3: Implementar.** El login es una pantalla centrada con el logo, campos grandes y botón `exito` grande.
- [ ] **Step 4: Verificar.** Tests en PASS. Con `npx supabase start` y `npm run dev`, entrar como `cajero/cajero123` muestra la navegación de cajero.
- [ ] **Step 5: Commit.** `feat: sesión, roles y navegación`

---

### Task 12: Apertura y cierre de caja (UI)

**Files:**
- Create: `src/api/caja.ts`, `src/features/caja/AperturaCaja.tsx`, `src/features/caja/CierreCaja.tsx`
- Test: `src/features/caja/CierreCaja.test.tsx`, `src/features/caja/AperturaCaja.test.tsx`

**Interfaces:**
- Consumes: `abrir_caja`, `caja_actual`, `resumen_caja`, `cerrar_caja` y `stock_preparados`.
- Produces: `useCajaActual(): UseQueryResult<{ id: string; abiertaPorNombre: string; abiertaEn: string } | null>`, `abrirCaja(efectivo: number)`, `obtenerResumenCaja(id)`, `cerrarCaja(id, contado, sobrantes)`. `/caja` muestra `AperturaCaja` si no hay caja abierta.
- `CierreCaja` muestra totales por medio de pago, efectivo esperado, un campo para lo contado con diferencia en vivo ("Cuadra" en verde, "Sobran $ X" en miga, "Faltan $ X" en peligro), la lista de preparados sobrantes con cantidad editable y un selector Descartar/Conservar (por defecto Descartar), y el botón "Cerrar caja" con un paso de confirmación dentro de un `Dialogo`. Después de cerrar, muestra el resumen final.

- [ ] **Step 1: Tests que fallan** (con `api/caja` mockeado)

```tsx
// esperado 13000: escribir 12800 → "Faltan $ 200"; 13100 → "Sobran $ 100"; 13000 → "Cuadra"
// el sobrante de JyQ (3) aparece con "Descartar" elegido; confirmar llama cerrarCaja(id, 12800, [{producto_id:'jyq', cantidad_real:3, accion:'descartar'}])
// AperturaCaja: confirmar con 10000 llama abrirCaja(10000); si responde CAJA_YA_ABIERTA muestra el mensaje y refresca
```

- [ ] **Step 2: Ver el fallo** → FAIL. **Step 3: Implementar.** **Step 4: Verificar** → PASS, y probar a mano contra Supabase local.
- [ ] **Step 5: Commit.** `feat: apertura y cierre de caja`

---

### Task 13: Pantalla de venta

**Files:**
- Create: `src/api/catalogo.ts`, `src/api/ventas.ts`, `src/features/venta/{PantallaVenta,GrillaProductos,PanelPedido,EditorLinea,DialogoDescuento,DialogoCobro}.tsx`
- Test: `src/features/venta/PantallaVenta.test.tsx`

**Interfaces:**
- Consumes: `pedido.ts` (Task 10), `mensajeError`, `useCajaActual`, `validar_cupon` y `registrar_venta`.
- Produces:
  - `obtenerCatalogo(): Promise<{ categorias: {id,nombre}[]; productos: ProductoCatalogo[]; mediosPago: {id,nombre,esEfectivo}[]; preparados: Record<string, number> }>` (solo activos, ordenados por `orden`). Hook `useCatalogo()`.
  - `validarCupon(codigo): Promise<{codigo, modo, valor}>`, `buscarCliente(telefono): Promise<{id, nombre} | null>` y `registrarVenta(payload): Promise<{id, numero, total}>`.
  - En `DialogoCobro`, al salir del campo teléfono se llama a `buscarCliente`. Si encuentra a alguien y el nombre está vacío, lo completa.
- Comportamiento:
  - Pantalla dividida: grilla de productos con pestañas de categoría (izquierda, unos 2/3) y panel de pedido (derecha). En celular, el panel es una hoja inferior.
  - Las tarjetas de producto son grandes, con nombre, precio y la insignia "N hechos" cuando `deAntemano`.
  - Tocar una línea abre `EditorLinea` con cantidad (+/−), los removibles como botones "Sin X" y los extras con +/− y precio. En combos aparece una sección por componente.
  - El subtotal y el total (≥ 48 px) se recalculan en cada cambio con una animación breve del número.
  - `DialogoDescuento` tiene una pestaña Cupón (código → `validarCupon`) y una pestaña Excepcional (% o $, valor y motivo obligatorio). También permite quitar el descuento.
  - `DialogoCobro` muestra los medios de pago como botones grandes, "Paga con" con atajos (justo, $1.000, $2.000, $5.000, $10.000, $20.000) y el vuelto en grande para efectivo, y los campos opcionales de nombre y teléfono.
  - Confirmar genera un `clientUuid` **una sola vez por pedido**, que se reutiliza en los reintentos. El botón queda deshabilitado mientras la venta está pendiente.
  - Si la venta sale bien: muestra "Venta #N registrada" unos 2 s, vacía el pedido y refresca preparados.
  - Si hay error: muestra `mensajeError` y **conserva el pedido**. Si el error es `TOTAL_CAMBIO`, refresca el catálogo, reemplaza los productos de las líneas por sus versiones nuevas y muestra el total nuevo. Si es `SIN_CAJA_ABIERTA`, ofrece ir a abrir caja sin perder el pedido.

- [ ] **Step 1: Tests que fallan** (`api` mockeado; catálogo: JyQ $3000 con queso extra $500 y "Sin tomate", gaseosa $1500)

```tsx
test('subtotal se actualiza a cada paso y total al final', async () => {
  // tocar JyQ → total "$ 3.000"; tocar JyQ → "$ 6.000"; abrir línea, +Queso extra → "$ 7.000"; tocar Gaseosa → "$ 8.500"
})
test('cupón aplica 10%', async () => { /* validarCupon resuelve porcentaje 10 → total "$ 7.650" y fila "Descuento -$ 850" */ })
test('excepcional exige motivo', async () => { /* Aplicar deshabilitado sin motivo */ })
test('efectivo muestra vuelto', async () => { /* paga con 10000 → "Vuelto $ 2.350" */ })
test('teléfono conocido completa el nombre', async () => { /* buscarCliente resuelve {nombre:'Ana'} → campo nombre = "Ana" */ })
test('doble toque en Confirmar envía una sola venta', async () => { /* dos clicks → registrarVenta llamado 1 vez */ })
test('error de red conserva el pedido y permite reintentar con el mismo client_uuid', async () => {
  // 1ª llamada rechaza TypeError → mensaje "Sin conexión…", las líneas siguen; reintento → mismo client_uuid en el payload
})
test('TOTAL_CAMBIO recarga catálogo y conserva líneas', async () => {})
test('éxito vacía el pedido y muestra el número', async () => { /* "Venta #12 registrada" */ })
test('payload enviado coincide con aPayloadVenta', async () => {})
```

- [ ] **Step 2: Ver el fallo** → FAIL.
- [ ] **Step 3: Implementar.** Cargar `design:design-system` y `design:ux-copy`. Respetar los tamaños de Global Constraints. El estado del pedido vive en `PantallaVenta` (`useState<Pedido>`).
- [ ] **Step 4: Verificar.** Tests en PASS. A mano contra la base local, cargar el caso de la Task 4 y comprobar que la venta queda con total 7650 y el stock descontado.
- [ ] **Step 5: Commit.** `feat: pantalla de venta`

---

### Task 14: Stock (vista, preparaciones, compras, ajustes)

**Files:**
- Create: `src/api/stock.ts`, `src/features/stock/{StockPage,FormPreparacion,FormCompra,FormAjuste}.tsx`
- Test: `src/features/stock/StockPage.test.tsx`

**Interfaces:**
- Consumes: `stock_insumos`, `stock_preparados`, `registrar_preparacion`, `registrar_compra`, `ajustar_stock` y `movimientos_insumo`.
- Produces: en `src/api/stock.ts`: `useStockInsumos()`, `useStockPreparados()`, `registrarPreparacion(productoId: string, cantidad: number)`, `registrarCompra(insumoId: string, cantidad: number, motivo?: string)`, `ajustarStock(insumoId: string, stockContado: number, motivo: string)` y `obtenerMovimientos(insumoId: string)`. `/stock` con dos pestañas:
  - **Preparados de hoy:** tarjetas con disponibles y un botón grande "Registrar preparación".
  - **Insumos:** tabla o lista con stock y unidad. Las alertas aparecen arriba, resaltadas en miga si están bajo el mínimo y en peligro si están en negativo. Botón "Cargar compra" para todos y "Ajustar" solo para encargado. Al tocar un insumo se ve su historial de movimientos (los últimos 50).
  - Las cantidades se muestran con su unidad: `1.500 g`, `12 u`.

- [ ] **Step 1: Tests que fallan**

```tsx
// insumo con stock 200 y mínimo 500 aparece primero, con el texto "Bajo mínimo"; uno con -20 muestra "Negativo"
// cajero: no ve "Ajustar"; encargado: sí
// FormPreparacion con JyQ y 20 llama registrarPreparacion('jyq', 20) y refresca
// FormAjuste sin motivo: botón deshabilitado
```

- [ ] **Step 2: FAIL. Step 3: Implementar. Step 4: PASS** y prueba manual.
- [ ] **Step 5: Commit.** `feat: pantalla de stock`

---

### Task 15: Administración del catálogo

**Files:**
- Create: `src/api/admin.ts`, `src/features/admin/{CategoriasAdmin,InsumosAdmin,ExtrasAdmin,ProductosAdmin,EditorProducto,CuponesAdmin,MediosPagoAdmin}.tsx`
- Test: `src/features/admin/EditorProducto.test.tsx`, `src/features/admin/CuponesAdmin.test.tsx`

**Interfaces:**
- Consumes: las tablas de la Task 2, con insert y update directos por supabase-js (la RLS limita a encargado).
- Produces:
  - Cada pantalla es una lista con "Nuevo", edición en un panel y un interruptor Activo/Inactivo. No hay botón de borrar.
  - `EditorProducto`: nombre, categoría, precio, tipo (Simple/Combo) y "Se prepara de antemano". Si es simple, editor de **receta** (insumo + cantidad en su unidad + "se puede sacar") y casillas de extras permitidos. Si es combo, editor de **componentes** (solo productos simples + cantidad).
  - El guardado reemplaza `receta_items`, `producto_extras` o `combo_componentes` del producto (delete e insert de esas filas de relación, que no tienen historial).
  - Validaciones de UI: precio ≥ 0, cantidad de receta > 0, combo con al menos un componente.
  - `CuponesAdmin`: código (se guarda en mayúsculas), tipo, valor y vencimiento opcional, con un indicador "Vencido" o "Activo".

- [ ] **Step 1: Tests que fallan**

```tsx
// crear "Jamón y queso" con receta pan 1 u, jamón 150 g, queso 100 g (removible no), tomate 20 g (removible sí) → guardarProducto recibe esa receta
// tipo Combo oculta receta y muestra componentes; el selector de componentes no lista combos
// guardar combo sin componentes → mensaje "Agregá al menos un producto al combo"
// cupón con código "redes10" se guarda como "REDES10"; porcentaje 150 → error de validación
```

- [ ] **Step 2: FAIL. Step 3: Implementar. Step 4: PASS**, y crear un producto nuevo a mano y venderlo en `/caja`.
- [ ] **Step 5: Commit.** `feat: administración del catálogo`

---

### Task 16: Usuarios, ventas (listado, edición, anulación) y clientes

**Files:**
- Create: `src/features/admin/UsuariosAdmin.tsx`, `src/features/ventas/{ListadoVentas,DetalleVenta}.tsx`, `src/features/reportes/ClientesPage.tsx`; extender `src/api/ventas.ts` y `src/api/admin.ts`
- Test: `src/features/ventas/DetalleVenta.test.tsx`, `src/features/admin/UsuariosAdmin.test.tsx`

**Interfaces:**
- Consumes: la Edge Function `usuarios`, `venta_detalle`, `editar_venta`, `anular_venta`, `reporte_clientes` y `pedido.ts`.
- Produces:
  - `UsuariosAdmin`: lista (usuario, nombre, rol y activo), crear usuario, cambiar contraseña y activar o desactivar.
  - `ListadoVentas`: ventas de hoy por defecto, con filtro de fecha. Muestra número, hora, cajero, medio, total y las marcas "Editada", "Anulada" y "Con descuento".
  - `DetalleVenta`: detalle completo. Para encargado, "Editar" carga la venta en un `Pedido` (reusa `EditorLinea` y `PanelPedido`) y guarda con `editar_venta`, avisando "Se recalcula con los precios actuales" si el total cambia. "Anular" pide motivo en un `Dialogo`. Al final, la auditoría de la venta.
  - `ClientesPage`: lista de `reporte_clientes` con búsqueda por nombre o teléfono.

- [ ] **Step 1: Tests que fallan**

```tsx
// cajero ve detalle sin botones Editar/Anular
// Anular sin motivo: confirmar deshabilitado; con motivo llama anularVenta(id, motivo)
// Editar: cambiar cantidad 1→2 y guardar llama editarVenta(id, payload con cantidad 2 y total_esperado 6000)
// UsuariosAdmin: crear con usuario "a b" muestra el mensaje de USUARIO_INVALIDO devuelto por la función
```

- [ ] **Step 2: FAIL. Step 3: Implementar. Step 4: PASS.**
- [ ] **Step 5: Commit.** `feat: usuarios, gestión de ventas y clientes`

---

### Task 17: Reportes y panel de hoy

**Files:**
- Create: `src/api/reportes.ts`, `src/features/reportes/{ReportesPage,PanelHoy}.tsx` y una sección por reporte
- Test: `src/features/reportes/ReportesPage.test.tsx`

**Interfaces:**
- Consumes: las funciones de la Task 8.
- Produces: `/reportes` con `PanelHoy` arriba (total del día en grande, cantidad de ventas, quién tiene la caja abierta y alertas de stock con link a `/stock`) y un selector de rango (Hoy, Ayer, Últimos 7 días, Este mes, Personalizado). Secciones:
  - Balance, con barras por medio de pago.
  - Más vendidos (cantidad y facturación).
  - Unidades (incluye combos).
  - Por cajero.
  - Cajas, con la diferencia coloreada y la marca "modificada después del cierre".
  - Descuentos: cupones y listado de excepcionales con motivo.
  - Desperdicio.

  Cargar la skill `dataviz` antes de hacer los gráficos. Todo tiene que ser legible en celular.

- [ ] **Step 1: Tests que fallan**

```tsx
// rango "Ayer" llama reporteBalance(ayer, ayer) con fechas en zona AR
// panel muestra "$ 125.000" en grande y "Caja abierta por María"
// listado de excepcionales muestra el motivo
```

- [ ] **Step 2: FAIL. Step 3: Implementar. Step 4: PASS**, y prueba manual con el seed.
- [ ] **Step 5: Commit.** `feat: reportes y panel de hoy`

---

### Task 18: Revisión de diseño, accesibilidad y publicación

**Files:**
- Modify: componentes según hallazgos
- Create: `README.md` (cómo levantar el entorno local, crear el primer encargado y publicar)

- [ ] **Step 1: Revisión.** Cargar `design:accessibility-review` y `design:design-critique`. Recorrer `/login`, `/caja`, el cobro, el cierre, `/stock` y `/reportes` en 1280×800 (notebook), 1024×768 (tablet) y 390×844 (celular), usando la skill `run` o Chrome. Verificar los tamaños mínimos y el contraste AA de los colores de marca (texto blanco sobre `#2B4C95` y texto negro sobre `#F5B82E`). Corregir lo que aparezca.
- [ ] **Step 2: Suite completa.** `npx supabase db reset && npx supabase test db && npm test -- --run && npm run build` → todo en PASS.
- [ ] **Step 3: Commit.** `chore: ajustes de diseño y accesibilidad`
- [ ] **Step 4: Publicación (confirmar con el usuario antes de cada acción externa).** Crear el proyecto Supabase en la nube y correr `npx supabase link`, `npx supabase db push` y `npx supabase functions deploy usuarios`. **No** correr `seed.sql` en producción. Crear el primer encargado con la excepción de arranque de la Edge Function. Publicar el frontend en Vercel o Netlify con las variables `VITE_SUPABASE_*`. Recomendar al dueño el plan pago de Supabase por las copias de seguridad (spec §3).
- [ ] **Step 5: Verificación en producción.** Iniciar sesión, abrir caja, hacer una venta de prueba, anularla y cerrar caja, y ver el panel desde el celular.
