// Después de `vite build --mode demo`: la versión de prueba son archivos estáticos (sin servidor),
// así que cada ruta de la app lleva su propia copia del index.html. Así abrir o recargar
// /app/inventario o el enlace del portal (/app/portal#...) funciona igual que /app/.
import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const salida = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'web', 'app')
const rutas = ['bienvenida', 'escanear', 'inventario', 'movimientos', 'pedidos', 'temporada', 'distribuidoras', 'portal']

if (!existsSync(join(salida, 'index.html'))) {
  console.error('No encuentro web/app/index.html. Ejecuta antes vite build --mode demo')
  process.exit(1)
}
for (const ruta of rutas) {
  mkdirSync(join(salida, ruta), { recursive: true })
  copyFileSync(join(salida, 'index.html'), join(salida, ruta, 'index.html'))
}
console.log(`Versión de prueba lista en web/app (${rutas.length} rutas)`)
