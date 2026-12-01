import { useCallback, useEffect, useState } from 'react'
import { api, formatearFecha, type Movimiento, type Producto } from '../api'
import CantidadMovimiento from '../components/CantidadMovimiento'
import MovimientoForm from '../components/MovimientoForm'

const nombresTipo = { ENTRADA: 'Entrada', SALIDA: 'Salida', AJUSTE: 'Ajuste' }

export default function MovimientosPage() {
  const [movimientos, setMovimientos] = useState<Movimiento[]>([])
  const [productos, setProductos] = useState<Producto[]>([])
  const [error, setError] = useState<string | null>(null)

  const cargar = useCallback(() => {
    Promise.all([api.movimientos(), api.productos()])
      .then(([m, p]) => { setMovimientos(m); setProductos(p) })
      .catch((e: Error) => setError(e.message))
  }, [])

  useEffect(cargar, [cargar])

  return (
    <>
      <div className="titulo-pagina"><h1>Movimientos</h1></div>

      <section className="tarjeta">
        <h2>Registrar un movimiento</h2>
        <MovimientoForm productos={productos} onRegistrado={cargar} />
      </section>

      {error && <p className="error">{error}</p>}

      <section className="tarjeta sin-relleno">
        <table>
          <thead>
            <tr><th>Fecha</th><th>Producto</th><th>Tipo</th><th className="num">Cantidad</th><th>Motivo</th></tr>
          </thead>
          <tbody>
            {movimientos.map((m) => (
              <tr key={m.id}>
                <td className="secundario">{formatearFecha(m.creadoEn)}</td>
                <td>{m.productoNombre} <span className="secundario mono">{m.sku}</span></td>
                <td>{nombresTipo[m.tipo]}</td>
                <td className="num"><CantidadMovimiento m={m} /></td>
                <td className="secundario">{m.motivo}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  )
}
