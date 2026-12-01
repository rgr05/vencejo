# Web de presentación de Vencejo

Página estática (HTML + CSS, sin dependencias ni compilación) con la identidad visual de Vencejo.
Se publica gratis en **GitHub Pages**: https://rgr05.github.io/vencejo/

## Activarla (una sola vez)

1. En GitHub, ve a **Settings → Pages** del repositorio.
2. En **Build and deployment → Source**, elige **GitHub Actions**.
3. Lanza el flujo **Publicar web** desde la pestaña **Actions** (o haz cualquier cambio en `web/` en `main`).

A partir de ahí, cada cambio en `web/` que llegue a `main` se publica solo.

## Cambios habituales

- **Enlace a la demo**: cuando la demo esté en Render, pon su dirección en `DEMO_URL` al final de `index.html`.
  El botón cambia solo a «Abrir la demo».
- **Lista de espera**: el formulario prepara un correo a `vencejo.app@gmail.com` (coste cero, sin servidor).
  Si más adelante quieres guardar los registros solos, se puede cambiar por un formulario gratuito como Formspree.
- **Verla en local**: abre `web/index.html` en el navegador.
