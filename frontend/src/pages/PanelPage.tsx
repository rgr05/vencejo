import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, formatearFecha, type Panel, type ResultadoSimulacion } from '../api'
import CantidadMovimiento from '../components/CantidadMovimiento'

export default function PanelPage() {
  const [panel, setPanel] = useState<Panel | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [simulando, setSimulando] = useState(false)
  const [resultado, setResultado] = useState<ResultadoSimulacion | null>(null)
  const [agente, setAgente] = useState<string | null>(null)

  const cargar = useCallback(() => {
    api.panel().then(setPanel).catch((e: Error) => setError(e.message))
  }, [])

  useEffect(cargar, [cargar])

  async function simular() {
    setSimulando(true)
    setAgente(null)
    try {
      const simulacion = await api.simularDiaDeVentas()
      setResultado(simulacion)
      cargar()
      if (simulacion.nuevosAvisos.length > 0) {
        // Hay productos nuevos en stock bajo: despertamos al agente para que prepare los pedidos.
        setAgente('El agente está preparando los pedidos…')
        const { resumen, resultado: r } = await api.ejecutarAgente()
        setAgente([resumen, r.avisoModo].filter(Boolean).join(' '))
        cargar()
      }
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setSimulando(false)
    }
  }

  if (error) return <p className="error">No se pudo cargar el panel: {error}</p>
  if (!panel) return <p className="cargando">Cargando…</p>

  return (
    <>
      <div className="titulo-pagina">
        <h1>Panel</h1>
        <button onClick={simular} disabled={simulando}>
          {simulando ? 'Simulando…' : 'Simular un día de ventas'}
        </button>
      </div>

      {resultado && (
        <div className="aviso-simulacion">
          <strong>{resultado.ventas.length} ventas simuladas.</strong>{' '}
          {resultado.nuevosAvisos.length > 0
            ? `Nuevos avisos: ${resultado.nuevosAvisos.map((a) => a.nombre).join(', ')}.`
            : 'Ningún producto nuevo ha bajado del mínimo.'}
          {agente && <> {agente} {!agente.endsWith('…') && <Link to="/pedidos">Ver pedidos</Link>}</>}
          <button className="boton-icono" onClick={() => { setResultado(null); setAgente(null) }} aria-label="Cerrar">×</button>
        </div>
      )}

      <section className="kpis">
        <Kpi valor={panel.totalProductos} texto="Productos" enlace="/inventario" />
        <Kpi valor={panel.enStockBajo} texto="En stock bajo" enlace="/inventario?estado=BAJO" alerta={panel.enStockBajo > 0} />
        <Kpi valor={panel.agotados} texto="Agotados" enlace="/inventario?estado=AGOTADO" alerta={panel.agotados > 0} />
        <Kpi valor={panel.pedidosPendientes} texto="Pedidos por aprobar" enlace="/pedidos" />
        <Kpi valor={panel.sugerenciasTemporada} texto="Sugerencias de temporada" enlace="/temporada" />
      </section>

      <div className="columnas">
        <section className="tarjeta">
          <h2>Avisos de stock bajo</h2>
          {panel.avisos.length === 0 ? (
            <p className="vacio">Todo el stock está por encima del mínimo.</p>
          ) : (
            <table>
              <thead>
                <tr><th>Producto</th><th>Stock</th><th className="num">Sugerido</th></tr>
              </thead>
              <tbody>
                {panel.avisos.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <div>{a.nombre}</div>
                      <div className="secundario">{a.sku} · {a.categoria}</div>
                    </td>
                    <td>
                      <BarraStock actual={a.stockActual} minimo={a.stockMinimo} objetivo={a.stockObjetivo} />
                      <div className="secundario">{a.stockActual} de mínimo {a.stockMinimo} {a.unidad}</div>
                    </td>
                    <td className="num">+{a.cantidadSugerida}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="nota">
            El agente convierte estos avisos en borradores de pedido.{' '}
            {panel.pedidosPendientes > 0
              ? <Link to="/pedidos">Tienes {panel.pedidosPendientes} por aprobar →</Link>
              : 'Los que ya están pedidos desaparecen cuando llega la mercancía.'}
          </p>
        </section>

        <section className="tarjeta">
          <h2>Últimos movimientos</h2>
          <ul className="lista-movimientos">
            {panel.ultimosMovimientos.map((m) => (
              <li key={m.id}>
                <CantidadMovimiento m={m} />
                <div>
                  <div>{m.productoNombre}</div>
                  <div className="secundario">{m.motivo ?? m.tipo} · {formatearFecha(m.creadoEn)}</div>
                </div>
              </li>
            ))}
          </ul>
          <Link to="/movimientos">Ver todo el historial →</Link>
        </section>
      </div>
    </>
  )
}

function Kpi({ valor, texto, enlace, alerta = false }: { valor: number; texto: string; enlace: string; alerta?: boolean }) {
  return (
    <Link to={enlace} className={`kpi ${alerta ? 'kpi-alerta' : ''}`}>
      <span className="kpi-valor">{valor}</span>
      <span className="kpi-texto">{texto}</span>
    </Link>
  )
}

function BarraStock({ actual, minimo, objetivo }: { actual: number; minimo: number; objetivo: number }) {
  const max = Math.max(objetivo, actual, 1)
  return (
    <div className="barra" title={`Mínimo ${minimo}, objetivo ${objetivo}`}>
      <div className={`barra-relleno ${actual === 0 ? 'agotado' : 'bajo'}`} style={{ width: `${(actual / max) * 100}%` }} />
      <div className="barra-minimo" style={{ left: `${(minimo / max) * 100}%` }} />
    </div>
  )
}
