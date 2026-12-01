// Copia en TypeScript de LectorCsvProductos.java: lee el CSV (o lo pegado desde Excel) del asistente.

import type { FilaImportada } from '../api'
import { ErrorDemo } from './errores'

const MAX_FILAS = 1000
const MAX_STOCK = 1_000_000

type Columna = 'sku' | 'nombre' | 'categoria' | 'unidad' | 'stock' | 'minimo' | 'objetivo' | 'distribuidora' | 'precio' | 'lote'

const ALIAS: [Columna, string[]][] = [
  ['sku', ['sku', 'codigo', 'cod', 'referencia', 'ref']],
  ['nombre', ['nombre', 'producto', 'descripcion', 'articulo']],
  ['categoria', ['categoria', 'familia', 'seccion']],
  ['unidad', ['unidad', 'unidadmedida', 'formato']],
  ['stock', ['stock', 'stockactual', 'cantidad', 'existencias', 'unidades']],
  ['minimo', ['minimo', 'stockminimo', 'min']],
  ['objetivo', ['objetivo', 'stockobjetivo', 'maximo', 'max']],
  ['distribuidora', ['distribuidora', 'proveedor']],
  ['precio', ['precio', 'preciocompra', 'coste', 'costo', 'preciounitario']],
  ['lote', ['lote', 'unidadesporlote', 'multiplo', 'caja']],
]

export interface LecturaCsv {
  filas: FilaImportada[]
  columnasReconocidas: string[]
  columnasIgnoradas: string[]
}

const normalizar = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]/g, '')

function columnaPara(titulo: string): Columna | null {
  const limpio = normalizar(titulo)
  return ALIAS.find(([, alias]) => alias.includes(limpio))?.[0] ?? null
}

function detectarSeparador(cabecera: string): string {
  const contar = (c: string) => cabecera.split(c).length - 1
  const tabs = contar('\t')
  const pyc = contar(';')
  const comas = contar(',')
  if (tabs >= pyc && tabs >= comas && tabs > 0) return '\t'
  return pyc >= comas && pyc > 0 ? ';' : ','
}

function partir(linea: string, sep: string): string[] {
  const campos: string[] = []
  let actual = ''
  let comillas = false
  for (let i = 0; i < linea.length; i++) {
    const c = linea[i]
    if (c === '"') {
      if (comillas && linea[i + 1] === '"') { actual += '"'; i++ } else comillas = !comillas
    } else if (c === sep && !comillas) {
      campos.push(actual)
      actual = ''
    } else actual += c
  }
  campos.push(actual)
  return campos
}

export function leerCsv(texto: string): LecturaCsv {
  if (!texto || !texto.trim()) throw new ErrorDemo(400, 'El archivo está vacío')
  const lineas = texto.replace(/\uFEFF/g, '').split(/\r\n|\r|\n/)
  let primera = 0
  while (primera < lineas.length && !lineas[primera].trim()) primera++
  const sep = detectarSeparador(lineas[primera])
  const titulos = partir(lineas[primera], sep)
  const pos = new Map<Columna, number>()
  const columnasReconocidas: string[] = []
  const columnasIgnoradas: string[] = []
  titulos.forEach((t, i) => {
    const c = columnaPara(t)
    if (c && !pos.has(c)) {
      pos.set(c, i)
      columnasReconocidas.push(t.trim())
    } else if (t.trim()) columnasIgnoradas.push(t.trim())
  })
  if (!pos.has('nombre')) {
    throw new ErrorDemo(400, 'No encuentro la columna «nombre». La primera fila debe tener los títulos, p. ej.: nombre;stock;minimo')
  }
  const filas: FilaImportada[] = []
  const skusVistos = new Set<string>()
  for (let n = primera + 1; n < lineas.length; n++) {
    if (!lineas[n].trim()) continue
    if (filas.length >= MAX_FILAS) throw new ErrorDemo(400, `Como máximo se pueden importar ${MAX_FILAS} productos de una vez`)
    filas.push(leerFila(n + 1, partir(lineas[n], sep), pos, skusVistos))
  }
  if (!filas.length) throw new ErrorDemo(400, 'Solo hay cabecera: añade al menos un producto debajo')
  return { filas, columnasReconocidas, columnasIgnoradas }
}

function leerFila(linea: number, valores: string[], pos: Map<Columna, number>, skusVistos: Set<string>): FilaImportada {
  const errores: string[] = []
  const texto = (c: Columna): string | null => {
    const i = pos.get(c)
    if (i === undefined || i >= valores.length) return null
    const v = valores[i].trim()
    return v || null
  }
  const recortar = (s: string | null, max: number) => (s === null || s.length <= max ? s : s.slice(0, max))
  const enteroOpcional = (c: Columna, nombre: string): number | null => {
    const v = texto(c)
    if (v === null) return null
    const limpio = v.replace(',', '.')
    const numero = Number(limpio)
    if (!/^[+-]?\d+(\.\d+)?$/.test(limpio) || !Number.isInteger(numero)) {
      errores.push(`El ${nombre} «${v}» no es un número entero`)
      return null
    }
    if (numero < 0) { errores.push(`El ${nombre} no puede ser negativo`); return null }
    if (numero > MAX_STOCK) { errores.push(`El ${nombre} ${numero} es demasiado grande`); return null }
    return numero
  }

  const nombre = texto('nombre')
  if (nombre === null) errores.push('Falta el nombre')
  else if (nombre.length > 160) errores.push('El nombre es demasiado largo (máx. 160 letras)')

  let sku = texto('sku')
  if (sku !== null) {
    sku = sku.toUpperCase()
    if (sku.length > 40) errores.push('El código es demasiado largo (máx. 40)')
    else if (skusVistos.has(sku)) errores.push(`El código ${sku} está repetido en el archivo`)
    else skusVistos.add(sku)
  }
  const categoria = recortar(texto('categoria'), 80)
  const u = texto('unidad')
  const unidad = u === null ? 'ud' : recortar(u.toLowerCase(), 20)!
  const stock = enteroOpcional('stock', 'stock') ?? 0
  let minimo = enteroOpcional('minimo', 'mínimo')
  let objetivo = enteroOpcional('objetivo', 'objetivo')
  if (minimo !== null && objetivo === null) objetivo = Math.max(minimo * 2, stock)
  if (minimo === null && objetivo !== null) minimo = 0
  if (minimo !== null && objetivo !== null && objetivo < minimo) {
    errores.push(`El objetivo (${objetivo}) no puede ser menor que el mínimo (${minimo})`)
  }
  const distribuidora = recortar(texto('distribuidora'), 120)
  const precio = leerPrecio(texto('precio'), errores)
  const lote = enteroOpcional('lote', 'lote') ?? 1
  if (lote < 1 || lote > 10_000) errores.push('El lote debe estar entre 1 y 10.000')
  if (distribuidora !== null && precio === null) errores.push(`Indica el precio de compra para la distribuidora ${distribuidora}`)
  return { linea, sku: sku ?? '', nombre, categoria, unidad, stock, minimo, objetivo, distribuidora, precio, lote, errores }
}

function leerPrecio(v: string | null, errores: string[]): number | null {
  if (v === null) return null
  let limpio = v.replace(/€/g, '').replace(/ /g, '').trim()
  if (limpio.includes(',') && limpio.includes('.')) limpio = limpio.replace(/\./g, '')
  limpio = limpio.replace(',', '.')
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(limpio)) {
    errores.push(`El precio «${v}» no es un número`)
    return null
  }
  const precio = Math.round(Number(limpio) * 100) / 100
  if (precio > 99_999_999) { errores.push(`El precio «${v}» es demasiado grande`); return null }
  if (precio < 0) { errores.push('El precio no puede ser negativo'); return null }
  return precio
}
