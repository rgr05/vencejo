import { useId, useState, type FormEvent } from 'react'
import { api, type Producto, type TipoMovimiento } from '../api'
import EscanerModal from '../escaner/EscanerModal'
import { avisar } from './avisar'

interface Props {
  productos: Producto[]
  productoFijo?: Producto // si viene, no se muestra el selector de producto
  onRegistrado: () => void
}

const motivosPorTipo: Record<TipoMovimiento, string> = {
  SALIDA: 'Venta',
  ENTRADA: 'Recepción de mercancía',
  AJUSTE: 'Recuento',
}

export default function MovimientoForm({ productos, productoFijo, onRegistrado }: Props) {
  const [productoId, setProductoId] = useState<number | ''>(productoFijo?.id ?? '')
  const [tipo, setTipo] = useState<TipoMovimiento>('SALIDA')
  const [cantidad, setCantidad] = useState(1)
  const [motivo, setMotivo] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [escaneando, setEscaneando] = useState(false)
  const idProducto = useId()

  const seleccionado = productoFijo ?? productos.find((p) => p.id === productoId)

  async function alEscanear(codigo: string) {
    setError(null)
    try {
      const p = await api.productoPorCodigo(codigo)
      if (p) setProductoId(p.id)
      else setError(`Ningún producto tiene el código ${codigo}. Puedes asignárselo desde la pantalla Escanear o editando el producto.`)
    } catch (e) {
      setError((e as Error).message)
    }
  }

  async function registrar(e: FormEvent) {
    e.preventDefault()
    if (!productoId) return
    setError(null)
    setGuardando(true)
    try {
      await api.registrarMovimiento({ productoId, tipo, cantidad, motivo: motivo || motivosPorTipo[tipo] })
      const signo = tipo === 'SALIDA' ? '−' : tipo === 'ENTRADA' || cantidad > 0 ? '+' : '−'
      avisar(`Registrado: ${signo}${Math.abs(cantidad)} ${seleccionado?.nombre ?? ''}`.trim(), motivo || motivosPorTipo[tipo])
      setCantidad(1)
      setMotivo('')
      onRegistrado()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <form className="formulario" onSubmit={registrar}>
      {!productoFijo && (
        <div className="formulario-campo">
          <label htmlFor={idProducto}>Producto</label>
          <div className="campo-con-boton">
            <select id={idProducto} value={productoId} onChange={(e) => setProductoId(e.target.value ? Number(e.target.value) : '')} required>
              <option value="">Elige un producto…</option>
              {productos.map((p) => (
                <option key={p.id} value={p.id}>{p.nombre} ({p.stockActual} {p.unidad})</option>
              ))}
            </select>
            <button type="button" className="boton-secundario" onClick={() => setEscaneando(true)}>Escanear</button>
          </div>
        </div>
      )}
      <div className="fila-3">
        <label>
          Tipo
          <select value={tipo} onChange={(e) => setTipo(e.target.value as TipoMovimiento)}>
            <option value="SALIDA">Salida (venta)</option>
            <option value="ENTRADA">Entrada (llega mercancía)</option>
            <option value="AJUSTE">Ajuste (+/-)</option>
          </select>
        </label>
        <label>
          Cantidad
          <input type="number" value={cantidad} onChange={(e) => setCantidad(Number(e.target.value))}
            min={tipo === 'AJUSTE' ? undefined : 1} required />
        </label>
        <label>
          Motivo
          <input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder={motivosPorTipo[tipo]} />
        </label>
      </div>
      {seleccionado && (
        <p className="nota">
          Stock actual de {seleccionado.nombre}: <strong>{seleccionado.stockActual} {seleccionado.unidad}</strong> (mínimo {seleccionado.stockMinimo}).
        </p>
      )}
      {error && <p className="error">{error}</p>}
      <div className="acciones">
        <button type="submit" disabled={guardando || !productoId}>{guardando ? 'Registrando…' : 'Registrar movimiento'}</button>
      </div>
      {escaneando && (
        <EscanerModal titulo="Escanear el producto" onCerrar={() => setEscaneando(false)}
          onCodigo={(c) => void alEscanear(c)} />
      )}
    </form>
  )
}
