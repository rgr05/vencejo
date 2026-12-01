// Meses como texto "2026-11" (igual que YearMonth en Java): se comparan, se suman y sirven de clave.

export function claveMes(fecha: Date): string {
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}`
}

function partes(clave: string): [number, number] {
  const [a, m] = clave.split('-').map(Number)
  return [a, m]
}

export function sumarMeses(clave: string, n: number): string {
  const [a, m] = partes(clave)
  const total = a * 12 + (m - 1) + n
  return `${Math.floor(total / 12)}-${String((total % 12) + 1).padStart(2, '0')}`
}

/** 1 = enero ... 12 = diciembre */
export function numeroMes(clave: string): number {
  return partes(clave)[1]
}

/** Meses desde "desde" hasta "hasta" (hasta - desde). */
export function mesesEntre(desde: string, hasta: string): number {
  const [a1, m1] = partes(desde)
  const [a2, m2] = partes(hasta)
  return (a2 * 12 + m2) - (a1 * 12 + m1)
}

export const NOMBRES_MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto',
  'septiembre', 'octubre', 'noviembre', 'diciembre']
