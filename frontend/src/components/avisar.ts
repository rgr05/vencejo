/**
 * Avisos breves de confirmación («Guardado», «Pedido aprobado»), con las ideas de Sonner pero en
 * ~1 kB en vez de ~10 kB: aparecen abajo, se apilan, se cierran solos a los 4 s (se pausan si pasas el
 * ratón o el foco por encima) y se anuncian a los lectores de pantalla.
 * Solo para confirmaciones que también se ven en la pantalla: los errores NUNCA van aquí.
 */

export interface Aviso { id: number; titulo: string; detalle?: string }

let siguienteId = 1
let avisos: Aviso[] = []
export const avisosActuales = () => avisos
export const oyentes = new Set<(a: Aviso[]) => void>()
const emitir = () => oyentes.forEach((o) => o(avisos))

export function quitar(id: number) {
  avisos = avisos.filter((a) => a.id !== id)
  emitir()
}

/** Muestra un aviso de confirmación. */
export function avisar(titulo: string, detalle?: string) {
  avisos = [...avisos.slice(-2), { id: siguienteId++, titulo, detalle }] // como mucho 3 a la vez
  emitir()
}

