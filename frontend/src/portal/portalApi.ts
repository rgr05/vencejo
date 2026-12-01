// Llamadas del portal de distribuidoras. Va aparte de api.ts porque la distribuidora no usa
// la API de la tienda: se identifica con su enlace secreto (cabecera X-Portal-Token).

export type EstadoPortal = 'APROBADO' | 'CONFIRMADO' | 'ENVIADO' | 'RECIBIDO' | 'RECHAZADO'

export interface LineaPortal {
  id: number
  sku: string
  nombre: string
  unidad: string
  cantidad: number
  cantidadSolicitada: number | null
  unidadesPorLote: number
  precioUnitario: number
  subtotal: number
}

export interface PedidoPortal {
  id: number
  estado: EstadoPortal
  referencia: string | null
  nota: string | null
  total: number
  aprobadoEn: string | null
  confirmadoEn: string | null
  enviadoEn: string | null
  recibidoEn: string | null
  rechazadoEn: string | null
  lineas: LineaPortal[]
}

export interface Portal {
  distribuidora: string
  tienda: string
  diasEntrega: number
  pedidos: PedidoPortal[]
}

/** Error con el código HTTP, para distinguir "enlace no válido" (401) de otros fallos. */
export class ErrorPortal extends Error {
  readonly estado: number
  constructor(mensaje: string, estado: number) {
    super(mensaje)
    this.estado = estado
  }
}

/** El secreto va tras "#" en la dirección: /portal#XXXX. El navegador no lo envía nunca al servidor. */
export function secretoDeLaDireccion(): string {
  return decodeURIComponent(window.location.hash.replace(/^#/, '')).trim()
}

async function pedir<T>(secreto: string, url: string, opciones?: RequestInit): Promise<T> {
  let respuesta: Response
  try {
    respuesta = await fetch(url, {
      ...opciones,
      headers: { 'Content-Type': 'application/json', 'X-Portal-Token': secreto },
      cache: 'no-store',
      credentials: 'omit', // la distribuidora no usa la contraseña de la tienda
    })
  } catch {
    throw new ErrorPortal('No hay conexión. Comprueba tu internet y vuelve a intentarlo.', 0)
  }
  if (!respuesta.ok) {
    const cuerpo = await respuesta.json().catch(() => null)
    throw new ErrorPortal(cuerpo?.mensaje ?? `Algo ha fallado (error ${respuesta.status})`, respuesta.status)
  }
  return respuesta.json() as Promise<T>
}

export const portalApi = {
  cargar: (s: string) => pedir<Portal>(s, '/api/portal'),

  confirmar: (s: string, id: number, datos: { cambios: { lineaId: number; cantidad: number }[]; referencia?: string; nota?: string }) =>
    pedir<PedidoPortal>(s, `/api/portal/pedidos/${id}/confirmar`, { method: 'POST', body: JSON.stringify(datos) }),

  rechazar: (s: string, id: number, motivo: string) =>
    pedir<PedidoPortal>(s, `/api/portal/pedidos/${id}/rechazar`, { method: 'POST', body: JSON.stringify({ motivo }) }),

  enviado: (s: string, id: number) =>
    pedir<PedidoPortal>(s, `/api/portal/pedidos/${id}/enviado`, { method: 'POST' }),
}

// ---- Formato ------------------------------------------------------------------------------------

export const euros = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' })

const plurales: Record<string, string> = { caja: 'cajas', ud: 'uds.', pack: 'packs', rollo: 'rollos', bote: 'botes', bolsa: 'bolsas', saco: 'sacos' }

/** "1 caja", "12 cajas", "3 uds." */
export function conUnidad(n: number, unidad: string): string {
  if (n === 1) return `1 ${unidad === 'ud' ? 'ud.' : unidad}`
  return `${n} ${plurales[unidad] ?? unidad}`
}

/** "hoy a las 11:29", "ayer a las 9:05" o "28/11 a las 17:40" */
export function cuando(iso: string | null): string {
  if (!iso) return ''
  const fecha = new Date(iso)
  const hora = fecha.toLocaleTimeString('es-ES', { hour: 'numeric', minute: '2-digit' })
  const hoy = new Date()
  const ayer = new Date(hoy)
  ayer.setDate(hoy.getDate() - 1)
  if (fecha.toDateString() === hoy.toDateString()) return `hoy a las ${hora}`
  if (fecha.toDateString() === ayer.toDateString()) return `ayer a las ${hora}`
  return `${fecha.toLocaleDateString('es-ES', { day: 'numeric', month: 'numeric' })} a las ${hora}`
}
