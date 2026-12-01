# Reglas de Vencejo (mandan sobre el resto de esta skill)

Esta skill viene de un estudio de webs con animaciones de scroll. Aquí se usa para la web de
presentación (`web/index.html`) y, con cuidado, para pantallas sueltas de la app. Si algo de
`house-style.md`, `patterns/` o `handoff.md` choca con esta lista, gana esta lista.

## Marca

- La identidad visual aprobada manda sobre `house-style.md`: azul noche, terracota y crema;
  Bricolage Grotesque para titulares e Inter para texto; logo del vencejo con el sol del atardecer;
  lema «Tu tienda no para. Tu stock, tampoco.».
- La regla de «un solo color de acento» encaja: el terracota es el acento. El azul noche es el
  fondo oscuro y el crema el fondo claro (nunca `#000` ni `#fff` puros).
- Los textos, en español, cortos y sin jerga, para el dueño de una tienda pequeña o un particular.
  No ceñirse a un sector: la ferretería es solo uno de los ejemplos.

## Accesibilidad (WCAG AA) y móvil primero

- El movimiento es un extra, nunca la forma de leer algo. Todo el contenido tiene que entenderse con
  `prefers-reduced-motion: reduce` y sin JavaScript.
- Sin scroll suave ni librerías que cambien cómo se desplaza la página (nada de Lenis): el scroll
  nativo del móvil es lo que el cliente conoce.
- Nada de escenas fijadas larguísimas: como mucho una por página y de unas 2–3 pantallas
  (`250svh`), para que nadie tenga que deslizar diez veces para llegar al botón.
- Contraste AA (4,5:1 en texto normal, 3:1 en texto grande e iconos), botones de al menos 44 px,
  foco visible, `alt` en imágenes con significado y `aria-hidden` en las decorativas.
- Probar siempre a 390 px de ancho: sin desplazamiento lateral y con el botón principal a la vista.

## Seguridad y coste

- Cero dependencias nuevas para la web: HTML, CSS y JavaScript propios, como ahora. Nada desde CDN
  (unpkg, jsDelivr…) ni recursos enlazados de otros dominios; las únicas excepciones son las fuentes
  de Google Fonts que ya usa la marca.
- Respetar las cabeceras de `web/_headers` y la CSP de `/app/`; si un cambio necesita abrirlas,
  parar y preguntar.
- Imágenes y vídeos propios, optimizados (WebP/AVIF, `loading="lazy"` salvo la portada) y ligeros:
  la web se abre con datos móviles. Sin vídeos de fondo pesados.
- No se usan las plantillas de pago de Scrolltide ni su MCP, y no se menciona Scrolltide en la web,
  en el código ni en los mensajes al cliente.

## Cómo comprobar

```bash
# desde la raíz del repo (Playwright ya viene en el entorno de Claude Code en la nube)
node .claude/skills/scroll-web/scripts/scrollshot.mjs web/index.html /tmp/capturas --reduced
```

Mirar todas las capturas (escritorio, móvil y movimiento reducido) antes de dar algo por bueno.
Las capturas no se suben al repositorio.
