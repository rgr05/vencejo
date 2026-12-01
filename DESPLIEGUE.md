# Publicar la demo de Vencejo gratis

Al acabar tendrás una dirección del tipo `https://vencejo.onrender.com` que puedes abrir desde cualquier
móvil u ordenador, con los datos de la Ferretería El Tornillo ya cargados. Coste: **0 €**.

## Cómo queda montado

```
Navegador ──► Render (plan gratis)                    ──► Neon (plan gratis)
              un solo servicio Docker:                    PostgreSQL en la nube
              Spring Boot sirve la API (/api/...)
              y también las pantallas de React
```

- **Neon** guarda la base de datos. Flyway crea las tablas y mete los datos de ejemplo la primera vez que
  arranca el backend, igual que en tu ordenador.
- **Render** construye la imagen con el `Dockerfile` de la raíz del repositorio: compila React, mete el
  resultado dentro de Spring Boot y arranca un único servidor. Al ser todo la misma dirección, no hay que
  configurar CORS.
- **El agente funciona en modo «solo reglas»** (`AGENTE_MODO=reglas` en `render.yaml`). Ollama necesita
  varios GB de RAM y ningún servicio gratis los da. El agente hace exactamente lo mismo (detecta, calcula,
  elige distribuidora y prepara borradores), solo que la explicación la escriben las reglas en lugar del
  LLM. Al final de esta guía tienes formas de enseñar la IA sin pagar.

### Lo que conviene saber de los planes gratis

| | Qué pasa | Qué hacer |
| --- | --- | --- |
| Render se duerme | Tras 15 minutos sin visitas el servidor se apaga. La siguiente visita tarda **cerca de un minuto** en cargar. | Antes de enseñar la demo, ábrela tú un par de minutos antes. |
| Neon se duerme | La base de datos se pausa a los 5 minutos sin uso y se despierta sola en menos de un segundo. | Nada. |
| Los datos son compartidos | Todo el que entre ve y cambia la misma ferretería. | Ver «Volver a los datos de ejemplo» más abajo. |

## Paso 1. Crear la base de datos en Neon (5 minutos)

1. Entra en [neon.tech](https://neon.tech) y pulsa **Sign up**. Lo más cómodo es **Continue with GitHub**
   con tu cuenta `rgr05`. No pide tarjeta.
2. Crea un proyecto:
   - **Project name:** `vencejo`
   - **Postgres version:** 16 (la misma que usas en local con Docker)
   - **Region:** `AWS Europe Central 1 (Frankfurt)`, que es la que más cerca está de España y de Render.
3. En el panel del proyecto pulsa **Connect**. Se abre una ventana con la cadena de conexión.
   - **Desactiva «Connection pooling»** (el interruptor). Flyway funciona mejor con la conexión directa.
   - Verás algo así (la contraseña sale oculta; pulsa el ojo o **Copy snippet** para verla):

     ```
     postgresql://neondb_owner:AbC123xyz@ep-cool-name-123456.eu-central-1.aws.neon.tech/neondb?sslmode=require
     ```

4. De ahí sacas los tres datos que necesita Spring Boot. Apúntalos en un sitio seguro (no en GitHub):

   | Variable | Qué poner | Ejemplo |
   | --- | --- | --- |
   | `DB_URL` | `jdbc:postgresql://` + lo que va **después de la @** | `jdbc:postgresql://ep-cool-name-123456.eu-central-1.aws.neon.tech/neondb?sslmode=require` |
   | `DB_USER` | Lo que va entre `postgresql://` y los dos puntos | `neondb_owner` |
   | `DB_PASSWORD` | Lo que va entre los dos puntos y la @ | `AbC123xyz` |

   ¿Por qué hay que reescribirla? Neon te da el formato «universal» de PostgreSQL, y Java (JDBC) quiere su
   propio formato, que empieza por `jdbc:` y lleva el usuario y la contraseña aparte.
   Si la cadena acaba en `&channel_binding=require`, puedes quitar ese trozo.

## Paso 2. Publicar en Render (10 minutos, la mayoría esperando)

1. Entra en [render.com](https://render.com) y pulsa **Get Started**, también con **GitHub**.
2. Render te pedirá permiso para leer tus repositorios. Dale acceso al menos a `rgr05/vencejo`.
3. En el panel, pulsa **New +** → **Blueprint**.
4. Elige el repositorio `rgr05/vencejo`. Render lee el archivo `render.yaml` y te enseña el servicio
   `vencejo` (plan **Free**, región Frankfurt).
5. Te pedirá los valores de `DB_URL`, `DB_USER` y `DB_PASSWORD`: pega los del paso 1.
6. Pulsa **Apply** (o **Deploy Blueprint**). En la pestaña **Logs** verás cómo:
   - descarga Node y compila React (`npm run build`),
   - descarga Maven y empaqueta el backend,
   - arranca Spring Boot. Flyway escribirá `Migrating schema "public" to version "3 - agente reposicion"`
     y al final `Started VencejoApplication`.

   La primera vez tarda entre 5 y 10 minutos. Las siguientes, algo menos.
7. Arriba a la izquierda verás la dirección, por ejemplo `https://vencejo.onrender.com` (si el nombre está
   cogido, Render añade letras: `vencejo-abcd.onrender.com`). Ábrela.

**Comprobación rápida:** en el Panel deberías ver 31 productos y varios en stock bajo; en **Pedidos**, el
aviso «Agente en modo solo reglas» y unos borradores preparados al arrancar. Pulsa «Simular un día de
ventas», aprueba un pedido y a los 20 segundos el stock sube.

### Cada vez que fusiones un cambio en `main`

Render lo detecta solo y vuelve a publicar (Auto-Deploy). Si alguna vez no lo hace: **Manual Deploy** →
**Deploy latest commit**.

## Proteger la demo (opcional)

Cualquiera con el enlace puede usar la demo. Para que no se pueda abusar de ella, la app ya trae de serie:

- **Límite de acciones:** cada visitante puede hacer 60 cambios por minuto (crear, vender, aprobar...) y
  6 «acciones caras» por minuto (simular ventas o despertar al agente). Si se pasa, ve el mensaje «Demasiadas
  acciones seguidas» y a los 60 segundos puede seguir. Leer no tiene límite.
- **Tope de 1.000 productos**, para que nadie llene la base de datos gratuita de Neon.
- **Cabeceras de seguridad** (CSP, anti-iframe, HSTS...) y errores sin detalles internos.

Si quieres que **solo entre quien tenga la contraseña** (por ejemplo, para enseñarla a un cliente), añade
en Render → **Environment** estas dos variables. El navegador pedirá usuario y contraseña al abrir la web:

| Variable | Ejemplo |
| --- | --- |
| `DEMO_USUARIO` | `demo` |
| `DEMO_CLAVE` | una contraseña larga que no uses en otro sitio |

Si no pones contraseña, la web se puede ver pero **no se pueden hacer cambios** (responden con un aviso). Para la
demo pública, abierta a propósito, añade `DEMO_ABIERTA=true`. Los límites también se pueden cambiar con
`LIMITE_ESCRITURAS`, `LIMITE_ACCIONES_CARAS` y `MAX_PRODUCTOS`.

Render comprueba que la app está viva llamando a `/api/salud`, que responde sin tocar la base de datos.

## Volver a los datos de ejemplo

Cuando la demo se haya llenado de ventas y pedidos de las pruebas, lo más fácil es abrir **`/bienvenida`** en la
web y pulsar **«Ver la tienda de ejemplo»**: vacía las tablas y vuelve a cargar el ejemplo en un segundo.
Ese botón solo aparece si añades en Render la variable `PERMITIR_REINICIO=true` (por defecto está desactivado,
porque vacía todas las tablas).

Si prefieres hacerlo desde la base de datos:

1. En Neon, abre **SQL Editor** y ejecuta:

   ```sql
   DROP SCHEMA public CASCADE;
   CREATE SCHEMA public;
   ```

   Esto borra **todas** las tablas. Solo tiene sentido en la demo.
2. En Render, pulsa **Manual Deploy** → **Restart service**. Al arrancar, Flyway ve la base de datos vacía y
   vuelve a crear las tablas y la ferretería de ejemplo.

## Si algo falla

| Lo que ves en los Logs de Render | Causa probable |
| --- | --- |
| `Connection refused` o `UnknownHostException` | `DB_URL` mal copiada: revisa que empieza por `jdbc:postgresql://` y no incluye usuario ni contraseña. |
| `password authentication failed` | `DB_USER` o `DB_PASSWORD` mal copiados (cuidado con espacios al pegar). |
| `Ran out of memory (used over 512MB)` | Raro con la configuración del Dockerfile. Avísame y lo ajustamos. |
| Un mensaje «Demasiadas acciones seguidas» | Es el límite anti-abusos: espera un minuto. Ver «Proteger la demo». |
| La web abre pero las pantallas salen vacías | Abre `https://tu-direccion/api/panel`: si da error, el problema está en la base de datos. |

En Render puedes cambiar las variables en **Environment**; al guardar, el servicio se reinicia solo.

## ¿Y la IA? Opciones para enseñarla sin pagar

| Opción | Coste | Cómo | Cuándo usarla |
| --- | --- | --- | --- |
| **1. Solo reglas** (la que queda configurada) | 0 € | Nada que hacer. | Siempre: la demo funciona 24 h y las decisiones son las mismas. |
| **2. Ollama en tu ordenador + túnel** | 0 € | Ver abajo. Ya funciona con el código actual. | Para una reunión concreta, con tu ordenador encendido. |
| **3. Un LLM en la nube con plan gratis** (Groq, OpenRouter, Gemini...) | 0 € con límites diarios | Hay que añadir al backend un cliente para su API (formato OpenAI). | Si quieres IA en la demo online todo el tiempo. Lo podemos hacer como siguiente paso. |

### Opción 2, paso a paso

Así la demo publicada usa el Ollama de tu ordenador mientras dura la reunión:

1. En tu ordenador, arranca Ollama con el modelo descargado (`ollama pull qwen2.5:3b`).
2. Instala [cloudflared](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/)
   (gratis, sin cuenta para este uso) y ejecuta:

   ```bash
   cloudflared tunnel --url http://localhost:11434 --http-host-header localhost:11434
   ```

   Te dará una dirección del tipo `https://palabras-al-azar.trycloudflare.com`.
3. En Render → **Environment**, cambia `AGENTE_MODO` a `ollama` y añade `OLLAMA_URL` con esa dirección.
   Guarda; el servicio se reinicia.
4. En **Pedidos** verás «Agente con IA local». Al acabar, vuelve a poner `AGENTE_MODO=reglas` y cierra el
   túnel (Ctrl+C).

Mientras el túnel está abierto, cualquiera que conozca esa dirección puede usar tu Ollama, así que ciérralo
al terminar. Si tu ordenador se apaga, el agente vuelve solo al modo reglas.
