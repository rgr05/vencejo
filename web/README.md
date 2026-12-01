# Web de presentación de Vencejo

Página estática (HTML + CSS + un poco de JavaScript, sin dependencias ni compilación) con la identidad visual de Vencejo.

Qué tiene de interactivo (todo en `index.html`, sin librerías):
- **Simulador** en la portada, con cuatro ejemplos a elegir: alimentación, ferretería, papelería y «En casa».
  El visitante vende (o gasta) productos, ve bajar el stock, salta el aviso y el agente propone un pedido
  por proveedor que se puede aprobar y «recibir». Los ejemplos están en `ESCENARIOS`, dentro del script del simulador.
- **Calculadora** de tiempo y ventas recuperadas. Los supuestos (60 % del tiempo, mitad de las roturas) están en `calcular()`.
- **Modo claro/oscuro**: sigue al sistema y el botón de la cabecera lo cambia (se recuerda en el navegador).
- **Animaciones** suaves al hacer scroll. Se desactivan solas si el visitante pide reducir el movimiento.
- **Preguntas frecuentes** desplegables (`<details>`, funcionan sin JavaScript).
Se publica gratis en **Cloudflare Workers** (activos estáticos), que funciona aunque el repositorio sea privado.
Dirección: https://vencejo.vencejo-app.workers.dev

El archivo `wrangler.jsonc` de la raíz le dice a Cloudflare que publique solo la carpeta `web/`.
En el proyecto de Cloudflare (Settings → Build) debe quedar: *Root directory* `/`, *Build command* vacío
y *Deploy command* `npx wrangler deploy`.

> Los pasos de abajo son para Cloudflare **Pages**, la alternativa equivalente.

## Activarla (una sola vez)

1. Crea una cuenta gratis en https://dash.cloudflare.com/sign-up (no pide tarjeta).
2. En el menú, entra en **Workers & Pages** → **Create** → pestaña **Pages** → **Import an existing Git repository**.
3. Pulsa **Connect GitHub**, autoriza a Cloudflare y dale acceso **solo** al repositorio `rgr05/vencejo`.
4. Elige `vencejo` y pulsa **Begin setup**. Rellena:
   - **Project name**: `vencejo`
   - **Production branch**: `main`
   - **Framework preset**: `None`
   - **Build command**: déjalo vacío
   - **Build output directory**: `web`
5. Pulsa **Save and Deploy**. En menos de un minuto la web estará en `https://<nombre>.pages.dev`.

A partir de ahí, cada cambio que llegue a `main` se publica solo. Las ramas y los PR también reciben
una dirección de vista previa propia.

## Versión de prueba de la app (`/app/`)

**Ahora no se publica.** Mientras Vencejo esté en desarrollo no se ofrece la demo: `web/.assetsignore` deja
la carpeta `app/` fuera de lo que sube Cloudflare, y la web no la enlaza. Además `web/_redirects` manda `/app/` a la portada. Para volver
a publicarla, borra la línea `app` de `web/.assetsignore` y las dos de `web/_redirects`.

Es la app completa (panel, escáner, pedidos, temporada,
portal de distribuidoras, asistente de bienvenida) con datos de ejemplo de un ultramarinos.
No tiene servidor: la API la responde el propio navegador (`frontend/src/demo/`) y lo que hace cada persona
se guarda solo en su navegador. La franja de arriba lo explica y permite empezar de nuevo.

Se genera desde `frontend/` con `npm run build:demo`, que deja los archivos en `web/app/` (se suben al
repositorio porque Cloudflare publica `web/` tal cual). **Vuelve a ejecutarlo tras cambiar el frontend**
para que la versión de prueba no se quede atrás. El build normal (`npm run build`) no incluye nada de la demo.

## Cambios habituales

- **Seguir el desarrollo**: el bloque `#seguir` invita a seguir a @VencejoAI en X o a escribir a `vencejo.app@gmail.com`.
- **«Avísame cuando esté listo»**: el formulario prepara un correo a `vencejo.app@gmail.com` (coste cero, sin servidor).
  Si más adelante quieres guardar los registros solos, se puede cambiar por un formulario gratuito como Formspree.
- **Dominio propio** (opcional): en el proyecto de Cloudflare Pages → **Custom domains**.
- **Verla en local**: abre `web/index.html` en el navegador.
