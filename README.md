# Vencejo

Gestión de stock y reposición para pequeñas tiendas. Esta es la **demo**, con datos de una
ferretería ficticia («Ferretería El Tornillo») y tres distribuidoras simuladas.

| Paso | Estado |
| --- | --- |
| 1. Definir la demo | Hecho |
| 2. Gestión de stock con avisos de stock bajo | Hecho |
| 3. Agente de reposición (Ollama) con aprobación del usuario | Hecho |
| 4. Publicar la demo gratis (Neon + Render) | Configurado, ver [DESPLIEGUE.md](DESPLIEGUE.md) |
| Onboarding: asistente de bienvenida para clientes nuevos | Hecho, ver [docs/onboarding.md](docs/onboarding.md) |

## Cómo está hecho

```
vencejo/
├── backend/    API REST en Java 21 + Spring Boot 3 + PostgreSQL
│   └── src/main/resources/db/migration/   esquema SQL y datos de ejemplo (Flyway)
├── frontend/   Pantallas en React + TypeScript (Vite)
├── docker-compose.yml   PostgreSQL para desarrollar en local
├── Dockerfile           imagen única (React + Spring Boot) para publicar
└── render.yaml          configuración de Render (hosting gratis)
```

- El **backend** expone la API en `http://localhost:8080/api/...`.
- El **frontend** se abre en `http://localhost:5173` y reenvía las llamadas `/api` al backend.
- **Flyway** crea las tablas y carga los datos de la ferretería la primera vez que arranca el backend.

## Arrancarlo en tu ordenador

Necesitas: Java 21, Maven, Node 20 o superior y Docker (o un PostgreSQL instalado).
Opcional: [Ollama](https://ollama.com) para que el agente use IA (ver más abajo).

```bash
# 1. Base de datos
docker compose up -d

# 2. Backend (en una terminal)
cd backend
mvn spring-boot:run

# 3. Frontend (en otra terminal)
cd frontend
npm install
npm run dev
```

Abre `http://localhost:5173` y pulsa **«Simular un día de ventas»** en el panel para ver cómo saltan los avisos
y cómo el agente prepara los pedidos. Apruébalos en **Pedidos**: a los 20 segundos «llegan» y el stock sube.

Para empezar de cero con los datos de ejemplo: `docker compose down -v` y vuelve a arrancar.

Para probarlo como un cliente nuevo, pulsa **«Configurar mi tienda»** en la franja de arriba: el asistente de
bienvenida (`/bienvenida`) te guía para cargar tus productos desde Excel o una foto del albarán, fijar mínimos, añadir distribuidoras y
aprobar tu primer pedido. Detalles en [docs/onboarding.md](docs/onboarding.md).

## La API

| Método | Ruta | Para qué |
| --- | --- | --- |
| GET | `/api/salud` | ¿Está viva la app? (no toca la base de datos; la usa Render) |
| GET | `/api/panel` | Resumen para la pantalla de inicio |
| GET | `/api/avisos` | Productos en stock bajo (vista `v_stock_bajo`) |
| GET | `/api/productos?q=&estado=` | Inventario, con búsqueda y filtro `OK`, `BAJO`, `AGOTADO` |
| POST | `/api/productos` | Alta de producto (el stock inicial se registra como entrada) |
| PUT | `/api/productos/{id}` | Editar datos y umbrales (no el stock ni el código de barras) |
| GET | `/api/productos/codigo/{codigo}` | Producto con ese código de barras (404 si no es de ninguno). Lo usa el escáner |
| PUT | `/api/productos/{id}/codigo-barras` | Asignar o quitar (`null`) el código de barras |
| GET | `/api/movimientos?productoId=` | Historial de movimientos |
| POST | `/api/movimientos` | Registrar entrada, salida o ajuste |
| GET | `/api/distribuidoras` | Distribuidoras simuladas |
| POST | `/api/simulacion/dia-de-ventas` | Genera ventas aleatorias (solo demo) |
| GET | `/api/pedidos?estado=` | Los 200 pedidos más recientes, con filtro `BORRADOR`, `ENVIADO`, `RECIBIDO`... |
| PUT | `/api/pedidos/{id}/lineas` | Cambiar cantidades de un borrador (`0` quita la línea) |
| POST | `/api/pedidos/{id}/aprobar` | Aprobar y enviar a la distribuidora simulada |
| POST | `/api/pedidos/{id}/rechazar` | Rechazar un borrador |
| GET | `/api/agente/estado` | ¿Está Ollama listo? ¿Qué hizo el agente la última vez? |
| POST | `/api/agente/ejecutar` | Despertar al agente ahora (botón «Revisar stock ahora») |
| GET/PUT | `/api/tienda` | Datos de la tienda y progreso del onboarding |
| POST | `/api/onboarding/...` | Asistente de bienvenida: empezar, importar CSV, umbrales, catálogo, completar ([detalles](docs/onboarding.md)) |
| POST | `/api/distribuidoras` | Alta de distribuidora |
| GET | `/api/prevision` | Previsión de cada producto y sugerencia de mínimo/objetivo según la temporada |
| POST | `/api/prevision/aplicar` | Aceptar sugerencias: `{"productoIds":[1,2]}` (los números se recalculan en el servidor) |

## Lector de códigos de barras

La pantalla **Escanear** (y el botón flotante en el móvil) usa la cámara para vender, recibir mercancía o
consultar el stock con un par de toques. Escanear el mismo producto otra vez suma una unidad.

- **Sin coste ni servicios externos:** usa el lector nativo del navegador (`BarcodeDetector`, Chrome en Android)
  y, si no existe (iPhone), la librería libre ZXing, que solo se descarga al abrir el escáner. La imagen nunca sale del móvil.
- **Lee** EAN-13, EAN-8, UPC-A/E, Code 128, Code 39 e ITF. Un UPC-A se guarda como EAN-13 (con un 0 delante).
- **Siempre hay alternativa:** escribir el código a mano, o un lector USB/Bluetooth (escriben el código y pulsan Enter).
- **La cámara exige `https`** (o `localhost`). En Render ya lo es. La cabecera `Permissions-Policy` permite la cámara
  solo a la propia web, y se apaga al salir de la pantalla o al cambiar de app.
- **Para probarlo sin productos reales:** abre un producto en el ordenador (Inventario → Editar) y escanea con el móvil
  la etiqueta que aparece. Los productos de ejemplo usan códigos `200…`, el rango GS1 para etiquetas internas.
- Si un código no está en el inventario, se puede asignar a un producto existente o crear uno nuevo ya con ese código.

## Reglas que conviene conocer

- **El stock solo cambia con movimientos.** `StockService` guarda el movimiento y actualiza
  `stock_actual` en la misma transacción, así el historial siempre cuadra con el número que ves.
- **No se puede vender más de lo que hay.** El backend responde `409` con un mensaje claro.
- **Un producto está en stock bajo cuando `stock_actual <= stock_minimo`**, y agotado cuando llega a 0.
  Al reponer, el objetivo es llegar a `stock_objetivo`.

## El agente de reposición

Vive en `backend/src/main/java/com/vencejo/agente/`. **Nunca envía nada por su cuenta**: prepara borradores y
tú los apruebas, editas o rechazas en la pantalla **Pedidos**.

| Paso | Qué hace | Dónde |
| --- | --- | --- |
| 1. Despertar | Tras una venta que deja un producto en stock bajo (unos segundos después, una sola vez aunque haya muchas ventas), al arrancar, cada día a las 8:00 y con el botón «Revisar stock ahora» | `DisparadoresAgente` |
| 2. Detectar | Lee `v_stock_bajo` y salta lo que ya está en un pedido abierto o lo que rechazaste en las últimas 24 h | `AgenteReposicion` |
| 3. Calcular | Lo que falta hasta `stock_objetivo`, redondeado hacia arriba al lote (faltan 8 y vende cajas de 12 → pide 12). Sin IA | `PlanificadorReposicion` |
| 4. Elegir distribuidora | La preferida si la vende; si no, la más barata. **Si hay dudas, pregunta al LLM** | `PlanificadorReposicion`, `AsistenteIA` |
| 5. Redactar | Un borrador por distribuidora con una explicación escrita por el LLM (o por las reglas si no hay LLM) | `AsistenteIA`, `Redaccion` |
| 6. Aprobar | Tú decides; puedes cambiar cantidades (respetando el lote) | `PedidoService` |
| 7. Envío y recepción | La distribuidora es falsa: da un número de pedido y a los 20 s lo «entrega»; se crean ENTRADAS y el aviso desaparece | `DistribuidoraSimulada`, `PedidoService` |

**No nos fiamos a ciegas del LLM.** Las cantidades y los precios los pone siempre Java. Si el modelo elige una
distribuidora que no existe, no devuelve JSON válido o su explicación no menciona las cantidades reales, se descarta
y se usan las reglas. Si Ollama no está arrancado, el agente funciona igual en modo «solo reglas».

Para la demo, la migración `V3` quita la distribuidora preferida a la silicona y a las pilas, que venden dos
distribuidoras: así se ve al agente elegir.

### Activar la IA con Ollama (gratis y en tu ordenador)

1. Instala Ollama desde [ollama.com/download](https://ollama.com/download).
2. Descarga el modelo (unos 2 GB): `ollama pull qwen2.5:3b`
3. Arranca el backend. En **Pedidos** verás «Agente con IA local: Ollama · qwen2.5:3b».

En un ordenador sin tarjeta gráfica, cada respuesta puede tardar de 5 a 30 segundos. Si tu ordenador va justo,
prueba `llama3.2:1b` (más pequeño). Se configura con variables de entorno:

| Variable | Por defecto | Para qué |
| --- | --- | --- |
| `AGENTE_MODO` | `ollama` | `reglas` para no usar IA nunca |
| `OLLAMA_URL` | `http://localhost:11434` | Dónde escucha Ollama |
| `OLLAMA_MODELO` | `qwen2.5:3b` | Modelo a usar |
| `SEGUNDOS_ENTREGA` | `20` | Cuánto tarda la distribuidora simulada en «entregar» |
| `PERMITIR_REINICIO` | `false` | Si el asistente de bienvenida puede vaciar los datos para empezar de cero (solo `true` en la demo de ejemplo) |
| `DEMO_ABIERTA` | `false` | Sin `DEMO_USUARIO`/`DEMO_CLAVE` la API es de solo lectura; `true` abre la demo pública para que cualquiera cambie datos |

## Predicción de demanda por temporada

Pantalla **Temporada**: Vencejo mira lo que se vendió otros años y sugiere, para cada producto, cuándo avisar
(mínimo) y hasta dónde reponer (objetivo). Se acepta con un toque y se puede deshacer.

Cómo calcula (`CalculadoraPrevision`, sin IA, todo explicable):

1. **Temporada**: cuánto se vende cada mes del año frente a un mes normal (hace falta 1 año de historial;
   se usan hasta 2). Ej.: radiadores en diciembre ≈ 2,3 veces lo normal.
2. **Ritmo**: ventas de los últimos 3 meses completos, quitando el efecto de la temporada.
3. **Previsión** = ritmo × temporada del mes. Mira este mes y el siguiente y usa el más exigente (se adelanta al pico).
4. **Mínimo** = venta prevista durante los días de entrega + 7 días de margen. **Objetivo** = mínimo + 14 días de venta.
   Solo se sugiere un cambio si el mínimo varía al menos un 25 % (y 1 unidad).

El **agente** usa la previsión por su cuenta solo en los picos de temporada (≥ 25 % más de lo normal) y solo para
subir: se adelanta a pedir radiadores antes del frío, pero nunca pide menos de lo que configuraste.
Desactívalo con `PREVISION_EN_AGENTE=false`.

La migración `V20261201_2` añade 4 productos de temporada (radiador, burlete, ventilador, manguera) y 2 años de
ventas de ejemplo (una fila por producto y semana, con su reposición mensual para que el stock cuadre). Solo se
generan en una base de datos sin historial anterior.

## Portal de distribuidoras

Cada distribuidora puede recibir los pedidos que apruebas en **su propio portal**, desde el móvil y sin usuario ni contraseña.

1. En **Distribuidoras**, pulsa «Darle acceso al portal». Sale un enlace: cópialo o envíalo por WhatsApp o correo. Solo se enseña una vez.
2. Cuando apruebas un pedido para esa distribuidora, le aparece en el portal. Con un toque lo **confirma**; también puede **servir menos** cantidad (si no le queda) con un mensaje, o decir que **no puede servirlo** y por qué.
3. Al salir la mercancía pulsa «Ya lo he enviado». En **Pedidos › En camino** ves cada paso y, cuando llega, pulsas «Ya ha llegado: sumar al stock».

Las distribuidoras sin portal siguen siendo simuladas: confirman al instante y entregan a los 20 s.

Seguridad: el enlace lleva 256 bits aleatorios y va tras `#`, así que nunca llega al servidor ni a los registros; en la base de datos solo se guarda su huella SHA-256. Cada distribuidora solo ve sus pedidos (un pedido ajeno responde «no existe»), no ve el stock de la tienda, y puedes cambiar el enlace o quitar el acceso cuando quieras. El portal no pide la contraseña de la demo (`DEMO_USUARIO`/`DEMO_CLAVE`), pero tiene su propio límite de peticiones.

## Publicarla en internet

La guía paso a paso está en [DESPLIEGUE.md](DESPLIEGUE.md): base de datos gratis en **Neon** y servidor gratis
en **Render**. En la versión publicada, Spring Boot sirve también las pantallas de React (el `Dockerfile`
las compila y las mete en `/static`), y el agente funciona en modo «solo reglas».

Para probar la imagen en tu ordenador (con `docker compose up -d` arrancado):

```bash
docker build -t vencejo .
docker run -p 8080:8080 -e DB_URL=jdbc:postgresql://host.docker.internal:5432/vencejo vencejo
```

Y abre `http://localhost:8080`.

## Pruebas

```bash
cd backend && mvn test     # reglas de stock, pedidos y agente (sin base de datos ni Ollama)
cd frontend && npm test && npm run lint && npm run build   # npm test: lector de albaranes
```
