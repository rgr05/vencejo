import { useCallback, useEffect, useState } from 'react'
import { api, euros, formatearFecha, type EstadoAgente, type Pedido } from '../api'
import AgenteEstado from '../components/AgenteEstado'
import PedidoBorrador from '../components/PedidoBorrador'

type Pestana = 'por-aprobar' | 'en-camino' | 'historial'

const pestanas: { id: Pestana; nombre: string }[] = [
  { id: 'por-aprobar', nombre: 'Por aprobar' },
  { id: 'en-camino', nombre: 'En camino' },
  { id: 'historial', nombre: 'Historial' },
]

export default function PedidosPage() {
  const [pedidos, setPedidos] = useState<Pedido[] | null>(null)
  const [agente, setAgente] = useState<EstadoAgente | null>(null)
  const [pestana, setPestana] = useState<Pestana>('por-aprobar')
  const [revisando, setRevisando] = useState(false)
  const [mensaje, setMensaje] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const cargar = useCallback(() => {
    api.pedidos().then(setPedidos).catch((e: Error) => setError(e.message))
    api.estadoAgente().then(setAgente).catch(() => setAgente(null))
  }, [])

  useEffect(cargar, [cargar])

  // Mientras haya pedidos en camino, refresca cada 3 s para ver cuándo llegan.
  const hayEnCamino = pedidos?.some((p) => p.estado === 'ENVIADO') ?? false
  useEffect(() => {
    if (!hayEnCamino) return
    const id = setInterval(cargar, 3000)
    return () => clearInterval(id)
  }, [hayEnCamino, cargar])

  async function revisarAhora() {
    setRevisando(true)
    setMensaje(null)
    try {
      const { resumen, resultado } = await api.ejecutarAgente()
      setMensaje([resumen, resultado.avisoModo].filter(Boolean).join(' '))
      setPestana('por-aprobar')
      cargar()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setRevisando(false)
    }
  }

  if (error && !pedidos) return <p className="error">No se pudieron cargar los pedidos: {error}</p>
  if (!pedidos) return <p className="cargando">Cargando…</p>

  const borradores = pedidos.filter((p) => p.estado === 'BORRADOR')
  const enCamino = pedidos.filter((p) => p.estado === 'APROBADO' || p.estado === 'ENVIADO')
  const historial = pedidos.filter((p) => p.estado === 'RECIBIDO' || p.estado === 'RECHAZADO')
  const cuantos: Record<Pestana, number> = {
    'por-aprobar': borradores.length,
    'en-camino': enCamino.length,
    historial: historial.length,
  }

  return (
    <>
      <div className="titulo-pagina">
        <h1>Pedidos de reposición</h1>
        <button onClick={revisarAhora} disabled={revisando}>
          {revisando ? 'El agente está revisando…' : 'Revisar stock ahora'}
        </button>
      </div>

      <AgenteEstado estado={agente} />

      {mensaje && (
        <div className="aviso-simulacion">
          {mensaje}
          <button className="boton-icono" onClick={() => setMensaje(null)} aria-label="Cerrar">×</button>
        </div>
      )}
      {error && <p className="error error-pedidos">{error}</p>}

      <div className="pestanas" role="tablist">
        {pestanas.map((p) => (
          <button key={p.id} role="tab" aria-selected={pestana === p.id}
                  className={pestana === p.id ? 'pestana activa' : 'pestana'} onClick={() => setPestana(p.id)}>
            {p.nombre} <span className="contador">{cuantos[p.id]}</span>
          </button>
        ))}
      </div>

      {pestana === 'por-aprobar' && (
        borradores.length === 0
          ? <p className="vacio">No hay pedidos por aprobar. Cuando un producto baje del mínimo, el agente preparará uno aquí.</p>
          : borradores.map((p) => (
              <PedidoBorrador key={p.id} pedido={p} onCambio={cargar} onError={setError} />
            ))
      )}

      {pestana === 'en-camino' && (
        enCamino.length === 0
          ? <p className="vacio">No hay pedidos en camino.</p>
          : enCamino.map((p) => <PedidoEnCamino key={p.id} pedido={p} />)
      )}

      {pestana === 'historial' && <Historial pedidos={historial} />}
    </>
  )
}

function PedidoEnCamino({ pedido }: { pedido: Pedido }) {
  return (
    <section className="tarjeta">
      <div className="pedido-cabecera">
        <h2>Pedido #{pedido.id} · {pedido.distribuidoraNombre}</h2>
        <span className="badge badge-bajo">En camino</span>
      </div>
      <dl>
        <dt>Referencia de la distribuidora</dt><dd className="mono">{pedido.referenciaDistribuidora}</dd>
        <dt>Aprobado</dt><dd>{pedido.aprobadoEn && formatearFecha(pedido.aprobadoEn)}</dd>
        <dt>Llegada prevista</dt>
        <dd>
          {pedido.entregaPrevista && new Date(pedido.entregaPrevista).toLocaleTimeString('es-ES')}
          <span className="secundario"> · en la demo tarda segundos; en la realidad, {pedido.diasEntrega} {pedido.diasEntrega === 1 ? 'día' : 'días'}</span>
        </dd>
        <dt>Productos</dt>
        <dd>{pedido.lineas.map((l) => `${l.cantidad} × ${l.nombre}`).join(', ')}</dd>
        <dt>Total</dt><dd>{euros.format(pedido.total)}</dd>
      </dl>
    </section>
  )
}

function Historial({ pedidos }: { pedidos: Pedido[] }) {
  if (pedidos.length === 0) return <p className="vacio">Todavía no hay pedidos recibidos ni rechazados.</p>
  return (
    <section className="tarjeta sin-relleno">
      <table>
        <thead>
          <tr><th>Pedido</th><th>Distribuidora</th><th>Estado</th><th>Fecha</th><th className="num">Total</th></tr>
        </thead>
        <tbody>
          {pedidos.map((p) => (
            <tr key={p.id}>
              <td>
                <div>#{p.id}</div>
                <div className="secundario">{p.lineas.length} {p.lineas.length === 1 ? 'producto' : 'productos'}</div>
              </td>
              <td>{p.distribuidoraNombre}</td>
              <td>
                {p.estado === 'RECIBIDO'
                  ? <span className="badge badge-ok">Recibido</span>
                  : <span className="badge badge-agotado">Rechazado</span>}
              </td>
              <td>{formatearFecha((p.recibidoEn ?? p.rechazadoEn ?? p.creadoEn))}</td>
              <td className="num">{euros.format(p.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
