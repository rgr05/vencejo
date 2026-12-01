// Copia en TypeScript de CalculadoraPrevision.java y PrevisionService.java (misma fórmula, mismos textos).

import type { CambioPrevision, Prevision } from '../api'
import { NOMBRES_MES, claveMes, mesesEntre, numeroMes, sumarMeses } from './fechas'
import type { EstadoDemo } from './tipos'

const MESES_HISTORIAL = 24
const MESES_RITMO = 3
const MESES_MINIMOS = 3
const MESES_PARA_TEMPORADA = 12
const INDICE_MIN = 0.2
const INDICE_MAX = 4.0
const DIAS_POR_MES = 30
const DIAS_SEGURIDAD = 7
const DIAS_COBERTURA = 14
const MAX_SUGERIDO = 1_000_000

export interface PrevisionDemo extends Prevision {
  picoTemporada: boolean
  notaTemporada: string
}

interface Resultado {
  cambio: CambioPrevision
  conTemporada: boolean
  indices: number[]
  mesClave: string | null
  ventaPrevistaMes: number
  minimoSugerido: number
  objetivoSugerido: number
  mesesConDatos: number
}

const unos = () => new Array<number>(12).fill(1)

function calcular(ventas: Record<string, number>, mesActual: string, primerMes: string | undefined,
  diasEntrega: number, minimoActual: number): Resultado {
  const sinDatos = (meses: number): Resultado => ({
    cambio: 'SIN_DATOS', conTemporada: false, indices: unos(), mesClave: null, ventaPrevistaMes: 0,
    minimoSugerido: 0, objetivoSugerido: 0, mesesConDatos: meses,
  })
  const ultimoCompleto = sumarMeses(mesActual, -1)
  const inicio = sumarMeses(mesActual, -MESES_HISTORIAL)
  let desde = primerMes ?? primerMesConVentas(ventas, inicio, ultimoCompleto)
  if (!desde) return sinDatos(0)
  if (mesesEntre(desde, inicio) > 0) desde = inicio
  const meses = mesesEntre(desde, mesActual)
  if (meses < MESES_MINIMOS) return sinDatos(Math.max(0, meses))

  let indices = unos()
  let conTemporada = false
  if (meses >= MESES_PARA_TEMPORADA) {
    indices = indicesDeTemporada(ventas, desde, ultimoCompleto)
    conTemporada = true
  }
  let recientes = 0
  let equivalentes = 0
  for (let i = 1; i <= MESES_RITMO; i++) {
    const m = sumarMeses(mesActual, -i)
    recientes += ventas[m] ?? 0
    equivalentes += indices[numeroMes(m) - 1]
  }
  const ritmo = recientes / equivalentes
  const siguiente = sumarMeses(mesActual, 1)
  const mesClave = indices[numeroMes(siguiente) - 1] > indices[numeroMes(mesActual) - 1] ? siguiente : mesActual
  const ventaMes = ritmo * indices[numeroMes(mesClave) - 1]
  const diaria = ventaMes / DIAS_POR_MES
  const dias = Math.max(0, diasEntrega) + DIAS_SEGURIDAD
  let minimo = diaria > 0 ? Math.max(1, Math.ceil(diaria * dias - 1e-9)) : 0
  let objetivo = diaria > 0 ? Math.max(minimo + 1, Math.ceil(diaria * (dias + DIAS_COBERTURA) - 1e-9)) : 0
  minimo = Math.min(minimo, MAX_SUGERIDO - 1)
  objetivo = Math.min(objetivo, MAX_SUGERIDO)
  let cambio: CambioPrevision
  if (diaria === 0) cambio = 'SIN_DATOS'
  else if (minimo >= minimoActual + margen(minimoActual)) cambio = 'SUBIR'
  else if (minimo <= minimoActual - margen(minimoActual)) cambio = 'BAJAR'
  else cambio = 'IGUAL'
  return { cambio, conTemporada, indices, mesClave, ventaPrevistaMes: ventaMes, minimoSugerido: minimo, objetivoSugerido: objetivo, mesesConDatos: meses }
}

const margen = (minimo: number) => Math.max(1, Math.ceil(minimo * 0.25))

function indicesDeTemporada(ventas: Record<string, number>, desde: string, hasta: string): number[] {
  const suma = new Array<number>(12).fill(0)
  const veces = new Array<number>(12).fill(0)
  let total = 0
  let meses = 0
  for (let m = desde; mesesEntre(m, hasta) >= 0; m = sumarMeses(m, 1)) {
    const v = ventas[m] ?? 0
    suma[numeroMes(m) - 1] += v
    veces[numeroMes(m) - 1]++
    total += v
    meses++
  }
  const media = meses === 0 ? 0 : total / meses
  const indices = unos()
  if (media <= 0) return indices
  for (let i = 0; i < 12; i++) {
    const indice = (suma[i] + media) / (veces[i] * media + media)
    indices[i] = Math.min(INDICE_MAX, Math.max(INDICE_MIN, indice))
  }
  return indices
}

function primerMesConVentas(ventas: Record<string, number>, desde: string, hasta: string): string | null {
  for (let m = desde; mesesEntre(m, hasta) >= 0; m = sumarMeses(m, 1)) {
    if ((ventas[m] ?? 0) > 0) return m
  }
  return null
}

export function veces(indice: number): string {
  if (indice >= 1.9 && indice < 2.15) return 'el doble'
  if (indice >= 2.85 && indice < 3.15) return 'el triple'
  return `${indice.toFixed(1).replace('.', ',')} veces más`
}

export function textoUnidades(cantidad: number, unidad: string): string {
  return `${cantidad} ${cantidad === 1 ? unidad : plural(unidad)}`
}

function plural(unidad: string): string {
  if (!unidad || unidad === 'ud' || unidad.length <= 2) return unidad
  return 'lrndj'.includes(unidad.slice(-1)) ? `${unidad}es` : `${unidad}s`
}

function explicar(r: Resultado, unidad: string, diasEntrega: number): string {
  if (r.cambio === 'SIN_DATOS') {
    return r.mesesConDatos < MESES_MINIMOS
      ? `Aún no hay suficientes ventas para predecir: hacen falta al menos ${MESES_MINIMOS} meses.`
      : 'No se ha vendido en los últimos meses: mantén tus números.'
  }
  const mes = NOMBRES_MES[numeroMes(r.mesClave!) - 1]
  const cantidad = `alrededor de ${textoUnidades(Math.max(1, Math.round(r.ventaPrevistaMes)), unidad)}`
  const indice = r.indices[numeroMes(r.mesClave!) - 1]
  let temporada: string
  if (!r.conTemporada) temporada = `Vendes ${cantidad} al mes (aún no hay un año de historial para ver la temporada).`
  else if (indice >= 1.25) temporada = `En ${mes} sueles vender ${veces(indice)} que en un mes normal: espero ${cantidad}.`
  else if (indice <= 0.8) temporada = `En ${mes} se vende poco (un ${Math.round(indice * 100)} % de un mes normal): espero ${cantidad}.`
  else temporada = `En ${mes} sueles vender lo normal: espero ${cantidad}.`
  const plazo = `Con ${diasEntrega === 1 ? '1 día' : `${diasEntrega} días`} de entrega y una semana de margen, conviene avisar al quedar ${r.minimoSugerido} y reponer hasta ${r.objetivoSugerido}.`
  return `${temporada} ${plazo}`
}

/** Días de entrega: los de la preferida; si no, la más rápida de las que lo venden; si nadie, 2. */
function diasEntregaDe(e: EstadoDemo, productoId: number, preferida: number | null): number {
  const pref = e.distribuidoras.find((d) => d.id === preferida)
  if (pref) return pref.diasEntrega
  const dias = e.catalogo.filter((o) => o.productoId === productoId)
    .map((o) => e.distribuidoras.find((d) => d.id === o.distribuidoraId)?.diasEntrega)
    .filter((d): d is number => d !== undefined)
  return dias.length ? Math.min(...dias) : 2
}

export function previsiones(e: EstadoDemo, ahora = new Date()): PrevisionDemo[] {
  const mesActual = claveMes(ahora)
  const productos = [...e.productos].sort((a, b) =>
    (a.categoria === null ? 1 : 0) - (b.categoria === null ? 1 : 0)
    || (a.categoria ?? '').localeCompare(b.categoria ?? '', 'es')
    || a.nombre.localeCompare(b.nombre, 'es'))
  return productos.map((p) => {
    const ventas = e.ventasMes[p.id] ?? {}
    const diasEntrega = diasEntregaDe(e, p.id, p.distribuidoraPreferidaId)
    const r = calcular(ventas, mesActual, e.primerMes[p.id], diasEntrega, p.stockMinimo)
    const ultimoAnio = []
    for (let i = 12; i >= 1; i--) {
      const m = sumarMeses(mesActual, -i)
      ultimoAnio.push({ mes: m, etiqueta: NOMBRES_MES[numeroMes(m) - 1].slice(0, 3), unidades: ventas[m] ?? 0 })
    }
    const indiceMesClave = Math.round((r.mesClave ? r.indices[numeroMes(r.mesClave) - 1] : 1) * 100)
    const mesClave = r.mesClave ? NOMBRES_MES[numeroMes(r.mesClave) - 1] : null
    const ventaPrevistaMes = Math.round(r.ventaPrevistaMes)
    const picoTemporada = r.conTemporada && indiceMesClave >= 125
    const base = `Previsión para ${mesClave}: alrededor de ${textoUnidades(Math.max(1, ventaPrevistaMes), p.unidad)}`
    return {
      id: p.id, sku: p.sku, nombre: p.nombre, categoria: p.categoria, unidad: p.unidad,
      stockActual: p.stockActual, stockMinimo: p.stockMinimo, stockObjetivo: p.stockObjetivo,
      distribuidoraPreferidaId: p.distribuidoraPreferidaId, diasEntrega,
      cambio: r.cambio, minimoSugerido: r.minimoSugerido, objetivoSugerido: r.objetivoSugerido,
      mesClave, ventaPrevistaMes, conTemporada: r.conTemporada, indiceMesClave, ultimoAnio,
      explicacion: explicar(r, p.unidad, diasEntrega),
      picoTemporada,
      notaTemporada: picoTemporada ? `${base} (${veces(indiceMesClave / 100)} que un mes normal).` : `${base}.`,
    }
  })
}

export const tieneSugerencia = (p: Prevision) => p.cambio === 'SUBIR' || p.cambio === 'BAJAR'

/** Lo que devuelve la API: sin los campos internos. */
export function aRespuesta(p: PrevisionDemo): Prevision {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { picoTemporada, notaTemporada, ...resto } = p
  return resto
}
