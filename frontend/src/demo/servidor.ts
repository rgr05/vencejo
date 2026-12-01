// "Backend" de la versión de prueba: responde a las mismas direcciones /api/... que Spring Boot,
// con las mismas reglas, pero dentro del navegador. Los datos se guardan en este navegador (localStorage)
// y nunca salen de él. Solo se incluye en el build de prueba (npm run build:demo).

import type {
  ActividadDia, Aviso, Distribuidora, EstadoPedido, Movimiento, Panel, Pedido, Producto, ResultadoAgente, Tienda, TipoMovimiento,
} from '../api'
import type { PedidoPortal, Portal } from '../portal/portalApi'
import { leerCsv } from './csv'
import { ErrorDemo, datoIncorrecto, noExiste, reglaNegocio } from './errores'
import { claveMes } from './fechas'
import { aRespuesta as previsionARespuesta, previsiones, textoUnidades, tieneSugerencia, type PrevisionDemo } from './prevision'
import { VERSION_DATOS, estadoDeEjemplo, estadoVacio } from './semilla'
import type { DistribuidoraDb, EstadoDemo, LineaDb, MovimientoDb, OfertaDb, PedidoDb, ProductoDb } from './tipos'

const CLAVE_ALMACEN = 'vencejo-demo'
const MAX_STOCK = 1_000_000
const MAX_PRODUCTOS = 1000
const MAX_MOVIMIENTOS = 400
const MAX_PEDIDOS_LISTA = 200
const SEGUNDOS_ENTREGA_SIMULADA = 20
const HORAS_RESPETAR_RECHAZO = 24
const MAX_CSV = 64 * 1024

// ---------- Guardar y leer el estado ----------

let memoria: EstadoDemo | null = null

function cargar(): EstadoDemo {
  try {
    const texto = localStorage.getItem(CLAVE_ALMACEN)
    if (texto) {
      const leido = JSON.parse(texto) as EstadoDemo
      if (leido && leido.version === VERSION_DATOS) return leido
    }
  } catch {
    // Navegación privada o almacenamiento bloqueado: seguimos con lo que haya en memoria
  }
  if (memoria) return structuredClone(memoria) // una copia: si la petición falla, no queda a medias
  const nuevo = estadoDeEjemplo()
  ejecutarAgente(nuevo, 'Arranque de la aplicación')
  return nuevo
}

function guardar(e: EstadoDemo) {
  memoria = structuredClone(e)
  try {
    localStorage.setItem(CLAVE_ALMACEN, JSON.stringify(e))
  } catch {
    // Sin espacio o bloqueado: la demo sigue funcionando hasta que se cierre la pestaña
  }
}

/** Vuelve a la tienda de ejemplo del principio. */
export function reiniciarDemo() {
  memoria = null
  try { localStorage.removeItem(CLAVE_ALMACEN) } catch { /* nada que borrar */ }
  guardar(cargar())
}

// ---------- Utilidades ----------

const ahora = () => new Date().toISOString()
const redondear2 = (n: number) => Math.round(n * 100) / 100
const euros = (n: number) => `${redondear2(n).toFixed(2).replace('.', ',')} €`

type Cuerpo = Record<string, unknown>

function objeto(v: unknown): Cuerpo {
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw datoIncorrecto('Faltan datos en la petición')
  return v as Cuerpo
}

function texto(v: unknown, campo: string, max: number, requerido = false): string | null {
  if (v === undefined || v === null || (typeof v === 'string' && !v.trim())) {
    if (requerido) throw datoIncorrecto(`${campo}: no puede estar vacío`)
    return null
  }
  if (typeof v !== 'string') throw datoIncorrecto(`${campo}: debe ser un texto`)
  if (v.length > max) throw datoIncorrecto(`${campo}: como máximo ${max} caracteres`)
  return v.trim()
}

function entero(v: unknown, campo: string, min: number, max: number): number {
  if (typeof v !== 'number' || !Number.isInteger(v)) throw datoIncorrecto(`${campo}: debe ser un número entero`)
  if (v < min || v > max) throw datoIncorrecto(`${campo}: debe estar entre ${min} y ${max}`)
  return v
}

function decimal(v: unknown, campo: string, min: number, max: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw datoIncorrecto(`${campo}: debe ser un número`)
  if (v < min || v > max) throw datoIncorrecto(`${campo}: debe estar entre ${min} y ${max}`)
  return redondear2(v)
}

function idOpcional(v: unknown, campo: string): number | null {
  if (v === undefined || v === null) return null
  return entero(v, campo, 1, Number.MAX_SAFE_INTEGER)
}

function email(v: unknown, campo: string): string | null {
  const t = texto(v, campo, 160)
  if (t !== null && !/^[^\s@]+@[^\s@]+$/.test(t)) throw datoIncorrecto(`${campo}: no es un correo válido`)
  return t
}

function lista(v: unknown, campo: string, max: number): unknown[] {
  if (!Array.isArray(v)) throw datoIncorrecto(`${campo}: falta la lista`)
  if (v.length > max) throw datoIncorrecto(`${campo}: como máximo ${max}`)
  return v
}

function producto(e: EstadoDemo, id: number): ProductoDb {
  const p = e.productos.find((x) => x.id === id)
  if (!p) throw noExiste(`No existe el producto ${id}`)
  return p
}

function distribuidora(e: EstadoDemo, id: number): DistribuidoraDb {
  const d = e.distribuidoras.find((x) => x.id === id)
  if (!d) throw noExiste(`No existe la distribuidora ${id}`)
  return d
}

function pedido(e: EstadoDemo, id: number): PedidoDb {
  const p = e.pedidos.find((x) => x.id === id)
  if (!p) throw noExiste(`No existe el pedido ${id}`)
  return p
}

const estadoStock = (p: ProductoDb) => (p.stockActual === 0 ? 'AGOTADO' : p.stockActual <= p.stockMinimo ? 'BAJO' : 'OK')

const productoRespuesta = (p: ProductoDb): Producto => ({ ...p, estado: estadoStock(p) })

const porCategoriaYNombre = (a: ProductoDb, b: ProductoDb) =>
  (a.categoria === null ? 1 : 0) - (b.categoria === null ? 1 : 0)
  || (a.categoria ?? '').localeCompare(b.categoria ?? '', 'es')
  || a.nombre.localeCompare(b.nombre, 'es')

const recientesPrimero = (a: { creadoEn: string; id: number }, b: { creadoEn: string; id: number }) =>
  b.creadoEn.localeCompare(a.creadoEn) || b.id - a.id

function oferta(e: EstadoDemo, distribuidoraId: number, productoId: number): OfertaDb | undefined {
  return e.catalogo.find((o) => o.distribuidoraId === distribuidoraId && o.productoId === productoId)
}

// ---------- Códigos de barras (CodigoBarras.java) ----------

function normalizarCodigo(entrada: string): string {
  let codigo = entrada.trim().toUpperCase()
  if (codigo.length > 32 || !/^[0-9A-Z.-]{4,32}$/.test(codigo)) {
    throw datoIncorrecto('El código de barras solo puede tener letras, números, guiones o puntos (de 4 a 32)')
  }
  if (/^\d+$/.test(codigo)) {
    const n = codigo.length
    if ([8, 12, 13, 14].includes(n) && !digitoControlCorrecto(codigo)) {
      throw datoIncorrecto(`El código ${codigo} no es válido (el último dígito no cuadra). Vuelve a escanearlo o revísalo.`)
    }
    if (n === 12) codigo = `0${codigo}`
  }
  return codigo
}

function digitoControlCorrecto(d: string): boolean {
  let suma = 0
  const ultimo = d.length - 1
  for (let i = ultimo - 1, peso = 3; i >= 0; i--, peso = 4 - peso) suma += Number(d[i]) * peso
  return (10 - (suma % 10)) % 10 === Number(d[ultimo])
}

function codigoOpcional(v: unknown): string | null {
  const t = texto(v, 'codigoBarras', 32)
  return t === null ? null : normalizarCodigo(t)
}

function comprobarCodigoLibre(e: EstadoDemo, codigo: string | null, idPropio: number | null) {
  if (!codigo) return
  const otro = e.productos.find((p) => p.codigoBarras === codigo && p.id !== idPropio)
  if (otro) throw reglaNegocio(`El código ${codigo} ya es de «${otro.nombre}»`)
}

// ---------- Stock (StockService.java) ----------

/** Productos que han bajado del mínimo en esta petición: al terminar, el agente se pone a trabajar. */
let hayTrabajoParaElAgente: string | null = null

function registrar(e: EstadoDemo, productoId: number, tipo: TipoMovimiento, cantidad: number, motivo: string | null): MovimientoDb {
  const p = producto(e, productoId)
  let variacion: number
  if (tipo === 'ENTRADA' || tipo === 'SALIDA') {
    if (cantidad <= 0) throw datoIncorrecto('La cantidad debe ser mayor que 0')
    variacion = tipo === 'ENTRADA' ? cantidad : -cantidad
  } else {
    if (cantidad === 0) throw datoIncorrecto('Un ajuste no puede ser de 0 unidades')
    variacion = cantidad
  }
  const nuevo = p.stockActual + variacion
  if (nuevo > 2_147_483_647) throw reglaNegocio(`La cantidad es demasiado grande para el stock de ${p.nombre}`)
  if (nuevo < 0) {
    throw reglaNegocio(`Stock insuficiente de ${p.nombre}: hay ${p.stockActual} y se intentan restar ${-variacion}`)
  }
  const estabaBajo = p.stockActual <= p.stockMinimo
  p.stockActual = nuevo
  if (!estabaBajo && nuevo <= p.stockMinimo) hayTrabajoParaElAgente = 'Un producto ha bajado del mínimo'
  if (tipo === 'SALIDA') {
    const mes = claveMes(new Date())
    const ventas = (e.ventasMes[p.id] ??= {})
    ventas[mes] = (ventas[mes] ?? 0) + cantidad
  }
  const m: MovimientoDb = { id: e.siguienteId.movimiento++, productoId, tipo, cantidad, motivo, creadoEn: ahora() }
  e.movimientos.push(m)
  if (e.movimientos.length > MAX_MOVIMIENTOS) {
    e.movimientos = e.movimientos.sort((a, b) => recientesPrimero(b, a)).slice(-MAX_MOVIMIENTOS)
  }
  return m
}

function movimientoRespuesta(e: EstadoDemo, m: MovimientoDb): Movimiento {
  const p = e.productos.find((x) => x.id === m.productoId)
  return { ...m, productoNombre: p?.nombre ?? '—', sku: p?.sku ?? '—' }
}

// ---------- Productos ----------

function crearProducto(e: EstadoDemo, c: Cuerpo, codigoLibre = true): ProductoDb {
  if (e.productos.length >= MAX_PRODUCTOS) throw reglaNegocio(`La demo admite como máximo ${MAX_PRODUCTOS} productos`)
  const sku = texto(c.sku, 'sku', 40, true)!.toUpperCase()
  if (e.productos.some((p) => p.sku === sku)) throw reglaNegocio(`Ya existe un producto con el SKU ${sku}`)
  const codigo = codigoOpcional(c.codigoBarras)
  if (codigoLibre) comprobarCodigoLibre(e, codigo, null)
  const minimo = entero(c.stockMinimo, 'stockMinimo', 0, MAX_STOCK)
  const objetivo = entero(c.stockObjetivo, 'stockObjetivo', 0, MAX_STOCK)
  if (objetivo < minimo) throw datoIncorrecto('El stock objetivo no puede ser menor que el mínimo')
  const inicial = entero(c.stockInicial, 'stockInicial', 0, MAX_STOCK)
  const preferida = idOpcional(c.distribuidoraPreferidaId, 'distribuidoraPreferidaId')
  if (preferida !== null) distribuidora(e, preferida)
  const p: ProductoDb = {
    id: e.siguienteId.producto++, sku, codigoBarras: codigo,
    nombre: texto(c.nombre, 'nombre', 160, true)!, categoria: texto(c.categoria, 'categoria', 80),
    unidad: texto(c.unidad, 'unidad', 20, true)!, stockActual: 0, stockMinimo: minimo, stockObjetivo: objetivo,
    distribuidoraPreferidaId: preferida,
  }
  e.productos.push(p)
  e.primerMes[p.id] = claveMes(new Date())
  if (inicial > 0) registrar(e, p.id, 'ENTRADA', inicial, 'Alta de producto')
  return p
}

function editarProducto(e: EstadoDemo, id: number, c: Cuerpo): ProductoDb {
  const p = producto(e, id)
  const minimo = entero(c.stockMinimo, 'stockMinimo', 0, MAX_STOCK)
  const objetivo = entero(c.stockObjetivo, 'stockObjetivo', 0, MAX_STOCK)
  if (objetivo < minimo) throw datoIncorrecto('El stock objetivo no puede ser menor que el mínimo')
  const preferida = idOpcional(c.distribuidoraPreferidaId, 'distribuidoraPreferidaId')
  if (preferida !== null) distribuidora(e, preferida)
  p.nombre = texto(c.nombre, 'nombre', 160, true)!
  p.categoria = texto(c.categoria, 'categoria', 80)
  p.unidad = texto(c.unidad, 'unidad', 20, true)!
  p.stockMinimo = minimo
  p.stockObjetivo = objetivo
  p.distribuidoraPreferidaId = preferida
  return p
}

// ---------- Avisos y panel ----------

function avisos(e: EstadoDemo): Aviso[] {
  return e.productos.filter((p) => p.stockActual <= p.stockMinimo)
    .sort((a, b) => {
      const agotado = (b.stockActual === 0 ? 1 : 0) - (a.stockActual === 0 ? 1 : 0)
      if (agotado) return agotado
      const ra = a.stockMinimo === 0 ? -1 : a.stockActual / a.stockMinimo
      const rb = b.stockMinimo === 0 ? -1 : b.stockActual / b.stockMinimo
      return ra - rb || a.nombre.localeCompare(b.nombre, 'es')
    })
    .map((p) => ({
      id: p.id, sku: p.sku, nombre: p.nombre, categoria: p.categoria, unidad: p.unidad, stockActual: p.stockActual,
      stockMinimo: p.stockMinimo, stockObjetivo: p.stockObjetivo, cantidadSugerida: p.stockObjetivo - p.stockActual,
      distribuidoraPreferidaId: p.distribuidoraPreferidaId,
    }))
}

/** Como el backend: salidas y entradas de cada uno de los últimos `dias` días (hora local), también los vacíos. */
function actividad(e: EstadoDemo, dias: number): ActividadDia[] {
  const clave = (f: Date) => `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`
  const resultado: ActividadDia[] = []
  const indice = new Map<string, ActividadDia>()
  const hoy = new Date()
  for (let i = dias - 1; i >= 0; i--) {
    const d = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() - i)
    const fila = { dia: clave(d), salidas: 0, entradas: 0 }
    resultado.push(fila)
    indice.set(fila.dia, fila)
  }
  for (const m of e.movimientos) {
    const fila = indice.get(clave(new Date(m.creadoEn)))
    if (!fila) continue
    if (m.tipo === 'SALIDA') fila.salidas += m.cantidad
    else if (m.tipo === 'ENTRADA') fila.entradas += m.cantidad
  }
  return resultado
}

function tienda(e: EstadoDemo): Tienda {
  return {
    datos: { ...e.tienda },
    progreso: {
      productos: e.productos.length,
      conMinimo: e.productos.filter((p) => p.stockMinimo > 0).length,
      distribuidoras: e.distribuidoras.length,
      conDistribuidora: new Set(e.catalogo.map((o) => o.productoId)).size,
      enStockBajo: e.productos.filter((p) => p.stockActual <= p.stockMinimo).length,
      pedidos: e.pedidos.length,
    },
    permitirReinicio: true,
  }
}

function datosTienda(v: unknown) {
  const c = objeto(v)
  return {
    nombre: texto(c.nombre, 'nombre', 120, true)!,
    tipoNegocio: texto(c.tipoNegocio, 'tipoNegocio', 60),
    ciudad: texto(c.ciudad, 'ciudad', 80),
    responsable: texto(c.responsable, 'responsable', 120),
    email: email(c.email, 'email'),
  }
}

// ---------- Distribuidoras ----------

function distribuidoraRespuesta(e: EstadoDemo, d: DistribuidoraDb): Distribuidora {
  return {
    id: d.id, nombre: d.nombre, email: d.email, telefono: d.telefono, pedidoMinimo: d.pedidoMinimo,
    diasEntrega: d.diasEntrega, productosEnCatalogo: e.catalogo.filter((o) => o.distribuidoraId === d.id).length,
    usaPortal: d.portalHash !== null, portalEnlaceCreadoEn: d.portalCreadoEn,
  }
}

function crearDistribuidora(e: EstadoDemo, c: Cuerpo): number {
  const nombre = texto(c.nombre, 'nombre', 120, true)!
  if (e.distribuidoras.some((d) => d.nombre.toLowerCase() === nombre.toLowerCase())) {
    throw reglaNegocio(`Ya tienes una distribuidora llamada ${nombre}`)
  }
  const d: DistribuidoraDb = {
    id: e.siguienteId.distribuidora++, nombre, email: email(c.email, 'email'), telefono: texto(c.telefono, 'telefono', 30),
    pedidoMinimo: c.pedidoMinimo === undefined || c.pedidoMinimo === null ? 0 : decimal(c.pedidoMinimo, 'pedidoMinimo', 0, 99_999_999),
    diasEntrega: entero(c.diasEntrega, 'diasEntrega', 0, 60), portalHash: null, portalCreadoEn: null,
  }
  e.distribuidoras.push(d)
  return d.id
}

function guardarOferta(e: EstadoDemo, distribuidoraId: number, productoId: number, precio: number, lote: number) {
  const o = oferta(e, distribuidoraId, productoId)
  if (o) { o.precio = precio; o.lote = lote } else e.catalogo.push({ distribuidoraId, productoId, precio, lote })
}

// ---------- Pedidos (Pedido.java, PedidoService.java) ----------

const totalDe = (p: PedidoDb) => redondear2(p.lineas.reduce((t, l) => t + l.precio * l.cantidad, 0))

function pedidoRespuesta(e: EstadoDemo, p: PedidoDb): Pedido {
  const d = distribuidora(e, p.distribuidoraId)
  const total = totalDe(p)
  let entregaPrevista: string | null = null
  if (p.enviadoEn) {
    const f = new Date(p.enviadoEn)
    if (p.viaPortal) f.setDate(f.getDate() + d.diasEntrega)
    else f.setSeconds(f.getSeconds() + SEGUNDOS_ENTREGA_SIMULADA)
    entregaPrevista = f.toISOString()
  }
  return {
    id: p.id, distribuidoraId: d.id, distribuidoraNombre: d.nombre, diasEntrega: d.diasEntrega,
    pedidoMinimo: d.pedidoMinimo, llegaAlPedidoMinimo: total >= d.pedidoMinimo, estado: p.estado, origen: p.origen,
    explicacionAgente: p.explicacion, redactadoPor: p.redactadoPor, referenciaDistribuidora: p.referencia, total,
    creadoEn: p.creadoEn, aprobadoEn: p.aprobadoEn, enviadoEn: p.enviadoEn, recibidoEn: p.recibidoEn,
    rechazadoEn: p.rechazadoEn, entregaPrevista, viaPortal: p.viaPortal, confirmadoEn: p.confirmadoEn,
    rechazadoPor: p.rechazadoPor, notaDistribuidora: p.nota,
    lineas: p.lineas.map((l) => {
      const prod = producto(e, l.productoId)
      return {
        id: l.id, productoId: prod.id, sku: prod.sku, nombre: prod.nombre, unidad: prod.unidad, cantidad: l.cantidad,
        cantidadSolicitada: l.cantidadSolicitada, unidadesPorLote: oferta(e, d.id, prod.id)?.lote ?? 1,
        precioUnitario: l.precio, subtotal: redondear2(l.precio * l.cantidad), stockActual: prod.stockActual,
        stockMinimo: prod.stockMinimo, stockObjetivo: prod.stockObjetivo,
      }
    }),
  }
}

function exigirBorrador(p: PedidoDb, accion: string) {
  if (p.estado !== 'BORRADOR') {
    throw reglaNegocio(`El pedido ${p.id} está ${p.estado.toLowerCase()}: solo se puede ${accion} mientras es un borrador`)
  }
}

function buscarLinea(p: PedidoDb, lineaId: number): LineaDb {
  const l = p.lineas.find((x) => x.id === lineaId)
  if (!l) throw reglaNegocio(`La línea ${lineaId} no es de este pedido`)
  return l
}

/** "SIN-48213": referencia que da la distribuidora simulada. */
function iniciales(nombre: string): string {
  const letras = nombre.split(/[\s-]+/).filter((p) => p.length > 2).map((p) => p[0].toUpperCase()).join('')
  return letras ? letras.slice(0, 3) : 'DIS'
}

function recibir(e: EstadoDemo, p: PedidoDb) {
  if (p.estado !== 'ENVIADO') throw reglaNegocio('Solo se reciben pedidos enviados')
  p.estado = 'RECIBIDO'
  p.recibidoEn = ahora()
  for (const l of p.lineas) {
    if (l.cantidad > 0) registrar(e, l.productoId, 'ENTRADA', l.cantidad, `Pedido #${p.id} recibido (${p.referencia})`)
  }
}

/** La distribuidora simulada entrega a los 20 segundos (lo que en el backend hace la tarea programada). */
function procesarEntregas(e: EstadoDemo) {
  const limite = Date.now() - SEGUNDOS_ENTREGA_SIMULADA * 1000
  for (const p of e.pedidos) {
    if (p.estado === 'ENVIADO' && !p.viaPortal && p.enviadoEn && new Date(p.enviadoEn).getTime() < limite) recibir(e, p)
  }
}

// ---------- Agente de reposición (AgenteReposicion.java, PlanificadorReposicion.java, Redaccion.java) ----------

interface OfertaAgente { distribuidoraId: number; distribuidoraNombre: string; diasEntrega: number; precio: number; lote: number }
interface Propuesta { aviso: Aviso; oferta: OfertaAgente; cantidad: number; motivo: string; nota: string | null }

function cantidadAPedir(actual: number, objetivo: number, lote: number): number {
  const l = Math.max(1, lote)
  return Math.ceil(Math.max(1, objetivo - actual) / l) * l
}

const coste = (a: Aviso, o: OfertaAgente) => o.precio * cantidadAPedir(a.stockActual, a.stockObjetivo, o.lote)

function elegir(a: Aviso, candidatos: OfertaAgente[]): { oferta: OfertaAgente; motivo: string } {
  const preferida = candidatos.find((o) => o.distribuidoraId === a.distribuidoraPreferidaId)
  if (preferida) return { oferta: preferida, motivo: 'es tu distribuidora preferida para este producto' }
  if (candidatos.length === 1) return { oferta: candidatos[0], motivo: 'es la única que lo vende' }
  const barata = [...candidatos].sort((x, y) => coste(a, x) - coste(a, y) || x.diasEntrega - y.diasEntrega)[0]
  return { oferta: barata, motivo: `es la opción más barata para la cantidad que hace falta (${euros(coste(a, barata))})` }
}

function lineaExplicada(l: Propuesta): string {
  const a = l.aviso
  const quedan = a.stockActual === 0 ? 'está agotado'
    : a.stockActual === 1 ? `queda ${textoUnidades(1, a.unidad)}` : `quedan ${textoUnidades(a.stockActual, a.unidad)}`
  const lote = l.oferta.lote
  const nLotes = l.cantidad / Math.max(1, lote)
  const lotes = lote <= 1 ? '' : ` (${nLotes} ${nLotes === 1 ? 'lote' : 'lotes'} de ${lote})`
  const minimo = l.nota === null ? ` y el mínimo es ${a.stockMinimo}` : `; para esta temporada conviene tener al menos ${a.stockMinimo}`
  let t = `- ${a.nombre}: ${quedan}${minimo}. Pido ${textoUnidades(l.cantidad, a.unidad)}${lotes} para llegar a ${a.stockObjetivo}.`
  if (l.nota) t += ` ${l.nota}`
  if (a.distribuidoraPreferidaId !== l.oferta.distribuidoraId) t += ` Elijo ${l.oferta.distribuidoraNombre}: ${l.motivo}.`
  return t
}

function explicarPorReglas(lineas: Propuesta[]): string {
  const o = lineas[0].oferta
  const dias = o.diasEntrega === 1 ? '1 día' : `${o.diasEntrega} días`
  return `Propongo pedir ${lineas.length} ${lineas.length === 1 ? 'producto' : 'productos'} a ${o.distribuidoraNombre}, que entrega en ${dias}.\n`
    + lineas.map(lineaExplicada).join('\n')
}

function ajustarPorTemporada(e: EstadoDemo, normales: Aviso[], notas: Map<number, string>): Aviso[] {
  const prev = new Map<number, PrevisionDemo>(previsiones(e).map((p) => [p.id, p]))
  const resultado: Aviso[] = []
  const incluidos = new Set<number>()
  for (const a of normales) {
    incluidos.add(a.id)
    const p = prev.get(a.id)
    if (p && p.picoTemporada && p.cambio === 'SUBIR' && p.objetivoSugerido > a.stockObjetivo) {
      const minimo = Math.max(a.stockMinimo, p.minimoSugerido)
      resultado.push({ ...a, stockMinimo: minimo, stockObjetivo: p.objetivoSugerido, cantidadSugerida: p.objetivoSugerido - a.stockActual })
      notas.set(a.id, p.notaTemporada)
    } else resultado.push(a)
  }
  for (const p of prev.values()) {
    if (!incluidos.has(p.id) && p.picoTemporada && p.cambio === 'SUBIR' && p.minimoSugerido > p.stockMinimo
      && p.stockActual <= p.minimoSugerido) {
      const objetivo = Math.max(p.stockObjetivo, p.objetivoSugerido)
      resultado.push({
        id: p.id, sku: p.sku, nombre: p.nombre, categoria: p.categoria, unidad: p.unidad, stockActual: p.stockActual,
        stockMinimo: p.minimoSugerido, stockObjetivo: objetivo, cantidadSugerida: objetivo - p.stockActual,
        distribuidoraPreferidaId: p.distribuidoraPreferidaId,
      })
      notas.set(p.id, p.notaTemporada)
    }
  }
  return resultado
}

function ejecutarAgente(e: EstadoDemo, disparador: string): ResultadoAgente {
  const notas = new Map<number, string>()
  const enStockBajo = ajustarPorTemporada(e, avisos(e), notas)
  const excluidos = new Set<number>()
  const desde = Date.now() - HORAS_RESPETAR_RECHAZO * 3600_000
  for (const p of e.pedidos) {
    if (['BORRADOR', 'APROBADO', 'CONFIRMADO', 'ENVIADO'].includes(p.estado)) {
      p.lineas.filter((l) => l.cantidad > 0).forEach((l) => excluidos.add(l.productoId))
    }
    if (p.estado === 'RECHAZADO' && p.rechazadoPor !== 'DISTRIBUIDORA' && p.rechazadoEn && new Date(p.rechazadoEn).getTime() > desde) {
      p.lineas.forEach((l) => excluidos.add(l.productoId))
    }
  }
  const pendientes = enStockBajo.filter((a) => !excluidos.has(a.id))
  const sinDistribuidora: string[] = []
  const porDistribuidora = new Map<number, Propuesta[]>()
  for (const a of pendientes) {
    const candidatos: OfertaAgente[] = e.catalogo.filter((o) => o.productoId === a.id)
      .map((o) => {
        const d = distribuidora(e, o.distribuidoraId)
        return { distribuidoraId: d.id, distribuidoraNombre: d.nombre, diasEntrega: d.diasEntrega, precio: o.precio, lote: o.lote }
      })
      .sort((x, y) => x.precio - y.precio)
    if (!candidatos.length) { sinDistribuidora.push(a.nombre); continue }
    const { oferta: o, motivo } = elegir(a, candidatos)
    const lineas = porDistribuidora.get(o.distribuidoraId) ?? []
    lineas.push({ aviso: a, oferta: o, cantidad: cantidadAPedir(a.stockActual, a.stockObjetivo, o.lote), motivo, nota: notas.get(a.id) ?? null })
    porDistribuidora.set(o.distribuidoraId, lineas)
  }
  const nuevos: number[] = []
  const ampliados: number[] = []
  for (const [distribuidoraId, lineas] of porDistribuidora) {
    let p = e.pedidos.find((x) => x.distribuidoraId === distribuidoraId && x.estado === 'BORRADOR' && x.origen === 'AGENTE')
    const esNuevo = !p
    if (!p) {
      p = {
        id: e.siguienteId.pedido++, distribuidoraId, estado: 'BORRADOR', origen: 'AGENTE', explicacion: null, redactadoPor: null,
        referencia: null, creadoEn: ahora(), aprobadoEn: null, enviadoEn: null, recibidoEn: null, rechazadoEn: null,
        confirmadoEn: null, viaPortal: false, rechazadoPor: null, nota: null, lineas: [],
      }
      e.pedidos.push(p)
    }
    for (const l of lineas) {
      p.lineas.push({ id: e.siguienteId.linea++, productoId: l.aviso.id, cantidad: l.cantidad, cantidadSolicitada: null, precio: l.oferta.precio })
    }
    p.explicacion = esNuevo || !p.explicacion
      ? explicarPorReglas(lineas)
      : `${p.explicacion}\n\nAñadido después:\n${lineas.map(lineaExplicada).join('\n')}`
    p.redactadoPor = 'Reglas'
    ;(esNuevo ? nuevos : ampliados).push(p.id)
  }
  const resultado: ResultadoAgente = {
    disparador, ejecutadoEn: ahora(), modo: 'Solo reglas',
    avisoModo: 'En la versión de prueba el agente funciona solo con reglas (sin IA).',
    productosEnStockBajo: enStockBajo.length, productosYaEnPedido: enStockBajo.length - pendientes.length,
    pedidosNuevos: nuevos, pedidosAmpliados: ampliados,
    lineasPropuestas: [...porDistribuidora.values()].reduce((t, l) => t + l.length, 0),
    productosSinDistribuidora: sinDistribuidora,
  }
  e.ultimaEjecucion = resultado
  return resultado
}

function resumenAgente(r: ResultadoAgente): string {
  if (r.lineasPropuestas === 0) {
    return r.productosEnStockBajo === 0 ? 'No hay productos en stock bajo: nada que pedir.'
      : 'Todos los productos en stock bajo ya están en algún pedido.'
  }
  return `He preparado ${r.lineasPropuestas} ${r.lineasPropuestas === 1 ? 'línea' : 'líneas'} en `
    + `${r.pedidosNuevos.length + r.pedidosAmpliados.length} borrador(es) de pedido. Revísalos y apruébalos.`
}

// ---------- Portal de distribuidoras (PortalService.java) ----------

async function huella(secreto: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secreto))
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('')
}

function nuevoSecreto(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

const enlaceNoValido = () => new ErrorDemo(401, 'Este enlace no es válido o la tienda lo ha cambiado. Pide a la tienda el enlace nuevo.')

function autenticar(e: EstadoDemo, hash: string | null): DistribuidoraDb {
  const d = hash ? e.distribuidoras.find((x) => x.portalHash === hash) : undefined
  if (!d) throw enlaceNoValido()
  return d
}

function pedidoPortal(e: EstadoDemo, id: number, d: DistribuidoraDb): PedidoDb {
  const p = e.pedidos.find((x) => x.id === id && x.distribuidoraId === d.id && x.viaPortal)
  if (!p) throw noExiste(`No existe el pedido ${id} en tu portal`)
  return p
}

function exigirPendienteDeConfirmar(p: PedidoDb) {
  if (!p.viaPortal || p.estado !== 'APROBADO') {
    throw reglaNegocio(`Este pedido ya está ${p.estado.toLowerCase()}: ya no se puede confirmar, cambiar ni rechazar`)
  }
}

const limpiar = (t: unknown): string | null => {
  if (typeof t !== 'string') return null
  // eslint-disable-next-line no-control-regex
  const l = t.replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, ' ').trim()
  return l || null
}

function pedidoPortalRespuesta(e: EstadoDemo, p: PedidoDb): PedidoPortal {
  return {
    id: p.id, estado: p.estado as PedidoPortal['estado'], referencia: p.referencia, nota: p.nota, total: totalDe(p),
    aprobadoEn: p.aprobadoEn, confirmadoEn: p.confirmadoEn, enviadoEn: p.enviadoEn, recibidoEn: p.recibidoEn,
    rechazadoEn: p.rechazadoEn,
    lineas: p.lineas.map((l) => {
      const prod = producto(e, l.productoId)
      return {
        id: l.id, sku: prod.sku, nombre: prod.nombre, unidad: prod.unidad, cantidad: l.cantidad,
        cantidadSolicitada: l.cantidadSolicitada, unidadesPorLote: oferta(e, p.distribuidoraId, prod.id)?.lote ?? 1,
        precioUnitario: l.precio, subtotal: redondear2(l.precio * l.cantidad),
      }
    }),
  }
}

// ---------- Rutas ----------

export interface Peticion {
  metodo: string
  ruta: string
  params: URLSearchParams
  cuerpo: unknown
  textoPlano: string
  hashPortal: string | null
}

type Manejador = (e: EstadoDemo, p: Peticion, m: RegExpMatchArray) => unknown

const ID = '(\\d{1,15})'
const rutas: [string, RegExp, Manejador][] = [
  ['GET', /^\/api\/salud$/, () => ({ estado: 'ok' })],

  // Tienda y asistente
  ['GET', /^\/api\/tienda$/, (e) => tienda(e)],
  ['PUT', /^\/api\/tienda$/, (e, p) => { Object.assign(e.tienda, datosTienda(p.cuerpo)); return tienda(e) }],
  ['POST', /^\/api\/onboarding\/empezar$/, (e, p) => {
    const c = objeto(p.cuerpo)
    if (c.ejemplo === true) {
      const ejemplo = estadoDeEjemplo()
      ejemplo.tienda.onboardingCompletado = false
      Object.assign(e, ejemplo)
      return tienda(e)
    }
    if (!c.datos) throw datoIncorrecto('Faltan los datos de la tienda')
    const datos = datosTienda(c.datos)
    Object.assign(e, estadoVacio())
    e.tienda = { ...datos, esDemo: false, onboardingCompletado: false }
    return tienda(e)
  }],
  ['POST', /^\/api\/onboarding\/importar$/, (e, p) => {
    if (p.textoPlano.length > MAX_CSV) throw datoIncorrecto('El archivo es demasiado grande: divídelo en varios de unos 500 productos')
    const lectura = leerCsv(p.textoPlano)
    const existentes = new Set(e.productos.map((x) => x.sku))
    const usados = new Set([...existentes, ...lectura.filas.map((f) => f.sku).filter((s): s is string => !!s)])
    let contador = 1
    const filas = lectura.filas.map((f) => {
      if (!f.sku) {
        let generado: string
        do generado = `PRD-${String(contador++).padStart(4, '0')}`; while (usados.has(generado))
        usados.add(generado)
        return { ...f, sku: generado }
      }
      if (existentes.has(f.sku)) return { ...f, errores: [...f.errores, `Ya tienes un producto con el código ${f.sku}`] }
      return f
    })
    const validas = filas.filter((f) => !f.errores.length).length
    const resultado = { filas, columnasReconocidas: lectura.columnasReconocidas, columnasIgnoradas: lectura.columnasIgnoradas,
      validas, conErrores: filas.length - validas, creados: 0, distribuidorasNuevas: [] as string[] }
    if (p.params.get('confirmar') !== 'true') return resultado
    if (e.productos.length + validas > MAX_PRODUCTOS) {
      throw reglaNegocio(`Con estos ${validas} tendrías ${e.productos.length + validas} productos y el máximo es ${MAX_PRODUCTOS}`)
    }
    for (const f of filas) {
      if (f.errores.length) continue
      let distId: number | null = null
      if (f.distribuidora) {
        const existente = e.distribuidoras.find((d) => d.nombre.toLowerCase() === f.distribuidora!.toLowerCase())
        if (existente) distId = existente.id
        else {
          distId = crearDistribuidora(e, { nombre: f.distribuidora, diasEntrega: 2 })
          resultado.distribuidorasNuevas.push(f.distribuidora)
        }
      }
      const nuevo = crearProducto(e, {
        sku: f.sku, nombre: f.nombre, categoria: f.categoria, unidad: f.unidad, stockInicial: f.stock,
        stockMinimo: f.minimo ?? 0, stockObjetivo: f.objetivo ?? 0, distribuidoraPreferidaId: distId,
      })
      if (distId !== null) guardarOferta(e, distId, nuevo.id, f.precio ?? 0, f.lote)
      resultado.creados++
    }
    return resultado
  }],
  ['PUT', /^\/api\/onboarding\/umbrales$/, (e, p) => {
    const umbrales = lista(objeto(p.cuerpo).umbrales, 'umbrales', 1000).map(objeto)
    for (const u of umbrales) {
      const prod = producto(e, entero(u.productoId, 'productoId', 1, Number.MAX_SAFE_INTEGER))
      const min = entero(u.stockMinimo, 'stockMinimo', 0, MAX_STOCK)
      const obj = entero(u.stockObjetivo, 'stockObjetivo', 0, MAX_STOCK)
      if (obj < min) throw datoIncorrecto(`El objetivo no puede ser menor que el mínimo (producto ${prod.id})`)
      prod.stockMinimo = min
      prod.stockObjetivo = obj
    }
    return { actualizados: umbrales.length }
  }],
  ['PUT', /^\/api\/onboarding\/catalogo$/, (e, p) => {
    const asignaciones = lista(objeto(p.cuerpo).asignaciones, 'asignaciones', 1000).map(objeto)
    for (const a of asignaciones) {
      const prod = producto(e, entero(a.productoId, 'productoId', 1, Number.MAX_SAFE_INTEGER))
      const dist = distribuidora(e, entero(a.distribuidoraId, 'distribuidoraId', 1, Number.MAX_SAFE_INTEGER))
      guardarOferta(e, dist.id, prod.id, decimal(a.precioUnitario, 'precioUnitario', 0, 99_999_999),
        entero(a.unidadesPorLote, 'unidadesPorLote', 1, 10_000))
      prod.distribuidoraPreferidaId = dist.id
    }
    return { guardados: asignaciones.length }
  }],
  ['POST', /^\/api\/onboarding\/completar$/, (e) => { e.tienda.onboardingCompletado = true; return tienda(e) }],

  // Panel
  ['GET', /^\/api\/panel$/, (e): Panel => ({
    totalProductos: e.productos.length,
    enStockBajo: e.productos.filter((x) => x.stockActual <= x.stockMinimo).length,
    agotados: e.productos.filter((x) => x.stockActual === 0).length,
    pedidosPendientes: e.pedidos.filter((x) => x.estado === 'BORRADOR').length,
    pedidosEnCamino: e.pedidos.filter((x) => x.estado === 'APROBADO' || x.estado === 'CONFIRMADO' || x.estado === 'ENVIADO').length,
    sugerenciasTemporada: previsiones(e).filter(tieneSugerencia).length,
    avisos: avisos(e),
    ultimosMovimientos: [...e.movimientos].sort(recientesPrimero).slice(0, 8).map((m) => movimientoRespuesta(e, m)),
    actividad: actividad(e, 28),
  })],
  ['GET', /^\/api\/avisos$/, (e) => avisos(e)],

  // Productos
  ['GET', /^\/api\/productos$/, (e, p) => {
    const filtro = (p.params.get('q') ?? '').trim().toLowerCase()
    const estado = p.params.get('estado')
    return [...e.productos].sort(porCategoriaYNombre)
      .filter((x) => !estado || estadoStock(x) === estado)
      .filter((x) => !filtro || x.nombre.toLowerCase().includes(filtro) || x.sku.toLowerCase().includes(filtro)
        || (x.codigoBarras ?? '').toLowerCase().includes(filtro))
      .map(productoRespuesta)
  }],
  ['POST', /^\/api\/productos$/, (e, p) => productoRespuesta(crearProducto(e, objeto(p.cuerpo)))],
  ['GET', /^\/api\/productos\/codigo\/([^/]+)$/, (e, _p, m) => {
    const codigo = normalizarCodigo(decodeURIComponent(m[1]))
    const prod = e.productos.find((x) => x.codigoBarras === codigo)
    if (!prod) throw noExiste(`Ningún producto tiene el código ${codigo}`)
    return productoRespuesta(prod)
  }],
  ['GET', new RegExp(`^/api/productos/${ID}$`), (e, _p, m) => productoRespuesta(producto(e, Number(m[1])))],
  ['PUT', new RegExp(`^/api/productos/${ID}$`), (e, p, m) => productoRespuesta(editarProducto(e, Number(m[1]), objeto(p.cuerpo)))],
  ['PUT', new RegExp(`^/api/productos/${ID}/codigo-barras$`), (e, p, m) => {
    const prod = producto(e, Number(m[1]))
    const codigo = codigoOpcional(objeto(p.cuerpo).codigoBarras)
    comprobarCodigoLibre(e, codigo, prod.id)
    prod.codigoBarras = codigo
    return productoRespuesta(prod)
  }],

  // Movimientos
  ['GET', /^\/api\/movimientos$/, (e, p) => {
    const productoId = p.params.get('productoId')
    const limite = Math.min(Math.max(Number(p.params.get('limite')) || 100, 1), 500)
    return e.movimientos.filter((m) => !productoId || m.productoId === Number(productoId))
      .sort(recientesPrimero).slice(0, limite).map((m) => movimientoRespuesta(e, m))
  }],
  ['POST', /^\/api\/movimientos$/, (e, p) => {
    const c = objeto(p.cuerpo)
    const tipo = c.tipo
    if (tipo !== 'ENTRADA' && tipo !== 'SALIDA' && tipo !== 'AJUSTE') throw datoIncorrecto('tipo: no es válido')
    const m = registrar(e, entero(c.productoId, 'productoId', 1, Number.MAX_SAFE_INTEGER), tipo,
      entero(c.cantidad, 'cantidad', -MAX_STOCK, MAX_STOCK), texto(c.motivo, 'motivo', 160))
    return movimientoRespuesta(e, m)
  }],

  // Distribuidoras
  ['GET', /^\/api\/distribuidoras$/, (e) =>
    [...e.distribuidoras].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')).map((d) => distribuidoraRespuesta(e, d))],
  ['POST', /^\/api\/distribuidoras$/, (e, p) => ({ id: crearDistribuidora(e, objeto(p.cuerpo)) })],
  ['DELETE', new RegExp(`^/api/distribuidoras/${ID}/portal$`), (e, _p, m) => {
    const d = distribuidora(e, Number(m[1]))
    const pendientes = e.pedidos.filter((x) => x.distribuidoraId === d.id && x.viaPortal
      && (x.estado === 'APROBADO' || x.estado === 'CONFIRMADO')).length
    if (pendientes > 0) {
      throw reglaNegocio(`${d.nombre} tiene ${pendientes} ${pendientes === 1 ? 'pedido' : 'pedidos'} por confirmar o enviar en su portal. Espera a que los atienda antes de quitarle el acceso.`)
    }
    d.portalHash = null
    d.portalCreadoEn = null
    return undefined
  }],

  // Simulación
  ['POST', /^\/api\/simulacion\/dia-de-ventas$/, (e) => {
    const antes = new Set(avisos(e).map((a) => a.id))
    const conStock = e.productos.filter((x) => x.stockActual > 0)
    for (let i = conStock.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [conStock[i], conStock[j]] = [conStock[j], conStock[i]]
    }
    const n = Math.min(conStock.length, 6 + Math.floor(Math.random() * 5))
    const ventas = conStock.slice(0, n).map((x) => {
      const maximo = Math.max(1, Math.min(x.stockActual, Math.max(2, Math.floor(x.stockObjetivo / 3))))
      const cantidad = 1 + Math.floor(Math.random() * maximo)
      registrar(e, x.id, 'SALIDA', cantidad, 'Venta (simulada)')
      return { sku: x.sku, nombre: x.nombre, cantidad }
    })
    return { ventas, nuevosAvisos: avisos(e).filter((a) => !antes.has(a.id)) }
  }],

  // Pedidos
  ['GET', /^\/api\/pedidos$/, (e, p) => {
    const estado = p.params.get('estado') as EstadoPedido | null
    return e.pedidos.filter((x) => !estado || x.estado === estado).sort(recientesPrimero)
      .slice(0, MAX_PEDIDOS_LISTA).map((x) => pedidoRespuesta(e, x))
  }],
  ['GET', new RegExp(`^/api/pedidos/${ID}$`), (e, _p, m) => pedidoRespuesta(e, pedido(e, Number(m[1])))],
  ['PUT', new RegExp(`^/api/pedidos/${ID}/lineas$`), (e, p, m) => {
    const ped = pedido(e, Number(m[1]))
    const cambios = lista(objeto(p.cuerpo).cambios, 'cambios', 200).map(objeto)
    if (!cambios.length) throw datoIncorrecto('cambios: no puede estar vacío')
    const d = distribuidora(e, ped.distribuidoraId)
    const copia = ped.lineas.map((l) => ({ ...l }))
    for (const c of cambios) {
      const lineaId = entero(c.lineaId, 'lineaId', 1, Number.MAX_SAFE_INTEGER)
      const cantidad = entero(c.cantidad, 'cantidad', 0, MAX_STOCK)
      exigirBorrador(ped, 'editarlo')
      const l = buscarLinea(ped, lineaId)
      if (cantidad > 0) {
        const lote = oferta(e, d.id, l.productoId)?.lote ?? 1
        if (cantidad % lote !== 0) {
          ped.lineas = copia
          const nombre = producto(e, l.productoId).nombre
          throw reglaNegocio(`${d.nombre} vende ${nombre} en lotes de ${lote}: la cantidad debe ser ${lote}, ${2 * lote}, ${3 * lote}…`)
        }
        l.cantidad = cantidad
      } else ped.lineas = ped.lineas.filter((x) => x.id !== lineaId)
    }
    if (!ped.lineas.length) {
      ped.lineas = copia
      throw reglaNegocio('Un pedido no puede quedarse sin líneas: si no lo quieres, recházalo')
    }
    return pedidoRespuesta(e, ped)
  }],
  ['POST', new RegExp(`^/api/pedidos/${ID}/aprobar$`), (e, _p, m) => {
    const ped = pedido(e, Number(m[1]))
    exigirBorrador(ped, 'aprobarlo')
    if (!ped.lineas.length) throw reglaNegocio('No se puede aprobar un pedido sin líneas')
    ped.estado = 'APROBADO'
    ped.aprobadoEn = ahora()
    const d = distribuidora(e, ped.distribuidoraId)
    if (d.portalHash) ped.viaPortal = true
    else {
      ped.estado = 'ENVIADO'
      ped.referencia = `${iniciales(d.nombre)}-${10_000 + Math.floor(Math.random() * 90_000)}`
      ped.enviadoEn = ahora()
    }
    return pedidoRespuesta(e, ped)
  }],
  ['POST', new RegExp(`^/api/pedidos/${ID}/recibir$`), (e, _p, m) => {
    const ped = pedido(e, Number(m[1]))
    if (!ped.viaPortal) throw reglaNegocio('Este pedido es de la distribuidora simulada: llega solo')
    recibir(e, ped)
    return pedidoRespuesta(e, ped)
  }],
  ['POST', new RegExp(`^/api/pedidos/${ID}/rechazar$`), (e, _p, m) => {
    const ped = pedido(e, Number(m[1]))
    // Igual que el backend: también se cancela un pedido del portal que aún no se ha enviado
    const portalSinEnviar = ped.viaPortal && (ped.estado === 'APROBADO' || ped.estado === 'CONFIRMADO')
    if (!portalSinEnviar) exigirBorrador(ped, 'rechazarlo')
    ped.estado = 'RECHAZADO'
    ped.rechazadoPor = 'TIENDA'
    ped.rechazadoEn = ahora()
    return pedidoRespuesta(e, ped)
  }],

  // Previsión por temporada
  ['GET', /^\/api\/prevision$/, (e) => previsiones(e).map(previsionARespuesta)],
  ['POST', /^\/api\/prevision\/aplicar$/, (e, p) => {
    const ids = new Set(lista(objeto(p.cuerpo).productoIds, 'productoIds', 1000).map((v) => entero(v, 'productoIds', 1, Number.MAX_SAFE_INTEGER)))
    let aplicadas = 0
    for (const s of previsiones(e)) {
      if (ids.has(s.id) && tieneSugerencia(s)) {
        const prod = producto(e, s.id)
        prod.stockMinimo = s.minimoSugerido
        prod.stockObjetivo = s.objetivoSugerido
        aplicadas++
      }
    }
    return { aplicadas, previsiones: previsiones(e).map(previsionARespuesta) }
  }],

  // Agente
  ['GET', /^\/api\/agente\/estado$/, (e) => ({
    iaActivada: false,
    ollama: { url: '', modelo: '', responde: false, modeloDescargado: false },
    ultimaEjecucion: e.ultimaEjecucion,
  })],
  ['POST', /^\/api\/agente\/ejecutar$/, (e) => {
    const r = ejecutarAgente(e, 'Revisión manual')
    return { resumen: resumenAgente(r), resultado: r }
  }],

  // Portal de la distribuidora
  ['GET', /^\/api\/portal$/, (e, p): Portal => {
    const d = autenticar(e, p.hashPortal)
    return {
      distribuidora: d.nombre, tienda: e.tienda.nombre, diasEntrega: d.diasEntrega,
      pedidos: e.pedidos.filter((x) => x.distribuidoraId === d.id && x.viaPortal).sort(recientesPrimero)
        .slice(0, 100).map((x) => pedidoPortalRespuesta(e, x)),
    }
  }],
  ['POST', new RegExp(`^/api/portal/pedidos/${ID}/confirmar$`), (e, p, m) => {
    const d = autenticar(e, p.hashPortal)
    const ped = pedidoPortal(e, Number(m[1]), d)
    const c = objeto(p.cuerpo)
    const cambios = c.cambios === undefined || c.cambios === null ? [] : lista(c.cambios, 'cambios', 200).map(objeto)
    const referenciaEnviada = texto(c.referencia, 'referencia', 40)
    if (referenciaEnviada && !/^[\p{L}\p{N} ._/#-]*$/u.test(referenciaEnviada)) {
      throw datoIncorrecto('referencia: solo letras, números, espacios y . _ / # -')
    }
    texto(c.nota, 'nota', 500)
    exigirPendienteDeConfirmar(ped)
    const copia = ped.lineas.map((l) => ({ ...l }))
    for (const cambio of cambios) {
      const l = buscarLinea(ped, entero(cambio.lineaId, 'lineaId', 1, Number.MAX_SAFE_INTEGER))
      const servida = entero(cambio.cantidad, 'cantidad', 0, MAX_STOCK)
      const pedida = l.cantidadSolicitada ?? l.cantidad
      if (servida > pedida) {
        ped.lineas = copia
        throw datoIncorrecto(`De ${producto(e, l.productoId).nombre} se pidieron ${pedida}: puedes servir entre 0 y ${pedida}`)
      }
      l.cantidadSolicitada = servida === pedida ? null : pedida
      l.cantidad = servida
    }
    if (ped.lineas.every((l) => l.cantidad === 0)) {
      ped.lineas = copia
      throw reglaNegocio('Si no puedes servir ningún producto, pulsa «No puedo servirlo»')
    }
    ped.estado = 'CONFIRMADO'
    ped.referencia = limpiar(c.referencia) ?? `${iniciales(d.nombre)}-${ped.id}`
    ped.nota = limpiar(c.nota)
    ped.confirmadoEn = ahora()
    return pedidoPortalRespuesta(e, ped)
  }],
  ['POST', new RegExp(`^/api/portal/pedidos/${ID}/rechazar$`), (e, p, m) => {
    const d = autenticar(e, p.hashPortal)
    const ped = pedidoPortal(e, Number(m[1]), d)
    const motivo = limpiar(texto(objeto(p.cuerpo).motivo, 'motivo', 500))
    if (!motivo) throw datoIncorrecto('motivo: cuéntale a la tienda por qué')
    exigirPendienteDeConfirmar(ped)
    ped.estado = 'RECHAZADO'
    ped.rechazadoPor = 'DISTRIBUIDORA'
    ped.nota = motivo
    ped.rechazadoEn = ahora()
    return pedidoPortalRespuesta(e, ped)
  }],
  ['POST', new RegExp(`^/api/portal/pedidos/${ID}/enviado$`), (e, p, m) => {
    const d = autenticar(e, p.hashPortal)
    const ped = pedidoPortal(e, Number(m[1]), d)
    if (!ped.viaPortal || ped.estado !== 'CONFIRMADO') {
      throw reglaNegocio('Primero hay que confirmar el pedido; después se marca como enviado')
    }
    ped.estado = 'ENVIADO'
    ped.enviadoEn = ahora()
    return pedidoPortalRespuesta(e, ped)
  }],
]

/** Crear el enlace del portal necesita calcular la huella (asíncrono), así que va aparte. */
const RUTA_CREAR_ENLACE = new RegExp(`^/api/distribuidoras/${ID}/portal$`)

export interface Respuesta { estado: number; cuerpo: unknown }

/** Atiende una petición con el estado guardado y lo vuelve a guardar si todo ha ido bien. */
export async function atender(p: Peticion): Promise<Respuesta> {
  try {
    const e = cargar()
    hayTrabajoParaElAgente = null
    procesarEntregas(e)

    let cuerpo: unknown
    let estado = 200
    const enlace = p.metodo === 'POST' ? p.ruta.match(RUTA_CREAR_ENLACE) : null
    if (enlace) {
      const d = distribuidora(e, Number(enlace[1]))
      const secreto = nuevoSecreto()
      d.portalHash = await huella(secreto)
      d.portalCreadoEn = ahora()
      cuerpo = { secreto, creadoEn: d.portalCreadoEn }
    } else {
      const ruta = rutas.find(([metodo, patron]) => metodo === p.metodo && patron.test(p.ruta))
      if (!ruta) {
        const existe = rutas.some(([, patron]) => patron.test(p.ruta)) || RUTA_CREAR_ENLACE.test(p.ruta)
        return { estado: existe ? 405 : 404, cuerpo: { mensaje: existe ? 'Método no permitido' : 'No existe esa dirección' } }
      }
      cuerpo = ruta[2](e, p, p.ruta.match(ruta[1])!)
      if (p.metodo === 'POST' && /^\/api\/(productos|movimientos|distribuidoras)$/.test(p.ruta)) estado = 201
      if (cuerpo === undefined) estado = 204
    }
    // Igual que DisparadoresAgente: si algo ha bajado del mínimo, el agente prepara el borrador
    if (hayTrabajoParaElAgente) ejecutarAgente(e, hayTrabajoParaElAgente)
    guardar(e)
    return { estado, cuerpo }
  } catch (error) {
    if (error instanceof ErrorDemo) return { estado: error.estado, cuerpo: { mensaje: error.message } }
    console.error('[Vencejo demo]', error)
    return { estado: 500, cuerpo: { mensaje: 'Algo ha fallado. Inténtalo de nuevo en unos segundos.' } }
  }
}

export { huella }
export const formatoSecretoValido = (s: string | null) => !!s && /^[A-Za-z0-9_-]{43}$/.test(s)
