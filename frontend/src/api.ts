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

export type EstadoPedido = 'BORRADOR' | 'APROBADO' | 'ENVIADO' | 'RECIBIDO' | 'RECHAZADO'

export interface LineaPedido {
  id: number
  productoId: number
  sku: string
  nombre: string
  unidad: string
  cantidad: number
  unidadesPorLote: number
  precioUnitario: number
  subtotal: number
  stockActual: number
  stockMinimo: number
  stockObjetivo: number
}

export interface Pedido {
  id: number
  distribuidoraId: number
  distribuidoraNombre: string
  diasEntrega: number
  pedidoMinimo: number
  llegaAlPedidoMinimo: boolean
  estado: EstadoPedido
  origen: 'AGENTE' | 'USUARIO'
  explicacionAgente: string | null
  redactadoPor: string | null
  referenciaDistribuidora: string | null
  total: number
  creadoEn: string
  aprobadoEn: string | null
  enviadoEn: string | null
  recibidoEn: string | null
  rechazadoEn: string | null
  entregaPrevista: string | null
  lineas: LineaPedido[]
}

export interface ResultadoAgente {
  disparador: string
  ejecutadoEn: string
  modo: string
  avisoModo: string | null
  productosEnStockBajo: number
  productosYaEnPedido: number
  pedidosNuevos: number[]
  pedidosAmpliados: number[]
  lineasPropuestas: number
  productosSinDistribuidora: string[]
}

export interface EstadoAgente {
  iaActivada: boolean
  ollama: { url: string; modelo: string; responde: boolean; modeloDescargado: boolean }
  ultimaEjecucion: ResultadoAgente | null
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

// --- Onboarding (asistente de bienvenida) ---

export interface Tienda {
  datos: DatosTienda & { esDemo: boolean; onboardingCompletado: boolean }
  progreso: {
    productos: number
    conMinimo: number
    distribuidoras: number
    conDistribuidora: number
    enStockBajo: number
    pedidos: number
  }
  permitirReinicio: boolean
}

export interface DatosTienda {
  nombre: string
  tipoNegocio: string | null
  ciudad: string | null
  responsable: string | null
  email: string | null
}

export interface FilaImportada {
  linea: number
  sku: string
  nombre: string | null
  categoria: string | null
  unidad: string
  stock: number
  minimo: number | null
  objetivo: number | null
  distribuidora: string | null
  precio: number | null
  lote: number
  errores: string[]
}

export interface ResultadoImportacion {
  filas: FilaImportada[]
  columnasReconocidas: string[]
  columnasIgnoradas: string[]
  validas: number
  conErrores: number
  creados: number
  distribuidorasNuevas: string[]
}

export interface NuevaDistribuidora {
  nombre: string
  email: string
  telefono: string
  pedidoMinimo: number
  diasEntrega: number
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

  pedidos: (estado?: EstadoPedido) => pedir<Pedido[]>(`/api/pedidos${estado ? `?estado=${estado}` : ''}`),

  editarLineas: (id: number, cambios: { lineaId: number; cantidad: number }[]) =>
    pedir<Pedido>(`/api/pedidos/${id}/lineas`, { method: 'PUT', body: JSON.stringify({ cambios }) }),

  aprobarPedido: (id: number) => pedir<Pedido>(`/api/pedidos/${id}/aprobar`, { method: 'POST' }),

  rechazarPedido: (id: number) => pedir<Pedido>(`/api/pedidos/${id}/rechazar`, { method: 'POST' }),

  estadoAgente: () => pedir<EstadoAgente>('/api/agente/estado'),

  ejecutarAgente: () =>
    pedir<{ resumen: string; resultado: ResultadoAgente }>('/api/agente/ejecutar', { method: 'POST' }),

  avisos: () => pedir<Aviso[]>('/api/avisos'),

  // --- Onboarding ---
  tienda: () => pedir<Tienda>('/api/tienda'),

  guardarTienda: (datos: DatosTienda) =>
    pedir<Tienda>('/api/tienda', { method: 'PUT', body: JSON.stringify(datos) }),

  empezar: (ejemplo: boolean, datos?: DatosTienda) =>
    pedir<Tienda>('/api/onboarding/empezar', { method: 'POST', body: JSON.stringify({ ejemplo, datos }) }),

  /** El CSV va tal cual, como texto. Sin confirmar solo devuelve la vista previa. */
  importarProductos: (csv: string, confirmar: boolean) =>
    pedir<ResultadoImportacion>(`/api/onboarding/importar?confirmar=${confirmar}`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
      body: csv,
    }),

  guardarUmbrales: (umbrales: { productoId: number; stockMinimo: number; stockObjetivo: number }[]) =>
    pedir<{ actualizados: number }>('/api/onboarding/umbrales', { method: 'PUT', body: JSON.stringify({ umbrales }) }),

  crearDistribuidora: (datos: NuevaDistribuidora) =>
    pedir<{ id: number }>('/api/distribuidoras', { method: 'POST', body: JSON.stringify(datos) }),

  asignarCatalogo: (
    asignaciones: { productoId: number; distribuidoraId: number; precioUnitario: number; unidadesPorLote: number }[],
  ) => pedir<{ guardados: number }>('/api/onboarding/catalogo', { method: 'PUT', body: JSON.stringify({ asignaciones }) }),

  completarOnboarding: () => pedir<Tienda>('/api/onboarding/completar', { method: 'POST' }),
}

export const euros = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' })

export function formatearFecha(iso: string): string {
  return new Date(iso).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' })
}
