# Onboarding: el asistente de bienvenida

El objetivo: que el dueño de una tienda de barrio pase de «me acabo de apuntar» a **ver al agente preparar su
primer pedido** en unos 5 minutos, sin llamar a nadie.

Se abre en `/bienvenida`. Aparece solo cuando la tienda está vacía, y desde la franja de arriba («Configurar mi
tienda») cuando estás viendo la ferretería de ejemplo.

## Los 5 pasos

| Paso | Qué hace el cliente | Qué hace Vencejo por detrás |
| --- | --- | --- |
| 1. Tu tienda | Nombre, tipo de negocio, ciudad, email. O «Ver la demo con la ferretería» | `POST /api/onboarding/empezar` vacía las tablas (o recarga el ejemplo) y guarda la tienda |
| 2. Tus productos | Sube un CSV, **pega celdas copiadas de Excel**, o los añade uno a uno | `POST /api/onboarding/importar` revisa fila a fila (vista previa) y luego crea los productos |
| 3. Mínimos | Pone mínimo y objetivo, o pulsa «Rellenar con una sugerencia» | `PUT /api/onboarding/umbrales` |
| 4. Distribuidoras | Da de alta a quién compra y qué le vende cada una (precio y lote) | `POST /api/distribuidoras` y `PUT /api/onboarding/catalogo` |
| 5. Primera reposición | Pulsa «Pedir al agente que revise mi stock» y aprueba el borrador | El agente de siempre (`/api/agente/ejecutar`); al terminar, `POST /api/onboarding/completar` |

![Importar productos con vista previa](onboarding/importar-productos.png)

## La importación, pensada para quien no es informático

La hace `LectorCsvProductos` (con tests en `LectorCsvProductosTest`):

- **Separador**: `;` (Excel en español), `,` o tabulador (lo que llega al copiar y pegar desde Excel).
- **Cabeceras flexibles**: con o sin tildes y con sinónimos. `código`/`referencia` = sku, `producto`/`descripción`
  = nombre, `existencias`/`cantidad` = stock, `proveedor` = distribuidora, `coste`/`precio compra` = precio...
- **Solo el nombre es obligatorio.** Sin código se genera `PRD-0001`, `PRD-0002`... Sin unidad, `ud`.
  Con mínimo pero sin objetivo, el objetivo es el doble del mínimo (o el stock actual si es mayor).
- **Precios** con coma o punto, con o sin `€`, y con miles (`1.234,50`).
- **Errores por fila, no por archivo**: una fila mala no tumba la importación. Se ve en rojo en la vista previa y
  se salta al importar.
- Si una fila trae una **distribuidora que no existe**, se crea sola (por nombre) y se guarda el precio y el lote.
- El navegador prueba a leer el archivo como UTF-8 y, si falla, como windows-1252 (los CSV de Excel antiguos).
- Límites: 64 KB por archivo (unos 500-800 productos; si es más grande, se divide en varios) y el tope de productos
  de la demo (`MAX_PRODUCTOS`, 1.000). «Empezar» cuenta como acción cara en el límite anti-abusos.

La plantilla que se descarga lleva ejemplos según el tipo de negocio elegido en el paso 1.

## La sugerencia de mínimos

Una tienda nueva no tiene historial de ventas, así que la sugerencia es sencilla y se explica en pantalla:
**mínimo = un tercio de lo que tienes ahora** (al menos 1) y **objetivo = el triple del mínimo** (o lo que tienes,
si es más). Es un punto de partida: en cuanto haya unas semanas de ventas se podrá calcular con datos reales.

![Mínimos con sugerencia](onboarding/minimos.png)

## Base de datos

`V5__tienda_onboarding.sql` crea la tabla `tienda` (una sola fila, `id = 1`) con los datos de la tienda,
`es_demo` y `onboarding_completado`. Las bases de datos que ya existían se marcan como «ferretería de ejemplo ya
configurada», así que **para quien ya usaba la demo no cambia nada**.

«Ver la demo» vuelve a ejecutar el mismo SQL de `V2__datos_ferreteria.sql`, así los datos de ejemplo están en un
solo sitio.

## Ojo: borrar datos

Empezar con tu tienda **vacía todas las tablas** (es una demo de una sola tienda). Por eso:

- La pantalla pide confirmación si hay datos.
- Se puede desactivar con la variable `PERMITIR_REINICIO=false` (por defecto `true`). En una instalación real con
  datos de un cliente hay que ponerla a `false`. No hace falta tocar ninguna de las variables que ya existían.

## La API nueva

| Método | Ruta | Para qué |
| --- | --- | --- |
| GET | `/api/tienda` | Datos de la tienda y progreso (productos, con mínimo, distribuidoras, pedidos...) |
| PUT | `/api/tienda` | Guardar nombre, tipo, ciudad, responsable, email |
| POST | `/api/onboarding/empezar` | `{ "ejemplo": false, "datos": {...} }` vacía y empieza; `{ "ejemplo": true }` recarga la ferretería |
| POST | `/api/onboarding/importar?confirmar=` | Cuerpo `text/plain` con el CSV. Sin `confirmar=true` solo es la vista previa |
| PUT | `/api/onboarding/umbrales` | `{ "umbrales": [{ productoId, stockMinimo, stockObjetivo }] }` |
| POST | `/api/distribuidoras` | Alta de distribuidora |
| PUT | `/api/onboarding/catalogo` | `{ "asignaciones": [{ productoId, distribuidoraId, precioUnitario, unidadesPorLote }] }` |
| POST | `/api/onboarding/completar` | Marca el onboarding como terminado |

## Archivos

```
backend/src/main/java/com/vencejo/onboarding/
├── LectorCsvProductos.java    lee el CSV (sin base de datos, fácil de probar)
├── OnboardingService.java     empezar, importar, umbrales, distribuidoras, catálogo
├── OnboardingController.java  la API de arriba
└── OnboardingDtos.java        lo que entra y sale
frontend/src/
├── tienda.tsx                          la tienda compartida por toda la app (contexto de React)
├── pages/BienvenidaPage.tsx            el asistente y la barra de pasos
└── components/onboarding/Paso*.tsx     un componente por paso
```
