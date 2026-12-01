// Todas las llamadas al backend en un solo sitio.
// Los tipos reflejan los "records" de Java (ProductoResponse, MovimientoResponse...).

export type EstadoStock = 'OK' | 'BAJO' | 'AGOTADO'
export type TipoMovimiento = 'ENTRADA' | 'SALIDA' | 'AJUSTE'

export interface Producto {
  id: number
  sku: string
  nombre: string
  categoria: string | null
  unidad: string
  stockActual: number
  stockMinimo: number
  stockObjetivo: number
  distribuidoraPreferidaId: number | null
  estado: EstadoStock
}

export interface Movimiento {
  id: number
  productoId: number
  productoNombre: string
  sku: string
  tipo: TipoMovimiento
  cantidad: number
  motivo: string | null
  creadoEn: string
}

export interface Aviso {
  id: number
  sku: string
  nombre: string
  categoria: string | null
  unidad: string
  stockActual: number
  stockMinimo: number
  stockObjetivo: number
  cantidadSugerida: number
  distribuidoraPreferidaId: number | null
}

export interface Panel {
  totalProductos: number
  enStockBajo: number
  agotados: number
  pedidosPendientes: number
  avisos: Aviso[]
  ultimosMovimientos: Movimiento[]
}

export interface Distribuidora {
  id: number
  nombre: string
  email: string | null
  telefono: string | null
  pedidoMinimo: number
  diasEntrega: number
  productosEnCatalogo: number
}

export interface ResultadoSimulacion {
  ventas: { sku: string; nombre: string; cantidad: number }[]
  nuevosAvisos: Aviso[]
}

export interface ProductoForm {
  sku: string
  nombre: string
  categoria: string
  unidad: string
  stockInicial: number
  stockMinimo: number
  stockObjetivo: number
  distribuidoraPreferidaId: number | null
}

async function pedir<T>(url: string, opciones?: RequestInit): Promise<T> {
  const respuesta = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...opciones,
  })
  if (!respuesta.ok) {
    // El backend devuelve { mensaje: "..." } cuando algo va mal (ApiExceptionHandler)
    const cuerpo = await respuesta.json().catch(() => null)
    throw new Error(cuerpo?.mensaje ?? `Error ${respuesta.status}`)
  }
  return respuesta.json() as Promise<T>
}

export const api = {
  panel: () => pedir<Panel>('/api/panel'),

  productos: (filtros: { q?: string; estado?: EstadoStock | '' } = {}) => {
    const params = new URLSearchParams()
    if (filtros.q) params.set('q', filtros.q)
    if (filtros.estado) params.set('estado', filtros.estado)
    return pedir<Producto[]>(`/api/productos?${params}`)
  },

  crearProducto: (datos: ProductoForm) =>
    pedir<Producto>('/api/productos', { method: 'POST', body: JSON.stringify(datos) }),

  editarProducto: (id: number, datos: ProductoForm) =>
    pedir<Producto>(`/api/productos/${id}`, { method: 'PUT', body: JSON.stringify(datos) }),

  movimientos: (productoId?: number) =>
    pedir<Movimiento[]>(`/api/movimientos${productoId ? `?productoId=${productoId}` : ''}`),

  registrarMovimiento: (datos: { productoId: number; tipo: TipoMovimiento; cantidad: number; motivo: string }) =>
    pedir<Movimiento>('/api/movimientos', { method: 'POST', body: JSON.stringify(datos) }),

  distribuidoras: () => pedir<Distribuidora[]>('/api/distribuidoras'),

  simularDiaDeVentas: () =>
    pedir<ResultadoSimulacion>('/api/simulacion/dia-de-ventas', { method: 'POST' }),
}

export function formatearFecha(iso: string): string {
  return new Date(iso).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' })
}
