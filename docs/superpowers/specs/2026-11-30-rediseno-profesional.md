# Rediseño profesional — Gregorio Caja

**Pedido del dueño:** la interfaz se ve infantil, "de videojuego". Debe ser una herramienta de trabajo profesional. Se mantienen
colores llamativos, controles grandes e intuitivos. Se rediseñan todas las pantallas con una estética común.

## Qué hacía ver infantil la interfaz

- Tipografía redondeada (Nunito) y peso extra-negrita en todos los textos.
- Bordes muy redondeados (`rounded-2xl`/`3xl`) y sombras grandes.
- Fichas de producto con fondo azul pleno y precio amarillo.
- Navegación con píldoras amarillas y animación de "pulso" en los montos.
- Títulos en azul y fondos teñidos de azul en todo.

## Dirección visual

| Aspecto | Antes | Ahora |
|---|---|---|
| Tipografía | Nunito 800 | **Inter** (variable), 600 para títulos y botones, cifras tabulares |
| Lienzo | `#E6ECF7` (azulado) | `#F3F5F8` gris neutro; superficies blancas con borde `#DDE3EA` |
| Radios | 16–24 px | 8 px controles · 12 px tarjetas y diálogos |
| Sombras | grandes | ninguna o `shadow-sm`; se separa con bordes |
| Color | azul y amarillo por todos lados | Azul de marca `#2B4C95` para acción principal y selección; amarillo solo como acento (indicador de sección activa, "hechos") |
| Estados | verde `#1F9D55`, rojo `#D64545` | verde `#15803D`, rojo `#C0392B` (contraste AA con texto blanco) |
| Íconos | ninguno | íconos de línea (lucide) en navegación y acciones clave |
| Movimiento | pulso que agranda montos | sin escalado; transiciones de color cortas |

**Lo que se mantiene:** tamaños grandes para pantalla táctil (botones de 48–56 px, texto base de 18 px, totales grandes),
colores vivos con significado (azul = acción, verde = cobrar/confirmar, rojo = peligro/anular), todos los textos y flujos.

## Componentes

- **Encabezado:** barra oscura `#111827`, logo y nombre "Gregorio · Caja", estado de caja como etiqueta con punto de
  color, navegación con ícono y texto (la sección activa lleva subrayado amarillo de marca). En celular y tablet: barra
  inferior con ícono sobre texto.
- **Botones:** radio 8 px, peso 600; primario azul, secundario blanco con borde, éxito verde, peligro rojo.
- **Tarjetas y secciones:** blancas, borde fino, radio 12 px; título de sección 18–20 px semibold en tinta (no azul).
- **Fichas de producto (venta):** blancas con franja de color por categoría (paleta fija de 6 colores sobrios y vivos),
  nombre en tinta, precio en azul con cifras tabulares, etiqueta "N hechos" en ámbar suave.
- **Pedido:** panel blanco, líneas separadas por divisores, total grande semibold, botón Cobrar verde a todo el ancho.
- **Diálogos:** radio 12 px, encabezado con título y botón cerrar con ícono, acciones al pie.
- **Reportes:** tarjetas de indicador (etiqueta chica en gris + cifra grande), barras finas sobre un riel gris.
- **Login:** panel de marca (azul con logo) a la izquierda en pantallas anchas; formulario en tarjeta a la derecha.

## Alcance

Todas las pantallas: login, caja (apertura, venta, cobro, descuentos, editor de línea, cierre), ventas (listado,
detalle), stock (preparados, insumos, formularios), admin (todas las listas, editor de producto, usuarios), reportes,
panel de hoy y clientes. Sin cambios de lógica, textos ni accesibilidad (nombres accesibles iguales: los tests siguen
valiendo).
