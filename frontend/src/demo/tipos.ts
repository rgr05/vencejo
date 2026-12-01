// Los "datos de la base de datos" de la versión de prueba. Viven en el navegador (memoria + localStorage).
// Copian las tablas del backend (producto, distribuidora, catalogo_distribuidora, movimiento, pedido...).

import type { DatosTienda, EstadoPedido, ResultadoAgente, TipoMovimiento } from '../api'

export interface ProductoDb {
  id: number
  sku: string
  codigoBarras: string | null
  nombre: string
  categoria: string | null
  unidad: string
  stockActual: number
  stockMinimo: number
  stockObjetivo: number
  distribuidoraPreferidaId: number | null
}

export interface DistribuidoraDb {
  id: number
  nombre: string
  email: string | null
  telefono: string | null
  pedidoMinimo: number
  diasEntrega: number
  /** Huella SHA-256 del enlace secreto del portal (el secreto no se guarda nunca). */
  portalHash: string | null
  portalCreadoEn: string | null
}

export interface OfertaDb {
  distribuidoraId: number
  productoId: number
  precio: number
  lote: number
}

export interface MovimientoDb {
  id: number
  productoId: number
  tipo: TipoMovimiento
  cantidad: number
  motivo: string | null
  creadoEn: string
}

export interface LineaDb {
  id: number
  productoId: number
  cantidad: number
  cantidadSolicitada: number | null
  precio: number
}

export interface PedidoDb {
  id: number
  distribuidoraId: number
  estado: EstadoPedido
  origen: 'AGENTE' | 'USUARIO'
  explicacion: string | null
  redactadoPor: string | null
  referencia: string | null
  creadoEn: string
  aprobadoEn: string | null
  enviadoEn: string | null
  recibidoEn: string | null
  rechazadoEn: string | null
  confirmadoEn: string | null
  viaPortal: boolean
  rechazadoPor: 'TIENDA' | 'DISTRIBUIDORA' | null
  nota: string | null
  lineas: LineaDb[]
}

export interface EstadoDemo {
  version: number
  tienda: DatosTienda & { esDemo: boolean; onboardingCompletado: boolean }
  productos: ProductoDb[]
  distribuidoras: DistribuidoraDb[]
  catalogo: OfertaDb[]
  movimientos: MovimientoDb[]
  pedidos: PedidoDb[]
  /** Unidades vendidas por producto y mes ("2026-11"): lo que el backend agrupa con SQL para la previsión. */
  ventasMes: Record<string, Record<string, number>>
  /** Mes del primer movimiento de cada producto. */
  primerMes: Record<string, string>
  siguienteId: { producto: number; distribuidora: number; movimiento: number; pedido: number; linea: number }
  ultimaEjecucion: ResultadoAgente | null
}
