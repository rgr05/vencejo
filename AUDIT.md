# Auditoría pre-lanzamiento de Vencejo — 01/12/2026

**Veredicto: SHIP AFTER FIXES** (lanzar después de aplicar los arreglos)

> **Estado final (01/12/2026, 12:30):** los 13 hallazgos están arreglados y fusionados en main (PR #23, #25 y #26). Para lanzar solo falta configurar `DEMO_USUARIO` y `DEMO_CLAVE` en Render. Queda una mejora aparte: el limitador se fía de `X-Forwarded-For`.

- Código auditado: `rgr05/vencejo`, commit `d6477ec` (main tras el PR #17).
- Alcance: backend Spring Boot (`backend/src/main`), frontend React (`frontend/src`), web (`web/`) y despliegue (`Dockerfile`, `render.yaml`, `wrangler.jsonc`, `application.properties`). Fuera: `node_modules`, `target`, `dist`, datos de ejemplo y migraciones antiguas salvo como origen de un fallo.
- Pruebas de partida: 91 tests del backend en verde; frontend con build, lint y 6 tests en verde.
- Equipo: 1 agente de mapa, 8 cazadores por áreas, 2 escépticos independientes por hallazgo (10 agentes), 1 agente de ranking y 5 arregladores en copias aisladas.

## Por qué no es «SHIP» tal cual

Con la configuración actual de `render.yaml` cualquiera, sin contraseña, puede vaciar la base de datos con una sola petición, y un CSV de 15 KB puede dejar la CPU ocupada durante horas. Con datos de clientes reales eso no se puede lanzar. Con los 5 arreglos de abajo (todas las pruebas pasan) y las variables de entorno nuevas en Render, sí.

**Qué tiene que hacer Raúl en Render antes de desplegar los arreglos** (en *Environment*):

| Variable | Valor | Para qué |
|---|---|---|
| `DEMO_USUARIO` y `DEMO_CLAVE` | los que elijas | Recomendado. Sin ellos la app queda en solo lectura. |
| `DEMO_ABIERTA` | `true` | Solo si quieres una demo pública sin contraseña y sin datos reales. |
| `PERMITIR_REINICIO` | `true` | Solo en la demo (muestra «Ver la tienda de ejemplo», que borra todo). Nunca con datos reales. |

## Tabla ranqueada (13 hallazgos; todos superaron a los dos escépticos)

| # | ID | Severidad | Problema | Dónde | Prueba | Estado |
|---|---|---|---|---|---|---|
| 1 | H01 | **Crítica** con datos reales | API de la tienda abierta sin contraseña y reinicio (`TRUNCATE`) activado por defecto: un POST anónimo a `/api/onboarding/empezar` borra todo; también se pueden aprobar pedidos y regenerar enlaces del portal | `ProteccionDemoFilter.java:71-72, :98`; `application.properties:79`; `OnboardingService.java:116-122`; `render.yaml:13-25` | Leído por los dos escépticos; `ProteccionDemoFilterTest.java:26` lo fija como comportamiento | **Arreglado** |
| 2 | H06 | **Crítica** | Un precio con exponente en el CSV (`1E+60000000`) tarda ~30 s por celda; 1000 filas = horas de CPU en una petición. `1E+1000000000` da 500 | `LectorCsvProductos.java:274, :284` | **Ejecutado** con la clase real: 31,08 s por fila; 3 filas `1E+20000000` = 21,13 s; con flags del Dockerfile, 42,84 s | **Arreglado** |
| 3 | H03 | **Alta** | El tope de 64 KB se salta con `Transfer-Encoding: chunked`; la JVM de 512 MB muere por falta de memoria | `ProteccionDemoFilter.java:104`; `OnboardingController.java:63-66` | **Ejecutado** (Spring Boot 3.5.16, filtro real, `-Xmx307m`): 150 MB o 4×50 MB en paralelo → `OutOfMemoryError` y el proceso muere | **Arreglado** |
| 4 | H02 | **Alta** | Una sola IP agota el cupo global del limitador y deja a todos sin escrituras ni portal | `LimitadorPeticiones.java:41-53` | **Ejecutado**: 700 POST de una IP → la víctima recibe 3×429; igual con 1300 GET al portal | **Arreglado** |
| 5 | H08 | **Alta** | «Simular día de ventas» pierde ventas o entradas concurrentes: Hibernate bloquea la fila pero devuelve la copia vieja | `SimulacionService.java:49, :59`; `StockService.java:45` | **Ejecutado** (Hibernate 6.6.53 + H2): BD=8 cuando lo correcto era 5 | **Arreglado** |
| 6 | H04 | **Alta** | Un pedido aprobado vía portal que la distribuidora no atiende se queda bloqueado: la tienda no puede cancelarlo, ni desactivar el portal, y el agente deja de reponer esos productos | `Pedido.java:216-217, :208`; `PortalService.java:132-134`; `PedidoTest.java:158-159` | Leído. La única salida es rebuscada (abrir tú el portal y rechazar como si fueras la distribuidora) | Pendiente |
| 7 | H07 | Media | Un borrador con total > 99.999.999,99 € (p. ej. objetivo 1.000.000 × 150 €) desborda `NUMERIC(10,2)`, corta el bucle del agente y las demás distribuidoras se quedan sin borrador hasta corregir los datos | `AgenteReposicion.java:146-156, :222-246`; `V1__esquema.sql:44` | Leído; sin `catch` por distribuidora | Pendiente |
| 8 | H09 | Media | Editar un producto o aplicar la previsión reescribe `stock_actual` con un valor viejo (UPDATE de todas las columnas, sin `@Version` ni `@DynamicUpdate`) | `ProductoService.java:71-77`; `PrevisionService.java:141-147`; `Producto.java` | **Ejecutado**: BD=10 cuando lo correcto era 7 | Pendiente |
| 9 | H12 | Media | Sin `ErrorBoundary`: si tras un despliegue falla la carga del escáner, la app se queda en blanco | `App.tsx:16, :70`; `main.tsx:10, :16` | Leído; los chunks viejos dan 404 tras desplegar | Pendiente |

### Menores (baja)

| ID | Problema | Dónde | Nota |
|---|---|---|---|
| H10 | Aprobar un pedido justo mientras se desactiva el portal lo deja colgado | `PedidoService.java:90-101`; `PortalService.java:128-138` | Hacen falta dos pestañas a la vez; se recupera creando un enlace nuevo |
| H05 | «Saltar al contenido» del portal cambia la URL a `#contenido` y borra el token si se recarga | `PortalPage.tsx:124`; `portalApi.ts:49-51` | Accesibilidad; «Atrás» o el enlace original lo recuperan |
| H13 | `/bienvenida?paso=N` se queda en «Cargando…» si falla la carga de la tienda | `tienda.tsx:26-28`; `BienvenidaPage.tsx:43` | Solo al recargar a mitad del asistente con un fallo puntual |
| H11 | En modo Ollama una ejecución lenta del agente puede ocupar los 2 hilos del planificador | `AgenteReposicion.java:98, :129-153` | No aplica en producción (`AGENTE_MODO=reglas`) |

## Refutado o recortado, y por qué

No se refutó ningún hallazgo entero. Se eliminó o corrigió esto:

- **H01, «pedidos reales a proveedores»**: exagerado. No hay correo ni SMTP en el backend; solo llegaría a una persona real si esa distribuidora usa el portal.
- **H13, «onboarding bloqueado en el primer contacto»**: falso. Si falla la carga, la app no redirige a `/bienvenida`. El disparo por 429 también es falso: las lecturas GET no tienen límite.
- **H11**: no aplica en producción; solo coincide con el cron de las 08:00.
- **H04**: un escéptico lo bajaba a media por la salida rebuscada; se mantiene alta porque esa salida deja el pedido marcado como «rechazado por la distribuidora», que es falso.
- **H05 y H10**: bajados a baja (recuperables, ventana de milisegundos).
- **H03**: el cazador lo puso en media; se sube a alta porque la ejecución mató el proceso.
- **Números de línea falsos de los cazadores**, corregidos por los escépticos: `ProteccionDemoFilter.java:198-199, :225` (reales `:71-72, :98`), `AgenteReposicion.java:380, :416-438, :504-527` (reales `:98, :146-156, :222-246`), `ClienteOllama.java:225-229`, `DisparadoresAgente.java:175-186`, `PedidoService.java:214-219` (reales `:90-101`).
- Áreas revisadas sin hallazgos: consultas lentas y memoria (listados acotados, índices presentes), secretos (ninguno en código ni en el historial), XSS, aislamiento entre distribuidoras del portal, transiciones de estado del portal, prompt injection (los textos de la distribuidora no llegan al prompt y el LLM no decide cantidades).

## Arreglos que pasaron (fase 5)

Hechos en copias aisladas y luego integrados en la rama local `auditoria/arreglos-top5` (sobre `d6477ec`). Sin push ni despliegue.

**Pruebas tras integrar los 5 arreglos: `mvn test` → 105 tests, 0 fallos, 0 errores** (91 de antes + 14 nuevos). El frontend no cambia.

Comprobación extra de punta a punta (repitiendo el experimento de los escépticos con el filtro y el limitador ya arreglados, Spring Boot 3.5.16, `-Xmx307m`):

- Chunked de 1, 150 y 300 MB y 4×50 MB en paralelo → rechazados, **0 OutOfMemoryError**, el proceso sigue vivo. Un CSV pequeño chunked sigue funcionando (200).
- 700 POST de una IP → la víctima recibe **3×200** (antes 3×429). 1300 GET al portal → la víctima recibe **3×200**.

| Arreglo | Commit | Cambio | Tests nuevos |
|---|---|---|---|
| H01 | `9a87f58` | Sin contraseña la API pasa a solo lectura (503 con mensaje claro en las escrituras), salvo `DEMO_ABIERTA=true`; `PERMITIR_REINICIO` por defecto `false`; documentación actualizada | 3 (+ ajustes) |
| H06 | `76380a2` | El precio del CSV se valida con un patrón sin exponente antes de crear el `BigDecimal`; también se captura `ArithmeticException` | 2 |
| H03 | `db9db91` | Los cuerpos sin `Content-Length` se leen a través de un contador que corta al pasar de 64 KB y responde 413 | 5 |
| H02 | `12b1a98` | El limitador mira primero el cupo de la IP y solo suma al global lo que lo pasa | 1 |
| H08 | `482d069` | `StockService` relee el producto con `refresh` bajo bloqueo antes de calcular el stock | 3 |
| — | `d70bfa0` | Adaptar los tests de cuerpo chunked al nuevo modo demo abierta (choque entre H01 y H03) | — |

El diff completo está en `AUDITORIA-arreglos.diff` junto a este archivo en la carpeta del proyecto.

## Siguiente pasada

En la próxima auditoría, marcar si vuelve cualquiera de estos: H01–H13. Mejora pendiente aparte de la lista: el limitador toma la IP de `X-Forwarded-For`/`True-Client-IP`, que se puede falsear; conviene fiarse solo de la cabecera que pone el proxy de Render.

## Estado final de cada hallazgo

| ID | Problema | PR | Estado |
|---|---|---|---|
| H01 | API abierta y borrado por defecto | #23 | Arreglado (requiere `DEMO_USUARIO`/`DEMO_CLAVE` en Render) |
| H06 | Precio con exponente en el CSV | #23 | Arreglado |
| H03 | Cuerpo chunked que tumbaba la JVM | #23 | Arreglado |
| H02 | Una IP agotaba el cupo global | #23 | Arreglado |
| H08 | Simulación con stock obsoleto | #23 | Arreglado |
| H04 | Pedido del portal atascado | #25 | Arreglado: botón «Cancelar pedido» para pedidos del portal sin enviar |
| H07 | Total que desbordaba `NUMERIC(10,2)` | #25 | Arreglado: error claro y el agente sigue con las demás distribuidoras |
| H09 | Editar producto pisaba `stock_actual` | #25 | Arreglado: `@DynamicUpdate` (comprobado con Hibernate + H2: 7, correcto) |
| H12 | Pantalla en blanco si fallaba una carga | #25 | Arreglado: `ErrorBoundary` con botón de recargar |
| H10 | Aprobar mientras se desactiva el portal | #25 | Resuelto por H04: el pedido colgado ya se puede cancelar |
| H05 | «Saltar al contenido» borraba el token del portal | #26 | Arreglado: mueve el foco sin cambiar la dirección (probado en `/app/`: el `#token` sigue y recargar funciona) |
| H13 | Bienvenida en «Cargando…» si fallaba la carga | #26 | Arreglado: mensaje y botón «Reintentar» |
| H11 | Ollama lento ocupaba el planificador | #26 | Arreglado: presupuesto de 90 s por revisión (`OLLAMA_PRESUPUESTO`); pasado, sigue solo con reglas |

Pruebas al cerrar: backend 112 tests en verde; frontend con build, lint, 6 tests y `build:demo` en verde.
