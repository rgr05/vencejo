---
name: scroll-web
description: Mejorar la web de presentación de Vencejo (web/index.html) o una pantalla de la app con un momento de scroll (escena fijada, capas, camino que se dibuja, carrusel) y comprobarla con capturas a lo largo de todo el scroll en escritorio, móvil y movimiento reducido. Usar cuando se pida rediseñar, mejorar o animar la web o una portada, o revisar cómo se ve al hacer scroll.
---

# Web con momento de scroll (adaptada a Vencejo)

Adaptación de la skill MIT «Scrolltide AI Studio». **Lee primero `VENCEJO.md`**: sus reglas de
marca, accesibilidad, seguridad y coste mandan sobre todo lo demás. Las plantillas completas de
Scrolltide (`library/`) no están incluidas (no se pueden redistribuir); se trabaja con `patterns/`.

Orden de lectura, solo lo que haga falta: este archivo → `VENCEJO.md` → `house-style.md` antes de
tocar el aspecto → un patrón de `patterns/` (siempre `engine.md` primero) → `checks.md` al comprobar.

## 1. Fijar el encargo

Decide rápido y dilo en una línea en vez de hacer preguntas:

- **Para quién**: el dueño de una tienda pequeña o un particular, casi siempre en el móvil.
- **El momento de scroll**, en una frase. Ejemplo: «al bajar, la estantería se vacía, salta el
  aviso y aparece el pedido listo para aprobar». Si el encargo no lo trae, propón uno.
- **Dónde va**: `web/index.html` es HTML, CSS y JavaScript sin compilación; se mantiene así. En la
  app (`frontend/`, React + Vite) solo si se pide, sin librerías nuevas.
- **Alcance**: una sección o la portada, salvo que se pida la página entera. Una sola escena de
  scroll por página.

Nunca inventes datos de clientes, opiniones ni cifras reales; usa un marcador visible.

## 2. Construir

- Parte de `patterns/engine.md` (un solo bucle de scroll, escenas fijadas y tramos) y del patrón
  que encaje: `layers.md`, `drawn.md`, `reel.md`, `type.md`, `reveals.md`. Evita `film.md` y
  `video-hero.md` salvo que haya material propio ligero: pesan mucho para datos móviles.
- Ignora Lenis y los enlaces a CDN de los patrones: scroll nativo y código propio (ver `VENCEJO.md`).
- Mira la página una vez con `scripts/scrollshot.mjs` antes de cambiar nada, para tener el «antes».

## 3. Hacerla de Vencejo

- **Textos**: en español, concretos y cortos. Un número con su unidad vale más que un adjetivo.
- **Aspecto**: colores y fuentes de la identidad aprobada, con las curvas y los tamaños de
  `house-style.md` donde no choquen con la marca.
- **Imágenes**: propias o generadas, en horizontal y en vertical. Sin ellas, una página de
  tipografía. Nunca cajas grises.
- **Recorta** lo que el encargo no pida. No añadas secciones de más.

## 4. Comprobar todo el scroll

Sigue `checks.md`. Desde la raíz del repo:

```bash
node .claude/skills/scroll-web/scripts/scrollshot.mjs web/index.html /tmp/capturas --reduced
```

Abre y mira cada captura (escritorio, móvil y movimiento reducido), arregla todo lo que bloquee y
lo que falle en algún punto, y repite una vez. Comprueba además contraste AA y tamaño de botones.
Si no puedes hacer capturas, dilo; nunca afirmes una revisión visual que no hiciste.

## 5. Entregar

- Qué cambió y cómo verlo (la web se publica sola al fusionar en `main`).
- Tres capturas: portada en escritorio, el punto álgido del scroll y una en el móvil.
- Qué falta sustituir antes de publicar: imágenes provisionales o datos de ejemplo.

## Archivos

- `VENCEJO.md`: reglas del proyecto (mandan).
- `house-style.md`: estilo de referencia medido por Scrolltide (en inglés).
- `patterns/`: patrones de scroll con código.
- `checks.md`: cómo comprobar una página de scroll.
- `handoff.md`: prompts para otros constructores de webs con IA (poco útil aquí; sin `library/`).
- `scripts/scrollshot.mjs`: capturas por puntos de scroll y un informe. Solo usa Playwright y un
  servidor local en 127.0.0.1; no envía datos fuera.
