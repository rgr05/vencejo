import type { Movimiento } from '../api'

export default function CantidadMovimiento({ m }: { m: Movimiento }) {
  const signo = m.tipo === 'ENTRADA' ? '+' : m.tipo === 'SALIDA' ? '−' : m.cantidad > 0 ? '+' : '−'
  const clase = signo === '+' ? 'positivo' : 'negativo'
  return <span className={`cantidad ${clase}`}>{signo}{Math.abs(m.cantidad)}</span>
}
