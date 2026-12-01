// Copia los archivos del lector de albaranes (Tesseract, OCR gratuito) a public/ocr/,
// para servirlos desde nuestro propio dominio: sin CDN externo, así la política de seguridad (CSP)
// sigue permitiendo solo archivos propios y la foto del albarán nunca sale del móvil del cliente.
// Se ejecuta solo antes de `npm run dev` y `npm run build` (ver package.json).
import { copyFileSync, existsSync, mkdirSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..')
const destino = join(raiz, 'public', 'ocr', 'v7')
rmSync(join(raiz, 'public', 'ocr'), { recursive: true, force: true })
mkdirSync(destino, { recursive: true })

const copias = [
  ['node_modules/tesseract.js/dist/worker.min.js', 'worker.min.js'],
  // Solo las variantes "lstm" (el motor moderno, ~3,9 MB cada una); el navegador descarga UNA, la más rápida
  // que soporte. El archivo .wasm.js ya lleva dentro el WebAssembly.
  ...['tesseract-core-lstm', 'tesseract-core-simd-lstm', 'tesseract-core-relaxedsimd-lstm'].map((n) => [
    `node_modules/tesseract.js-core/${n}.wasm.js`, `${n}.wasm.js`,
  ]),
  // Español, versión "best_int": buena precisión y solo ~2 MB
  ['node_modules/@tesseract.js-data/spa/4.0.0_best_int/spa.traineddata.gz', 'spa.traineddata.gz'],
]

for (const [origen, nombre] of copias) {
  const ruta = join(raiz, origen)
  if (!existsSync(ruta)) {
    console.error(`Falta ${origen}. ¿Has ejecutado npm install?`)
    process.exit(1)
  }
  copyFileSync(ruta, join(destino, nombre))
}
console.log(`OCR listo en public/ocr/v7 (${copias.length} archivos)`)
