import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'

/** Solo en la versión de prueba: otro título y «no indexar» (que no salga en Google). */
const versionDePrueba: Plugin = {
  name: 'vencejo-version-de-prueba',
  transformIndexHtml: (html) => html
    .replace(/<title>[^<]*<\/title>/, '<title>Vencejo · Versión de prueba</title>')
    .replace('<head>', '<head>\n    <meta name="robots" content="noindex" />'),
}

// En desarrollo, las llamadas a /api se reenvían al backend Spring Boot (puerto 8080).
// Así el navegador cree que todo viene del mismo sitio y no hay problemas de CORS.
//
// `npm run build:demo` (modo "demo") crea la versión de prueba: la misma app, con la API simulada en el
// navegador y datos de ejemplo, publicada en la web de Cloudflare bajo /app/ (carpeta ../web/app).
export default defineConfig(({ mode }) => {
  const demo = mode === 'demo'
  return {
    plugins: [react(), ...(demo ? [versionDePrueba] : [])],
    base: demo ? '/app/' : '/',
    define: { 'import.meta.env.VITE_DEMO': JSON.stringify(demo ? '1' : '') },
    build: demo ? { outDir: '../web/app', emptyOutDir: true } : {},
    server: {
      proxy: {
        '/api': 'http://localhost:8080',
      },
    },
  }
})
