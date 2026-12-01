# Fuentes

Esta skill es un resumen propio, en español y adaptado a Vencejo. No copia archivos de estos
proyectos; toma ideas de ellos. Se revisaron el 01/12/2026 (sin instalar sus hooks ni ejecutar su
código, salvo la búsqueda local de UI UX Pro Max, que solo lee sus CSV).

| Proyecto | Licencia | Commit revisado | Qué se tomó |
|---|---|---|---|
| [emilkowalski/skills](https://github.com/emilkowalski/skills) (Emil Kowalski) | MIT | `cdc447a` | Cuándo animar, curvas, duraciones, `:active`, hover solo con ratón |
| [pbakaus/impeccable](https://github.com/pbakaus/impeccable) | Apache-2.0 | `d0a9235` | Revisión por dimensiones (accesibilidad, rendimiento, tokens, móvil, coherencia) |
| [Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill) | MIT | `952435f` | Un solo sistema de botones/tarjetas/radios; botones con verbo y objeto |
| [nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill) | MIT | `a45cc57` | Teclado numérico (`inputmode`), avisos que no ocultan errores, gráficos con alternativa en texto |

Lo que **no** se usa y por qué:

- Impeccable instala hooks que ejecutan su propio binario tras cada edición y tiene un modo «live»
  con servidor: no se instala.
- Taste Skill está pensada para webs de presentación con fotos y escenas; casi nada aplica a una
  herramienta de gestión.
- UI UX Pro Max genera paletas y tipografías por sector: la identidad de Vencejo ya está aprobada.
