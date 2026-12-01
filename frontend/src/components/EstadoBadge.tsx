import type { EstadoStock } from '../api'

const textos: Record<EstadoStock, string> = { OK: 'OK', BAJO: 'Stock bajo', AGOTADO: 'Agotado' }

export default function EstadoBadge({ estado }: { estado: EstadoStock }) {
  return <span className={`badge badge-${estado.toLowerCase()}`}>{textos[estado]}</span>
}
