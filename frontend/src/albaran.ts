// Leer un albarán desde una foto, gratis y sin enviar la imagen a ningún servidor:
// el OCR (Tesseract) se ejecuta en el propio navegador del cliente.
// Lo que sale NUNCA se guarda directamente: el cliente lo revisa y corrige antes.

export interface LineaAlbaran {
  incluir: boolean
  codigo: string
  nombre: string
  cantidad: string
  precio: string
  /** La lectura es dudosa: se resalta para que el cliente la mire con calma. */
  dudosa: boolean
}

/** Formatos de imagen que aceptamos y tamaño máximo de la foto original. */
export const TIPOS_IMAGEN = ['image/jpeg', 'image/png', 'image/webp']
export const MAX_BYTES_IMAGEN = 15 * 1024 * 1024
/** Lado mayor tras reducir la foto: suficiente para leer y mucho más rápido que 12 megapíxeles. */
const LADO_MAXIMO = 2000

const RUTA_OCR = `${import.meta.env?.BASE_URL ?? '/'}ocr/v7` // en las pruebas con Node no hay import.meta.env

/**
 * Lee el texto de la foto. Tesseract se carga solo cuando hace falta (import dinámico),
 * así no pesa en la primera carga de la app.
 */
export async function leerTextoDeFoto(foto: File, alProgresar: (porcentaje: number, fase: string) => void): Promise<string> {
  if (!TIPOS_IMAGEN.includes(foto.type)) {
    throw new Error('Ese archivo no es una foto. Usa una imagen JPG, PNG o WEBP.')
  }
  if (foto.size > MAX_BYTES_IMAGEN) {
    throw new Error('La foto pesa demasiado (máximo 15 MB).')
  }
  alProgresar(2, 'Preparando la foto')
  const imagen = await prepararImagen(foto)

  const { createWorker, OEM, PSM } = await import('tesseract.js')
  const worker = await createWorker('spa', OEM.LSTM_ONLY, {
    // Todo desde nuestro dominio (ver scripts/copiar-ocr.mjs): nada de CDN externos
    workerPath: `${RUTA_OCR}/worker.min.js`,
    corePath: RUTA_OCR,
    langPath: RUTA_OCR,
    workerBlobURL: false,
    logger: (m: { status: string; progress: number }) => {
      if (m.status === 'recognizing text') alProgresar(30 + Math.round(m.progress * 70), 'Leyendo el albarán')
      else if (m.status.includes('loading')) alProgresar(5 + Math.round(m.progress * 25), 'Cargando el lector (solo la primera vez)')
    },
  })
  try {
    // PSM 4 = "una columna de texto de tamaños variables": es lo que mejor lee las tablas de un albarán.
    // Conservar los espacios ayuda a separar las columnas (código, descripción, cantidad, precio).
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_COLUMN, preserve_interword_spaces: '1' })
    const { data } = await worker.recognize(imagen)
    return data.text
  } finally {
    await worker.terminate()
  }
}

/** Reduce la foto y la pasa a escala de grises: el OCR va más rápido y acierta más. */
async function prepararImagen(foto: File): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(foto)
  const escala = Math.min(1, LADO_MAXIMO / Math.max(bitmap.width, bitmap.height))
  const lienzo = document.createElement('canvas')
  lienzo.width = Math.round(bitmap.width * escala)
  lienzo.height = Math.round(bitmap.height * escala)
  const ctx = lienzo.getContext('2d')
  if (!ctx) throw new Error('Tu navegador no puede procesar la imagen')
  ctx.filter = 'grayscale(1) contrast(1.2)'
  ctx.drawImage(bitmap, 0, 0, lienzo.width, lienzo.height)
  bitmap.close()
  return lienzo
}

// ---------- Del texto a líneas de producto ----------

/** Filas de un albarán que no son productos (cabeceras, totales, datos fiscales...). */
const NO_ES_PRODUCTO = /\b(total|subtotal|suma|base imponible|iva|i\.v\.a|recargo|albar[aá]n|factura|fecha|cliente|n\.?i\.?f|c\.?i\.?f|tel[eé]fono|tlf|p[aá]gina|direcci[oó]n|forma de pago|vencimiento|portes|transporte|descripci[oó]n|cantidad|importe|precio|referencia|firma|recibido|observaciones)\b/i

const NUMERO = /^-?\d{1,3}(?:\.\d{3})*(?:,\d+)?$|^-?\d+(?:[.,]\d+)?$/

function aNumero(token: string): number | null {
  const limpio = token.replace(/[€$]/g, '').replace(/%$/, '')
  if (!NUMERO.test(limpio)) return null
  // "1.234,50" → 1234.50 ; "4,20" → 4.20 ; "4.20" → 4.20
  const normal = limpio.includes(',') ? limpio.replace(/\./g, '').replace(',', '.') : limpio
  const n = Number(normal)
  return Number.isFinite(n) ? n : null
}

const esEntero = (n: number) => Math.abs(n - Math.round(n)) < 1e-9
const formatear = (n: number) => (esEntero(n) ? String(Math.round(n)) : n.toFixed(2).replace('.', ','))

/**
 * Interpreta cada línea del texto como «[código] descripción cantidad [precio] [dto] [importe]».
 * Es deliberadamente sencillo: lo importante es que el cliente revise el resultado.
 */
export function interpretarAlbaran(texto: string): LineaAlbaran[] {
  const lineas: LineaAlbaran[] = []
  for (const bruta of texto.split(/\r?\n/)) {
    // El OCR suele confundir la «l» de litro con «|»: «1 |» → «1 l»
    const linea = bruta.replace(/(\d) ?\|(?= |$)/g, '$1 l').replace(/[|_]/g, ' ').replace(/\s+/g, ' ').trim()
    if (linea.length < 4 || NO_ES_PRODUCTO.test(linea)) continue

    const tokens = linea.split(' ')
    // Números al final de la línea (cantidad, precio, descuento, importe). Guardamos también el texto original
    // por si alguno resulta ser parte del nombre («Aceite 1 l», «pack 3»).
    const numeros: number[] = []
    const textosNumeros: string[] = []
    while (tokens.length > 1) {
      const ultimo = tokens[tokens.length - 1]
      if (ultimo === '€') { tokens.pop(); continue }
      const n = aNumero(ultimo)
      if (n === null) break
      numeros.unshift(n)
      textosNumeros.unshift(tokens.pop()!)
    }

    // Con importe al final, buscamos qué pareja cantidad × precio (− descuento) da ese importe.
    // Los números anteriores a esa pareja son parte del nombre: «Atún pack 3 | 10 3,45 34,50».
    let inicio = 0
    let cuadra = false
    if (numeros.length >= 3) {
      const importe = numeros[numeros.length - 1]
      for (let k = 0; k + 2 < numeros.length && !cuadra; k++) {
        const [q, p] = [numeros[k], numeros[k + 1]]
        const dto = numeros.length - k === 4 ? numeros[k + 2] : 0
        if (esEntero(q) && q > 0 && Math.abs(q * p * (1 - dto / 100) - importe) <= Math.max(0.05, importe * 0.02)) {
          inicio = k
          cuadra = true
        }
      }
    }
    tokens.push(...textosNumeros.slice(0, inicio))
    const cifras = numeros.slice(inicio)

    // Algunos albaranes ponen la cantidad delante: «6 Tornillo...»
    let cantidadDelante: number | null = null
    if (cifras.length === 0 && tokens.length > 1) {
      const n = aNumero(tokens[0])
      if (n !== null && esEntero(n) && n > 0 && n < 10_000) {
        cantidadDelante = n
        tokens.shift()
      }
    }
    // Código: primera palabra con letras y números (TOR-440, 84123456) o en mayúsculas con guion (GAL-MAR)
    let codigo = ''
    const primera = tokens[0] ?? ''
    const pareceCodigo = /^[A-Za-z0-9][A-Za-z0-9\-/.]{2,}$/.test(primera)
      && (/\d/.test(primera) || /^[A-Z0-9]+[-/.][A-Z0-9]+$/.test(primera))
    if (tokens.length > 1 && pareceCodigo) {
      codigo = tokens.shift()!.toUpperCase()
    }
    const nombre = tokens.join(' ').replace(/^[^\p{L}\d]+/u, '').trim()
    if ((nombre.match(/\p{L}/gu)?.length ?? 0) < 3) continue
    if (cifras.length === 0 && cantidadDelante === null) continue

    let cantidad: number | null = cantidadDelante
    let precio: number | null = null
    let dudosa = false
    if (cifras.length > 0) {
      const [primero, segundo] = cifras
      if (esEntero(primero) && primero > 0) {
        cantidad = primero
        precio = segundo ?? null
        // Había importe pero ninguna pareja cuadraba con él: que lo mire el cliente
        if (cifras.length >= 3 && !cuadra) dudosa = true
      } else {
        // El primer número tiene decimales: probablemente es un precio y no hay cantidad clara
        cantidad = 1
        precio = primero
        dudosa = true
      }
    }
    if (cantidad !== null && cantidad > 10_000) dudosa = true

    lineas.push({
      incluir: true,
      codigo,
      nombre: nombre.slice(0, 160),
      cantidad: cantidad === null ? '' : formatear(cantidad),
      precio: precio === null ? '' : formatear(precio),
      dudosa,
    })
  }
  return lineas
}

/** Convierte las líneas revisadas en un CSV para el importador de siempre (que vuelve a validarlo todo). */
export function lineasACsv(lineas: LineaAlbaran[], distribuidora: string): string {
  const campo = (s: string) => `"${s.replace(/"/g, '""')}"`
  const filas = lineas
    .filter((l) => l.incluir && l.nombre.trim())
    .map((l) => [l.codigo, l.nombre, l.cantidad || '0', distribuidora ? distribuidora : '', distribuidora ? (l.precio || '0') : '']
      .map(campo).join(';'))
  return ['codigo;nombre;stock;distribuidora;precio_compra', ...filas].join('\n')
}
