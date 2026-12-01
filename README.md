# Vencejo

Gestión de stock y reposición para pequeñas tiendas. Esta es la **demo**, con datos de una
ferretería ficticia («Ferretería El Tornillo») y tres distribuidoras simuladas.

| Paso | Estado |
| --- | --- |
| 1. Definir la demo | Hecho |
| 2. Gestión de stock con avisos de stock bajo | Hecho |
| 3. Agente de reposición (Ollama) con aprobación del usuario | Pendiente |
| 4. Publicar la demo gratis | Pendiente |

## Cómo está hecho

```
vencejo/
├── backend/    API REST en Java 21 + Spring Boot 3 + PostgreSQL
│   └── src/main/resources/db/migration/   esquema SQL y datos de ejemplo (Flyway)
├── frontend/   Pantallas en React + TypeScript (Vite)
└── docker-compose.yml   PostgreSQL para desarrollar en local
```

- El **backend** expone la API en `http://localhost:8080/api/...`.
- El **frontend** se abre en `http://localhost:5173` y reenvía las llamadas `/api` al backend.
- **Flyway** crea las tablas y carga los datos de la ferretería la primera vez que arranca el backend.

## Arrancarlo en tu ordenador

Necesitas: Java 21, Maven, Node 20 o superior y Docker (o un PostgreSQL instalado).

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

Abre `http://localhost:5173` y pulsa **«Simular un día de ventas»** en el panel para ver cómo saltan los avisos.

Para empezar de cero con los datos de ejemplo: `docker compose down -v` y vuelve a arrancar.

## La API

| Método | Ruta | Para qué |
| --- | --- | --- |
| GET | `/api/panel` | Resumen para la pantalla de inicio |
| GET | `/api/avisos` | Productos en stock bajo (vista `v_stock_bajo`) |
| GET | `/api/productos?q=&estado=` | Inventario, con búsqueda y filtro `OK`, `BAJO`, `AGOTADO` |
| POST | `/api/productos` | Alta de producto (el stock inicial se registra como entrada) |
| PUT | `/api/productos/{id}` | Editar datos y umbrales (no el stock) |
| GET | `/api/movimientos?productoId=` | Historial de movimientos |
| POST | `/api/movimientos` | Registrar entrada, salida o ajuste |
| GET | `/api/distribuidoras` | Distribuidoras simuladas |
| POST | `/api/simulacion/dia-de-ventas` | Genera ventas aleatorias (solo demo) |

## Reglas que conviene conocer

- **El stock solo cambia con movimientos.** `StockService` guarda el movimiento y actualiza
  `stock_actual` en la misma transacción, así el historial siempre cuadra con el número que ves.
- **No se puede vender más de lo que hay.** El backend responde `409` con un mensaje claro.
- **Un producto está en stock bajo cuando `stock_actual <= stock_minimo`**, y agotado cuando llega a 0.
  Al reponer, el objetivo es llegar a `stock_objetivo`.

## Pruebas

```bash
cd backend && mvn test     # pruebas de las reglas de stock
cd frontend && npm run lint && npm run build
```
