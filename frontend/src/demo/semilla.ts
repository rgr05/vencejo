// Tienda de ejemplo de la versión de prueba: un ultramarinos de barrio con 16 productos, 5 distribuidoras
// y dos años de ventas inventadas (con temporada: turrón en Navidad, helado en verano...).
// Es el equivalente a las migraciones V2 y V20261201_2 del backend, pero para cualquier pequeño comercio.

import type { DistribuidoraDb, EstadoDemo, OfertaDb, ProductoDb } from './tipos'
import { claveMes, sumarMeses } from './fechas'

export const VERSION_DATOS = 1

const DISTRIBUIDORAS: Omit<DistribuidoraDb, 'portalHash' | 'portalCreadoEn'>[] = [
  { id: 1, nombre: 'Lácteos del Valle', email: 'pedidos@lacteosdelvalle.example', telefono: '900 100 101', pedidoMinimo: 30, diasEntrega: 1 },
  { id: 2, nombre: 'Distribuciones Levante', email: 'tienda@distlevante.example', telefono: '900 100 202', pedidoMinimo: 60, diasEntrega: 3 },
  { id: 3, nombre: 'Dulces Artesanos', email: 'pedidos@dulcesartesanos.example', telefono: null, pedidoMinimo: 40, diasEntrega: 4 },
  { id: 4, nombre: 'Bebidas del Sur', email: 'comercial@bebidasdelsur.example', telefono: '900 100 404', pedidoMinimo: 50, diasEntrega: 2 },
  { id: 5, nombre: 'Granja Los Olivos', email: null, telefono: '900 100 505', pedidoMinimo: 20, diasEntrega: 2 },
]

type Perfil = 'normal' | 'navidad' | 'invierno' | 'frio' | 'verano' | 'veranoSuave'

//                      ene  feb  mar  abr  may  jun  jul  ago  sep  oct  nov  dic
const PERFILES: Record<Perfil, number[]> = {
  normal:      [0.9, 0.9, 1.0, 1.1, 1.1, 1.0, 0.9, 0.8, 1.1, 1.1, 1.0, 1.1],
  navidad:     [0.4, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2, 0.3, 0.6, 2.0, 7.3],
  invierno:    [1.4, 1.3, 1.1, 0.9, 0.7, 0.6, 0.6, 0.6, 0.9, 1.1, 1.3, 1.5],
  frio:        [2.0, 1.7, 1.1, 0.6, 0.3, 0.2, 0.2, 0.2, 0.5, 1.0, 1.9, 2.3],
  verano:      [0.2, 0.3, 0.5, 0.9, 1.5, 2.2, 2.6, 2.4, 1.2, 0.6, 0.3, 0.3],
  veranoSuave: [0.6, 0.6, 0.8, 1.0, 1.3, 1.6, 1.8, 1.7, 1.1, 0.8, 0.6, 0.7],
}

// sku, nombre, categoría, unidad, stock, mínimo, objetivo, distribuidora preferida, perfil de ventas
const PRODUCTOS: [string, string, string, string, number, number, number, number | null, Perfil][] = [
  ['LEC-1L', 'Leche entera 1 l', 'Lácteos', 'ud', 10, 12, 36, 1, 'normal'],
  ['YOG-NAT', 'Yogur natural (pack de 4)', 'Lácteos', 'pack', 9, 6, 18, 1, 'normal'],
  ['HUE-12', 'Huevos camperos (docena)', 'Frescos', 'docena', 4, 6, 15, 5, 'normal'],
  ['ACE-1L', 'Aceite de oliva virgen extra 1 l', 'Despensa', 'ud', 3, 5, 14, 2, 'normal'],
  ['CAF-250', 'Café molido natural 250 g', 'Despensa', 'ud', 2, 4, 12, null, 'normal'],
  ['ARR-1K', 'Arroz redondo 1 kg', 'Despensa', 'ud', 18, 6, 20, 2, 'normal'],
  ['LEN-1K', 'Lentejas pardinas 1 kg', 'Despensa', 'ud', 11, 5, 15, 2, 'invierno'],
  ['CHO-300', 'Chocolate a la taza 300 g', 'Despensa', 'ud', 7, 3, 8, 2, 'frio'],
  ['TUR-250', 'Turrón de Jijona 250 g', 'Navidad', 'ud', 6, 4, 10, 3, 'navidad'],
  ['POL-500', 'Polvorones surtidos 500 g', 'Navidad', 'caja', 5, 3, 8, 3, 'navidad'],
  ['PAN-INT', 'Pan de molde integral', 'Panadería', 'ud', 9, 4, 10, 2, 'normal'],
  ['HEL-VAI', 'Helado de vainilla 1 l', 'Congelados', 'ud', 6, 4, 10, 2, 'verano'],
  ['AGU-6', 'Agua mineral 1,5 l (pack de 6)', 'Bebidas', 'pack', 8, 5, 14, 4, 'veranoSuave'],
  ['CER-6', 'Cerveza (pack de 6)', 'Bebidas', 'pack', 0, 4, 12, 4, 'normal'],
  ['PAP-12', 'Papel higiénico (12 rollos)', 'Droguería', 'paquete', 5, 3, 8, 2, 'normal'],
  ['DET-3L', 'Detergente líquido 3 l', 'Droguería', 'ud', 4, 2, 6, 2, 'normal'],
]

// distribuidora, sku, precio, lote. Las últimas son alternativas: el agente elige la más barata si no hay preferida.
const CATALOGO: [number, string, number, number][] = [
  [1, 'LEC-1L', 0.89, 6], [1, 'YOG-NAT', 1.6, 6], [5, 'HUE-12', 2.4, 1], [2, 'ACE-1L', 6.9, 6],
  [2, 'CAF-250', 2.85, 6], [2, 'ARR-1K', 1.2, 10], [2, 'LEN-1K', 1.45, 10], [2, 'CHO-300', 1.95, 6],
  [3, 'TUR-250', 3.8, 4], [3, 'POL-500', 4.2, 6], [2, 'PAN-INT', 1.55, 1], [2, 'HEL-VAI', 3.1, 4],
  [4, 'AGU-6', 2.1, 1], [4, 'CER-6', 3.2, 4], [2, 'PAP-12', 4.5, 1], [2, 'DET-3L', 5.9, 3],
  // alternativas
  [4, 'CAF-250', 2.7, 12], [2, 'LEC-1L', 0.95, 12], [2, 'AGU-6', 2.3, 1],
]

/** Generador de números "aleatorios" con semilla: la tienda de ejemplo sale igual cada vez. */
function aleatorio(semilla: number): () => number {
  let a = semilla >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Código EAN-13 válido (con su dígito de control) a partir de los 12 primeros dígitos. */
function ean13(base12: string): string {
  let suma = 0
  for (let i = 0; i < 12; i++) suma += Number(base12[i]) * (i % 2 === 0 ? 1 : 3)
  return base12 + ((10 - (suma % 10)) % 10)
}

export function estadoVacio(): EstadoDemo {
  return {
    version: VERSION_DATOS,
    tienda: { nombre: 'Mi tienda', tipoNegocio: null, ciudad: null, responsable: null, email: null, esDemo: false, onboardingCompletado: false },
    productos: [],
    distribuidoras: [],
    catalogo: [],
    movimientos: [],
    pedidos: [],
    ventasMes: {},
    primerMes: {},
    siguienteId: { producto: 1, distribuidora: 1, movimiento: 1, pedido: 1, linea: 1 },
    ultimaEjecucion: null,
  }
}

/** La tienda de ejemplo completa. El agente se ejecuta después (como al arrancar el backend). */
export function estadoDeEjemplo(ahora = new Date()): EstadoDemo {
  const e = estadoVacio()
  e.tienda = {
    nombre: 'Ultramarinos Carmen', tipoNegocio: 'Alimentación / ultramarinos', ciudad: 'Sevilla',
    responsable: 'Carmen', email: null, esDemo: true, onboardingCompletado: true,
  }
  e.distribuidoras = DISTRIBUIDORAS.map((d) => ({ ...d, portalHash: null, portalCreadoEn: null }))
  e.siguienteId.distribuidora = DISTRIBUIDORAS.length + 1

  const porSku = new Map<string, ProductoDb>()
  e.productos = PRODUCTOS.map(([sku, nombre, categoria, unidad, stock, minimo, objetivo, dist], i) => {
    const p: ProductoDb = {
      id: i + 1, sku, codigoBarras: ean13(`8412345${String(i + 1).padStart(5, '0')}`), nombre, categoria, unidad,
      stockActual: stock, stockMinimo: minimo, stockObjetivo: objetivo, distribuidoraPreferidaId: dist,
    }
    porSku.set(sku, p)
    return p
  })
  e.siguienteId.producto = e.productos.length + 1

  e.catalogo = CATALOGO.map(([distribuidoraId, sku, precio, lote]): OfertaDb => ({
    distribuidoraId, productoId: porSku.get(sku)!.id, precio, lote,
  }))

  // Historial de ventas: 104 semanas, como el script SQL del backend (ventas un poco por debajo del mínimo)
  const azar = aleatorio(2026)
  const lunes = new Date(ahora)
  lunes.setHours(0, 0, 0, 0)
  lunes.setDate(lunes.getDate() - ((lunes.getDay() + 6) % 7))
  PRODUCTOS.forEach(([, , , , , minimo, , dist, perfil], i) => {
    const id = String(i + 1)
    const dias = DISTRIBUIDORAS.find((d) => d.id === dist)?.diasEntrega ?? 2
    const base = (minimo * 7) / (dias + 7) * 0.8
    const meses: Record<string, number> = {}
    for (let semana = 104; semana >= 1; semana--) {
      const dia = new Date(lunes)
      dia.setDate(dia.getDate() - semana * 7 + 3)
      const factor = PERFILES[perfil][dia.getMonth()]
      const cantidad = Math.floor(base * factor * (0.75 + 0.5 * azar()) + azar())
      if (cantidad > 0) {
        const clave = claveMes(dia)
        meses[clave] = (meses[clave] ?? 0) + cantidad
      }
    }
    e.ventasMes[id] = meses
    e.primerMes[id] = sumarMeses(claveMes(ahora), -24)
  })

  // Movimientos recientes: el inventario inicial y unas cuantas ventas de los últimos días
  const haceDias = (d: number, h: number) => {
    const f = new Date(ahora)
    f.setDate(f.getDate() - d)
    f.setHours(h, (d * 17 + h * 7) % 60, 0, 0)
    // Las ventas de "hoy" nunca pueden ser más tarde que ahora
    if (f > ahora) f.setTime(ahora.getTime() - (h - 8) * 25 * 60_000)
    return f.toISOString()
  }
  // [sku, cantidad, hace cuántos días, hora]. Los 3 últimos días, fijos; antes, 4 semanas de ventas
  // generadas (siempre igual gracias a la semilla) para que el gráfico del panel tenga algo que contar.
  const ventas: [string, number, number, number][] = [
    ['LEC-1L', 6, 2, 10], ['CER-6', 4, 2, 13], ['PAN-INT', 3, 1, 11], ['HUE-12', 2, 1, 12],
    ['ACE-1L', 2, 1, 18], ['CAF-250', 3, 0, 10], ['TUR-250', 2, 0, 12], ['YOG-NAT', 2, 0, 13],
  ]
  const habituales = ['LEC-1L', 'PAN-INT', 'HUE-12', 'YOG-NAT', 'CER-6', 'AGU-6', 'ARR-1K', 'CAF-250', 'TUR-250', 'POL-500']
  for (let dia = 27; dia >= 3; dia--) {
    const sabado = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() - dia).getDay() === 6
    const cuantos = (sabado ? 5 : 3) + Math.floor(azar() * 2)
    for (let i = 0; i < cuantos; i++) {
      const sku = habituales[Math.floor(azar() * habituales.length)]
      ventas.push([sku, 1 + Math.floor(azar() * (sabado ? 5 : 3)), dia, 9 + Math.floor(azar() * 10)])
    }
  }
  // Reposiciones semanales: llega lo que se vendió la semana anterior
  const entradas: [string, number, number][] = []
  for (const dia of [20, 13, 6]) {
    const vendidoSemana = new Map<string, number>()
    for (const [sku, c, d] of ventas) if (d > dia && d <= dia + 7) vendidoSemana.set(sku, (vendidoSemana.get(sku) ?? 0) + c)
    for (const [sku, c] of vendidoSemana) entradas.push([sku, c, dia])
  }
  // El inventario inicial cuadra con el stock de hoy: lo que había, menos lo vendido, más lo recibido
  for (const p of e.productos) {
    const vendido = ventas.filter(([sku]) => sku === p.sku).reduce((t, [, c]) => t + c, 0)
    const recibido = entradas.filter(([sku]) => sku === p.sku).reduce((t, [, c]) => t + c, 0)
    const inicial = p.stockActual + vendido - recibido
    if (inicial > 0) {
      e.movimientos.push({ id: e.siguienteId.movimiento++, productoId: p.id, tipo: 'ENTRADA', cantidad: inicial, motivo: 'Inventario inicial', creadoEn: haceDias(30, 9) })
    }
  }
  const todos: { sku: string; tipo: 'ENTRADA' | 'SALIDA'; cantidad: number; motivo: string; creadoEn: string }[] = [
    ...entradas.map(([sku, cantidad, dia]) => ({ sku, tipo: 'ENTRADA' as const, cantidad, motivo: 'Pedido recibido', creadoEn: haceDias(dia, 8) })),
    ...ventas.map(([sku, cantidad, dia, hora]) => ({ sku, tipo: 'SALIDA' as const, cantidad, motivo: 'Venta', creadoEn: haceDias(dia, hora) })),
  ].sort((a, b) => a.creadoEn.localeCompare(b.creadoEn))
  for (const m of todos) {
    e.movimientos.push({ id: e.siguienteId.movimiento++, productoId: porSku.get(m.sku)!.id, tipo: m.tipo, cantidad: m.cantidad, motivo: m.motivo, creadoEn: m.creadoEn })
  }
  return e
}
