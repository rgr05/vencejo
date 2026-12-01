// Capturas de la versión de prueba (web/app) en móvil (390 px) y escritorio (1280 px).
// Uso: node capturas.cjs http://localhost:4173 /carpeta/salida
// Avisa si alguna pantalla tiene scroll lateral. Solo abre la dirección que se le pasa.
const { chromium } = require('playwright')
const { mkdirSync } = require('node:fs')

const [, , base = 'http://localhost:4173', salida = '/tmp/capturas'] = process.argv
const rutas = ['', 'inventario', 'movimientos', 'pedidos', 'temporada', 'distribuidoras', 'escanear']
const tamanos = [['movil', { width: 390, height: 844 }], ['escritorio', { width: 1280, height: 800 }]]

;(async () => {
  mkdirSync(salida, { recursive: true })
  const navegador = await chromium.launch()
  let problemas = 0
  for (const [nombre, viewport] of tamanos) {
    const ctx = await navegador.newContext({ viewport, deviceScaleFactor: 1 })
    const pagina = await ctx.newPage()
    for (const ruta of rutas) {
      await pagina.goto(`${base}/app/${ruta}`, { waitUntil: 'networkidle' }).catch(() => {})
      await pagina.waitForTimeout(500)
      const ancho = await pagina.evaluate(() => document.documentElement.scrollWidth)
      const archivo = `${salida}/${nombre}-${ruta || 'panel'}.png`
      await pagina.screenshot({ path: archivo, fullPage: true })
      const mal = ancho > viewport.width
      if (mal) problemas++
      console.log(`${mal ? 'SCROLL LATERAL' : 'ok'}  ${archivo}`)
    }
    await ctx.close()
  }
  await navegador.close()
  process.exit(problemas ? 1 : 0)
})()
