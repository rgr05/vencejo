---
name: ui-app
description: Diseñar, pulir o revisar pantallas de la app React de Vencejo (frontend/) con normas de calidad de interfaz, microinteracciones y accesibilidad, y comprobarlas con capturas en móvil y escritorio. Usar al crear o cambiar una pantalla, un componente, un aviso, un gráfico o la navegación de la app.
---

# Interfaz de la app (Vencejo)

Normas destiladas de cuatro guías públicas de diseño de interfaces (ver `FUENTES.md`), reescritas
para Vencejo. **Mandan las reglas del proyecto**: marca aprobada, WCAG AA, móvil primero, cliente
poco técnico, coste cero y nada cargado de CDN. Si una norma de aquí choca con ellas, gana el proyecto.

Para la web de presentación (`web/index.html`) se usa la skill `scroll-web`, no esta.

## 1. Antes de tocar nada

- Piensa en el dueño de una tienda pequeña con el móvil en una mano y la otra ocupada. Cada pantalla
  responde a una pregunta («¿qué me falta?», «¿qué pido?») y tiene **una acción principal**.
- Reutiliza lo que hay: tokens de `src/index.css` (`--tinta`, `--atardecer`, `--cal`, `--radio`,
  `--ease-out`, `--dur-rapida`), `.boton-grande`, `.boton-secundario`, `.tarjeta`, `.badge-*`, `Modal`, `BarraInferior` (navegación del móvil en `App.tsx`).
  Un solo estilo de botón primario, uno de tarjeta y una escala de radios.
- Textos: verbo + objeto en los botones («Registrar movimiento», «Aceptar las 4 sugerencias»),
  títulos que nombran la cosa, sin jerga («stock mínimo» → «avisarme al quedar»). Plurales bien
  escritos (1 producto / 2 productos).

## 2. Librerías permitidas (y solo estas)

| Para qué | Librería | Regla |
|---|---|---|
| Iconos | `lucide-react` | Importar icono a icono (`import { Package } from 'lucide-react'`). Siempre con texto al lado o `aria-label` en el botón; el icono lleva `aria-hidden`. |
| Ventanas y menús | `<dialog>` nativo (`components/Modal.tsx`) | Modales y hojas inferiores (`variante="hoja"`): el navegador deja inerte el resto y gestiona Escape. Radix Dialog se probó y pesaba +15,6 kB gzip: solo si hiciera falta algo que el nativo no da (menús con submenús, por ejemplo). |
| Avisos breves | `avisar(título, detalle)` de `components/avisar.ts` | Propio (~1 kB, ideas de Sonner; Sonner pesaba +10 kB gzip). Solo confirmaciones que también se ven en otro sitio («Movimiento registrado»). Los **errores nunca** van en un aviso que se cierra solo: se quedan en la pantalla. Lo que se puede deshacer tiene botón visible y sin prisa. |
| Gráficos | CSS/SVG propio | Los gráficos de la app son pequeños (12 barras): se hacen a mano. Recharts u otra librería solo si un gráfico necesita ejes, zoom o cientos de puntos, y cargada aparte (`lazy`). |

Descartadas por peso o accesibilidad: Sonner y Radix (se midieron: +10 y +15 kB gzip), Motion, Magic UI, dnd kit, shadcn/Tailwind (la app usa CSS
propio con tokens), Storybook y Penpot. Cualquier dependencia nueva: revisar licencia, que no tenga
scripts de instalación y **medir el bundle antes y después** (`npm run build` muestra el gzip).

## 3. Movimiento (microinteracciones)

- ¿Debe moverse? Solo si explica algo (de dónde sale una ventana), da respuesta (un botón que se
  hunde) o evita un salto brusco. Nunca en acciones de teclado ni en cosas que se hacen 100 veces al día.
- Curvas: entrar/salir con `var(--ease-out)`; nunca `ease-in`. Duraciones: pulsar 100–160 ms,
  menús 150–250 ms, ventanas y hojas 200–300 ms. La salida, algo más rápida que la entrada.
- Solo se animan `transform` y `opacity`. Nada de `transition: all`. Nada aparece desde `scale(0)`:
  como mucho desde `scale(.96)` con `opacity: 0`.
- Botones: `:active { transform: scale(.97) }`. Los realces de `:hover` van dentro de
  `@media (hover: hover) and (pointer: fine)` (en el móvil se quedan «pegados»).
- `prefers-reduced-motion: reduce` ya quita animaciones y transiciones en `index.css`: no lo rompas.

## 4. Accesibilidad y móvil (comprobar siempre)

- Contraste 4,5:1 en texto (terracota para texto = `--atardecer-texto`), 3:1 en iconos y gráficos.
- Todo lo que se toca mide 44 px en pantallas táctiles; foco visible; orden de tabulación lógico.
- Campos con etiqueta visible; `inputMode="numeric"` en cantidades enteras (`"decimal"` en euros;
  sin él cuando la cantidad puede ser negativa, porque el teclado numérico del iPhone no tiene «−»).
- Cada gráfico tiene su texto alternativo con los mismos datos; el color nunca es la única pista.
- Cambios de estado anunciados (`role="status"` / `aria-live`), errores con `role="alert"` y con
  el siguiente paso explicado.
- A 390 px: sin scroll lateral, la acción principal a la vista y nada fijo tapando botones.

## 5. Revisión rápida antes de dar algo por bueno

Puntúa de 0 a 4: accesibilidad, rendimiento (bundle), coherencia con los tokens, móvil y
«¿parece Vencejo o una plantilla?». Arregla lo que baje de 3. Luego:

```bash
cd frontend && npm run lint && npm test && npm run build && npm run build:demo
# capturas de la versión de prueba en 390 px y 1280 px
cd ../web && python3 -m http.server 4173 &
node ../.claude/skills/ui-app/scripts/capturas.cjs http://localhost:4173 /tmp/capturas
```

Mira todas las capturas antes de abrir el PR y enseña antes/después al cliente.
`npm run build:demo` regenera `web/app/`: súbelo en el mismo PR para que la demo pública lo muestre.
