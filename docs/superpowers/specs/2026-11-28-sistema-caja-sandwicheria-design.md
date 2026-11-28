# Sistema de caja y stock — Sandwichería — Diseño

Fecha: 2026-11-28
Estado: borrador para aprobación

## 1. Intención y por qué

Hoy el local registra todo en una hoja escrita a mano: qué compra cada cliente, cuánto paga y con qué medio. El stock se controla mirando lo que hay. Se pierden datos, no hay forma de ver balances ni productos más vendidos, y no se sabe quién abrió o cerró la caja.

El objetivo es reemplazar la hoja por un sistema que el personal use en el mostrador (notebook o tablet) y que los dueños puedan consultar desde cualquier lugar (celular o computadora), con:

- carga rápida de pedidos con botones, al estilo de las cajas de comida rápida, con modificación de ingredientes y subtotal en vivo;
- apertura y cierre de caja por usuario;
- stock de insumos descontado automáticamente por receta (en gramos o unidades) y stock de sandwiches preparados del día;
- reportes: balances, productos más vendidos, descuentos y stock.

**Éxito** = el local deja de usar la hoja: cada venta queda registrada con su medio de pago, el cierre de caja cuadra o muestra la diferencia, y el dueño ve desde su casa cómo va el día y qué insumos faltan.

## 2. Objetivos, no-objetivos y anti-objetivos

**Objetivos**
- Registrar ventas con productos, modificaciones, descuento, medio de pago y cliente opcional.
- Abrir y cerrar caja con conteo de efectivo y registro de quién lo hizo.
- Gestionar productos, recetas, ingredientes extra, insumos, stock, cupones y usuarios.
- Descontar stock automáticamente según la receta y según los preparados.
- Reportes de ventas, productos, descuentos, cajas y stock.
- Guardar clientes opcionales (nombre y teléfono) para promociones futuras.

**No-objetivos (fuera de esta versión)**
- Factura electrónica o tickets fiscales (ARCA/AFIP).
- Impresión de tickets o comandas de cocina.
- Varias sucursales.
- Funcionamiento sin internet.
- Envío de promociones a clientes (solo se guardan los datos).
- Pago dividido en varios medios para un mismo pedido.
- Pedidos online hechos por los clientes.

**Anti-objetivos (sería un fracaso aunque funcione)**
- Que cargar un pedido sea más lento que anotarlo a mano. La pantalla de caja tiene que permitir un pedido típico en pocos toques.
- Que los números no cierren: ventas, caja y stock tienen que ser consistentes entre sí. Toda corrección debe quedar registrada.
- Que se pierdan datos: nada se borra físicamente, ventas y movimientos se anulan o corrigen dejando rastro.
- Que el personal se quede sin poder vender porque el stock en el sistema dice cero (ver 5.4).

## 3. Restricciones

- Se usa en notebook y tablet en el local, y en celular o computadora desde fuera. El diseño tiene que ser responsive y usable con el dedo en tablet.
- La conexión del local es buena: el sistema requiere internet.
- Un solo local.
- Idioma de la interfaz: español (Argentina). Moneda: pesos argentinos (ARS), sin decimales visibles en precios salvo que se necesiten. Zona horaria: America/Argentina/Buenos_Aires. Los "días" de los reportes se calculan en esa zona.
- Costo bajo: tiene que poder funcionar en los planes gratuitos de los servicios elegidos. Se recomienda el plan pago de Supabase (unos US$25 por mes) cuando esté en uso real, por las copias de seguridad.

## 4. Enfoques considerados

| Enfoque | A favor | En contra |
|---|---|---|
| **A. App web propia + Supabase** (elegido) | A medida de lo definido. Lo más rápido de construir. Base de datos, inicio de sesión y acceso remoto ya resueltos. | Dependencia de Supabase. El plan gratis no incluye copias automáticas. |
| B. App web propia + servidor propio | Control total, sin proveedor. | Casi el doble de trabajo y más mantenimiento, innecesario para un local. |
| C. Sistema de caja gastronómico existente (por ejemplo Fudo) | Funciona de inmediato. | Costo mensual permanente. Hay que adaptarse a su forma de manejar recetas, preparados y cupones. |

Se descartó Google Sheets con formularios: no permite una pantalla de caja rápida ni subtotal en vivo.

**Elegido: A**, por el dueño, porque construye exactamente lo definido con el menor trabajo y costo.

## 5. Diseño funcional

### 5.1 Usuarios y roles

- Cada persona entra con **usuario y contraseña** propios.
- **Cajero:** carga ventas, aplica cupones y descuentos excepcionales, registra preparaciones, **carga compras o ingresos de mercadería**, abre y cierra caja, carga clientes. Ve el stock, pero no puede hacer ajustes manuales.
- **Encargado:** todo lo del cajero, más editar o anular ventas, gestionar productos, recetas, ingredientes, insumos, stock, cupones, medios de pago y usuarios, y ver todos los reportes.
- Un encargado puede desactivar usuarios, pero no borrarlos, para que el historial siga mostrando quién hizo cada cosa.

### 5.2 Caja (sesión de caja)

- **Apertura:** un usuario abre la caja indicando el efectivo inicial. Se guarda quién la abrió y cuándo.
- Puede haber **una sola caja abierta a la vez** (un local, un punto de cobro). Varios equipos pueden cargar ventas en esa misma caja al mismo tiempo.
- **No se puede vender sin una caja abierta.**
- **Cierre:** un usuario (puede ser otro distinto al que la abrió) cierra la caja. El sistema muestra:
  - efectivo esperado = efectivo inicial + ventas en efectivo − vueltos (las ventas se registran por el total, el vuelto se calcula y no se registra aparte);
  - totales por medio de pago;
  - cantidad de ventas y total de descuentos.
  El cajero carga el **efectivo contado** y queda guardada la **diferencia**. Se guarda quién la cerró y cuándo.
- Al cerrar, se registran los **preparados sobrantes** del día (ver 5.4).
- Una vez cerrada, los totales del cierre quedan congelados. Si después un encargado edita una venta de esa caja, la caja se marca como **"modificada después del cierre"** y el reporte muestra los totales originales y los actuales.

### 5.3 Pantalla de venta

```
┌───────────────────────────────────────────┬────────────────────────┐
│ [Sandwiches] [Hamburguesas] [Bebidas] ... │ PEDIDO                 │
│                                           │ 1× Jamón y queso  $X   │
│  ┌─────────┐ ┌─────────┐ ┌─────────┐      │    + queso extra  $Y   │
│  │ Jamón y │ │ Milanesa│ │ Crudo y │      │    sin tomate          │
│  │ queso   │ │         │ │ queso   │      │ 2× Coca 500     $Z     │
│  │ (12 hech│ │         │ │ (3 hech)│      │ ────────────────────   │
│  └─────────┘ └─────────┘ └─────────┘      │ Subtotal        $...   │
│                                           │ Descuento      −$...   │
│                                           │ TOTAL           $...   │
│                                           │ [Cupón] [Desc. excep.] │
│                                           │ [ COBRAR ]             │
└───────────────────────────────────────────┴────────────────────────┘
```

- Productos agrupados por **categoría**, en botones grandes. Los productos de preparación anticipada muestran cuántos preparados quedan.
- Al tocar un producto se agrega al pedido. Al tocar una línea del pedido se puede:
  - cambiar la cantidad;
  - **sacar** ingredientes de su receta (por ejemplo "sin tomate"); sacar no cambia el precio;
  - **agregar** ingredientes extra permitidos para ese producto, cada uno con su precio;
  - eliminar la línea.
- El **subtotal** se actualiza con cada acción. El **total** (subtotal − descuento) se ve siempre.
- **Cobrar:** se elige el medio de pago. Si es efectivo, se ingresa con cuánto paga el cliente y se muestra el vuelto. Campos opcionales: **nombre** y **teléfono** del cliente.
- Al confirmar, la venta se guarda entera de una vez (venta, líneas, descuento, pago y movimientos de stock), y la pantalla queda lista para el siguiente pedido.

### 5.4 Stock: insumos, recetas y preparados

**Insumos** (pan francés, jamón, queso, tomate, gaseosa…):
- Cada insumo tiene nombre, **unidad** (g, ml o unidad), stock actual y **stock mínimo**. Si baja del mínimo, se marca en alerta.
- El stock cambia solo mediante **movimientos** registrados: compra o ingreso, consumo por venta, consumo por preparación, ajuste manual (con motivo) y anulación. El stock actual es la suma de los movimientos, y siempre se puede ver el historial.

**Productos:**
- Nombre, categoría, precio, activo o inactivo y **receta**: lista de insumos con cantidad (por ejemplo 1 unidad de pan francés, 150 g de jamón, 100 g de queso).
- Marca **"se prepara de antemano"** (sí o no).
- Ingredientes que se pueden **sacar**: cualquier insumo de la receta marcado como removible.
- **Ingredientes extra** permitidos: de una lista común de extras.
- Productos sin receta (por ejemplo una bebida que se revende) consumen su propio insumo, 1 unidad, o pueden no llevar control de stock.

**Combos** (hoy no se venden; el sistema queda listo para usarlos):
- Un producto puede ser de tipo **combo**: tiene precio propio y una lista fija de **componentes** (otros productos con cantidad, por ejemplo 1 jamón y queso + 1 gaseosa 500).
- Se vende como una sola línea con el precio del combo. El stock se descuenta **por cada componente**, aplicando a cada uno la regla de venta de abajo (preparado o al momento).
- Los ingredientes de cada componente se pueden sacar y agregar igual que en un producto suelto. Los extras suman su precio al combo.
- Un combo no puede contener otro combo.
- En "productos más vendidos" el combo aparece como producto propio. Las unidades de sus componentes también se suman en un reporte de "unidades vendidas por producto (incluye combos)".
- Hasta que se cree el primer combo, no cambia nada en la caja.

**Ingredientes extra:**
- Nombre, precio e insumo que consume con su cantidad (por ejemplo "queso extra" = 50 g de queso, $X).

**Preparados del día** (solo productos "de antemano"):
- El personal registra una **preparación**: producto y cantidad (por ejemplo 20 de jamón y queso). Se descuentan los insumos de la receta × cantidad y se suman 20 al stock de preparados.
- **Regla de venta**. Para cada unidad vendida:
  - si el producto es "de antemano", hay preparados disponibles y la línea **no tiene ingredientes sacados**, se descuenta 1 preparado y no se descuentan insumos de la receta;
  - si no, se descuentan los insumos de la receta (menos los sacados), es decir, se armó al momento;
  - los extras siempre descuentan su insumo.
  Esto cubre la mezcla de hechos y al momento: cuando se acaban los preparados, el sistema pasa solo a descontar insumos.
- **Sobrantes:** al cerrar la caja se muestra cuántos preparados quedan. El cajero confirma o corrige la cantidad y elige para cada producto si se **descarta** (desperdicio) o **pasa al día siguiente**. Lo descartado queda como desperdicio en los reportes.
- **El stock puede quedar negativo.** El sistema nunca bloquea una venta por stock: si el stock está mal cargado, frenar la venta perjudica más que un número negativo. Los negativos se muestran resaltados para corregirlos con un ajuste.

### 5.5 Descuentos

- Máximo **un descuento por venta**.
- **Cupón:** el encargado crea cupones con código (sin distinguir mayúsculas), tipo (porcentaje o monto fijo), valor, fecha de vencimiento opcional y activo o inactivo. El cajero escribe el código y, si es inválido, vencido o inactivo, el sistema lo avisa y no lo aplica.
- **Descuento excepcional:** el cajero elige porcentaje o monto y escribe un **motivo obligatorio**. No requiere autorización. Queda registrado quién lo aplicó.
- El descuento nunca puede dejar el total por debajo de $0.
- El encargado ve un listado de descuentos excepcionales (fecha, cajero, venta, monto, motivo) y el uso de cada cupón.

### 5.6 Clientes

- Nombre y teléfono, ambos opcionales al cobrar.
- Si se ingresa un teléfono que ya existe, se sugiere el nombre guardado y la venta se asocia a ese cliente.
- El encargado ve la lista de clientes con cantidad de compras, total gastado y última compra.

### 5.7 Edición y anulación de ventas

- Solo el **encargado** puede editar o anular ventas.
- **Editar** permite cambiar líneas, cantidades, modificaciones, medio de pago, descuento y cliente. El sistema recalcula los totales y ajusta el stock con movimientos de corrección.
- **Anular** marca la venta como anulada (no la borra), devuelve el stock consumido y la saca de los totales.
- Toda edición o anulación guarda **quién, cuándo y qué cambió** (valores anteriores y nuevos). Las ventas editadas se ven marcadas.

### 5.8 Administración (encargado)

Pantallas para crear y editar: categorías, productos (con receta, removibles, extras y "de antemano"), combos (con componentes), ingredientes extra, insumos, compras e ingresos de stock (también disponible para cajeros), ajustes de stock, cupones, medios de pago (lista editable, por defecto: efectivo, débito, crédito, transferencia y Mercado Pago, donde "efectivo" está marcado como el que cuenta para la caja) y usuarios.

Nada se borra si tiene historial: se **desactiva**. Un producto, insumo o medio de pago inactivo no aparece en la caja pero sigue en los reportes.

### 5.9 Reportes (encargado; se pueden ver desde el celular)

Todos con filtro por rango de fechas (por defecto: hoy).
- **Balance:** ventas totales, cantidad de ventas, ticket promedio, totales por medio de pago, descuentos y ventas anuladas.
- **Productos más vendidos:** por cantidad y por facturación.
- **Por cajero:** ventas por usuario.
- **Cajas:** listado de aperturas y cierres con usuario, efectivo esperado, contado y diferencia.
- **Descuentos:** uso de cupones y listado de excepcionales.
- **Stock:** insumos con stock actual y alertas de mínimo o negativos, preparados disponibles hoy, desperdicio del período.
- **Panel de hoy:** resumen del día en curso para mirar rápido desde fuera (ventas hasta ahora, caja abierta y por quién, alertas de stock).

## 6. Decisiones técnicas (del constructor, aceptadas como parte del enfoque A)

- **Frontend:** aplicación web de una sola página en React + TypeScript (Vite), responsive, con interfaz en español.
- **Backend y datos:** Supabase (Postgres, Auth y Row Level Security).
- **Usuarios:** Supabase Auth. El personal entra con "usuario", que internamente se mapea a un email sintético (por ejemplo `usuario@caja.local`), para que nadie necesite un email real. Solo el encargado crea usuarios, mediante una función del servidor.
- **Permisos:** reglas de seguridad en la base de datos por rol (cajero o encargado), no solo en la pantalla.
- **Operaciones atómicas:** registrar una venta, editarla o anularla, registrar una preparación, y abrir o cerrar caja se hacen como funciones en la base de datos (una transacción cada una), para que venta, pago y stock nunca queden a medias.
- **Dinero:** importes guardados como números exactos (no de punto flotante). Los precios de producto y de extras se copian en la venta al momento de vender, para que un cambio de precio no altere ventas pasadas.
- **Hosting del frontend:** servicio estático gratuito (Vercel o Netlify).

## 6b. Identidad visual (pedido del dueño, 2026-11-28)

- Marca: **Gregorio — Club de Migas**. Logo circular azul con texto blanco.
- Colores de marca: azul **#2B4C95** (primario), blanco **#FFFFFF**, negro **#0E0E0E**.
- Pedido: colores **vivos**, interfaz **interactiva e intuitiva**, con **números y letras grandes** para ver las opciones fácilmente.
- Paleta de acompañamiento (decisión de Claude, derivada de la marca): amarillo "miga dorada" **#F5B82E** para acentos y selección, verde **#1F9D55** para cobrar y confirmar, rojo **#D64545** para anular, eliminar y alertas, azul claro **#E6ECF7** para fondos de paneles.
- Tamaños mínimos: texto de botones de producto 22 px, total del pedido 48 px, subtotales y precios 24 px, áreas táctiles de caja de al menos 72 × 72 px y de al menos 48 × 48 px en el resto.

## 7. Lo que queda a criterio del constructor

- Detalles de diseño visual dentro de la sección 6b.
- Estructura exacta de tablas, nombres y librerías de UI.
- Cómo se presentan los gráficos en los reportes.
- Datos de ejemplo iniciales (categorías, algunos productos e insumos) para probar.

## 8. Decisiones tomadas por Claude (para revisar)

- Una sola caja abierta a la vez, compartida por todos los equipos.
- Regla "preparado si hay y no tiene ingredientes sacados; si no, al momento".
- El stock puede quedar negativo y nunca bloquea ventas.
- Los preparados sobrantes se descartan o pasan al día siguiente al cerrar caja, a elección del cajero.
- Un descuento por venta, sin autorización. Un medio de pago por venta.
- Las ventas de una caja cerrada se pueden editar, pero la caja queda marcada.
- Los cajeros ven el stock y pueden registrar preparaciones y compras, pero no hacer ajustes manuales.
- Combos con componentes fijos (sin "elegí tu bebida"), sin combos dentro de combos.
- Nada se borra: se desactiva o se anula.
