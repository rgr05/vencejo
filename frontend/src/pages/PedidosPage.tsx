import { useCallback, useEffect, useState } from 'react'
import { Check, X } from 'lucide-react'
import { avisar } from '../components/avisar'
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
  // Aprobar varios a la vez: los borradores elegidos y las cantidades que se han editado en cada uno
  const [elegidos, setElegidos] = useState<Set<number>>(new Set())
  const [ediciones, setEdiciones] = useState<Record<number, Record<number, number>>>({})
  const [aprobando, setAprobando] = useState(false)

  const cargar = useCallback(() => {
    api.pedidos().then(setPedidos).catch((e: Error) => setError(e.message))
    api.estadoAgente().then(setAgente).catch(() => setAgente(null))
  }, [])

  useEffect(cargar, [cargar])

  // Mientras haya pedidos en camino, refresca para ver cuándo avanzan:
  // cada 3 s si llega uno de la distribuidora simulada (tarda segundos), cada 10 s si esperamos al portal.
  const esperaSimulada = pedidos?.some((p) => p.estado === 'ENVIADO' && !p.viaPortal) ?? false
  const esperaPortal = pedidos?.some((p) => p.viaPortal && (p.estado === 'APROBADO' || p.estado === 'CONFIRMADO')) ?? false
  const cadaMs = esperaSimulada ? 3000 : esperaPortal ? 10_000 : 0
  useEffect(() => {
    if (!cadaMs) return
    const id = setInterval(() => { if (document.visibilityState === 'visible') cargar() }, cadaMs)
    return () => clearInterval(id)
  }, [cadaMs, cargar])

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
  // Solo cuentan los elegidos que siguen siendo borradores (otro pudo aprobarse o rechazarse)
  const elegidosVigentes = borradores.filter((p) => elegidos.has(p.id))
  const totalElegidos = elegidosVigentes.reduce((t, p) => t + p.lineas.reduce((s, l) => {
    const cantidad = ediciones[p.id]?.[l.id] ?? l.cantidad
    return s + cantidad * l.precioUnitario
  }, 0), 0)

  function elegir(id: number, si: boolean) {
    setElegidos((actual) => {
      const nuevo = new Set(actual)
      if (si) nuevo.add(id)
      else nuevo.delete(id)
      return nuevo
    })
  }

  async function aprobarElegidos() {
    setAprobando(true)
    setError(null)
    let hechos = 0
    try {
      // De uno en uno: si alguno falla, los anteriores quedan aprobados y se dice cuál ha fallado
      for (const p of elegidosVigentes) {
        const cambios = ediciones[p.id] ?? {}
        if (Object.keys(cambios).length > 0) {
          await api.editarLineas(p.id, Object.entries(cambios).map(([lineaId, cantidad]) => ({ lineaId: Number(lineaId), cantidad })))
        }
        await api.aprobarPedido(p.id)
        hechos++
      }
      avisar(hechos === 1 ? 'Pedido aprobado' : `${hechos} pedidos aprobados`, 'Puedes seguirlos en «En camino».')
      setElegidos(new Set())
    } catch (e) {
      setError(`${hechos > 0 ? `Se aprobaron ${hechos}, pero ` : ''}no se pudo aprobar el pedido #${elegidosVigentes[hechos]?.id}: ${(e as Error).message}`)
      setElegidos((actual) => new Set([...actual].filter((id) => !elegidosVigentes.slice(0, hechos).some((p) => p.id === id))))
    } finally {
      setAprobando(false)
      cargar()
    }
  }
  const enCamino = pedidos.filter((p) => p.estado === 'APROBADO' || p.estado === 'CONFIRMADO' || p.estado === 'ENVIADO')
  // Rechazos de las distribuidoras en las últimas 24 h: la tienda tiene que enterarse sin buscarlos
  const haceUnDia = Date.now() - 24 * 3600 * 1000
  const rechazosRecientes = pedidos.filter((p) => p.rechazadoPor === 'DISTRIBUIDORA' && p.rechazadoEn
                                              && new Date(p.rechazadoEn).getTime() > haceUnDia)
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
      {error && <p className="error error-pedidos" role="alert">{error}</p>}

      {rechazosRecientes.map((p) => (
        <div key={p.id} className="aviso-rechazo" role="status">
          <strong>{p.distribuidoraNombre} no puede servir el pedido #{p.id}.</strong>{' '}
          {p.notaDistribuidora && <>Motivo: «{p.notaDistribuidora}». </>}
          Pulsa «Revisar stock ahora» y el agente buscará otra forma de reponerlo.
        </div>
      ))}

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
          : <>
              {borradores.length > 1 && (
                <p className="elegir-todos">
                  <button type="button" className="boton-secundario"
                    onClick={() => setElegidos(elegidosVigentes.length === borradores.length ? new Set() : new Set(borradores.map((p) => p.id)))}>
                    {elegidosVigentes.length === borradores.length ? 'Quitar la selección' : `Elegir los ${borradores.length} para aprobarlos juntos`}
                  </button>
                </p>
              )}
              {borradores.map((p) => (
                <PedidoBorrador key={p.id} pedido={p} onCambio={cargar} onError={setError}
                  elegido={elegidos.has(p.id)} onElegir={borradores.length > 1 ? (si) => elegir(p.id, si) : undefined}
                  onEdicion={(cambios) => setEdiciones((e) => ({ ...e, [p.id]: cambios }))} />
              ))}
            </>
      )}

      {pestana === 'por-aprobar' && elegidosVigentes.length > 0 && (
        // Barra flotante: aparece al elegir pedidos y queda al alcance del pulgar (encima de la navegación del móvil)
        <div className="barra-acciones" role="region" aria-label="Pedidos elegidos">
          <p className="barra-acciones-texto" aria-live="polite">
            <strong>{elegidosVigentes.length} {elegidosVigentes.length === 1 ? 'pedido elegido' : 'pedidos elegidos'}</strong>
            <span>{euros.format(totalElegidos)}</span>
          </p>
          <button type="button" className="boton-icono-texto" onClick={() => setElegidos(new Set())} disabled={aprobando}>
            <X size={18} aria-hidden="true" /> Quitar
          </button>
          <button type="button" className="boton-aprobar" onClick={aprobarElegidos} disabled={aprobando}>
            <Check size={18} aria-hidden="true" />
            {aprobando ? 'Aprobando…' : `Aprobar ${elegidosVigentes.length === 1 ? 'el pedido' : `los ${elegidosVigentes.length}`}`}
          </button>
        </div>
      )}

      {pestana === 'en-camino' && (
        enCamino.length === 0
          ? <p className="vacio">No hay pedidos en camino.</p>
          : enCamino.map((p) => <PedidoEnCamino key={p.id} pedido={p} onCambio={cargar} onError={setError} />)
      )}

      {pestana === 'historial' && <Historial pedidos={historial} />}
    </>
  )
}

const PASOS = [
  { estado: 'APROBADO', texto: 'Aprobado' },
  { estado: 'CONFIRMADO', texto: 'Confirmado' },
  { estado: 'ENVIADO', texto: 'Enviado' },
  { estado: 'RECIBIDO', texto: 'Recibido' },
]

function textoEstado(p: Pedido): { texto: string; clase: string } {
  if (!p.viaPortal) return { texto: 'En camino', clase: 'badge-bajo' }
  if (p.estado === 'APROBADO') return { texto: 'Esperando confirmación', clase: 'badge-borrador' }
  if (p.estado === 'CONFIRMADO') return { texto: 'Confirmado', clase: 'badge-borrador' }
  return { texto: 'Enviado', clase: 'badge-bajo' }
}

function PedidoEnCamino({ pedido, onCambio, onError }: { pedido: Pedido; onCambio: () => void; onError: (m: string | null) => void }) {
  const [ocupado, setOcupado] = useState(false)
  const [confirmarCancelar, setConfirmarCancelar] = useState(false)
  const estado = textoEstado(pedido)
  // Del portal y aún sin enviar: si la distribuidora no responde, la tienda puede cancelarlo
  const cancelable = pedido.viaPortal && (pedido.estado === 'APROBADO' || pedido.estado === 'CONFIRMADO')

  async function cancelar() {
    setOcupado(true)
    onError(null)
    try {
      await api.rechazarPedido(pedido.id)
      onCambio()
    } catch (e) {
      onError((e as Error).message)
    } finally {
      setOcupado(false)
      setConfirmarCancelar(false)
    }
  }
  const pasoActual = PASOS.findIndex((p) => p.estado === pedido.estado)
  const cambiadas = pedido.lineas.filter((l) => l.cantidadSolicitada !== null)

  async function recibir() {
    setOcupado(true)
    onError(null)
    try {
      await api.recibirPedido(pedido.id)
      onCambio()
    } catch (e) {
      onError((e as Error).message)
    } finally {
      setOcupado(false)
    }
  }

  return (
    <section className="tarjeta" aria-labelledby={`camino-${pedido.id}`}>
      <div className="pedido-cabecera">
        <h2 id={`camino-${pedido.id}`}>Pedido #{pedido.id} · {pedido.distribuidoraNombre}</h2>
        <span className={`badge ${estado.clase}`}>{estado.texto}</span>
      </div>

      {pedido.viaPortal && (
        <ol className="pasos-pedido" aria-label="Situación del pedido">
          {PASOS.map((p, i) => (
            <li key={p.estado} className={i < pasoActual ? 'hecho' : i === pasoActual ? 'actual' : undefined}
                aria-current={i === pasoActual ? 'step' : undefined}>
              {p.texto}
            </li>
          ))}
        </ol>
      )}

      {pedido.viaPortal && pedido.estado === 'APROBADO' && (
        <p className="nota">{pedido.distribuidoraNombre} lo verá en su portal y lo confirmará. Esta página se actualiza sola.</p>
      )}

      {pedido.notaDistribuidora && (
        <blockquote className="explicacion">
          <p>{pedido.notaDistribuidora}</p>
          <footer>Mensaje de {pedido.distribuidoraNombre}</footer>
        </blockquote>
      )}

      {cambiadas.length > 0 && (
        <p className="aviso-cambios">
          <strong>Ha cambiado cantidades:</strong>{' '}
          {cambiadas.map((l) => (l.cantidad === 0
            ? `${l.nombre}: no le queda (pediste ${l.cantidadSolicitada})`
            : `${l.nombre}: envía ${l.cantidad} de ${l.cantidadSolicitada}`)).join(' · ')}
        </p>
      )}

      <dl>
        {pedido.referenciaDistribuidora && <><dt>Referencia de la distribuidora</dt><dd className="mono">{pedido.referenciaDistribuidora}</dd></>}
        <dt>Aprobado</dt><dd>{pedido.aprobadoEn && formatearFecha(pedido.aprobadoEn)}</dd>
        {pedido.entregaPrevista && (
          <>
            <dt>Llegada prevista</dt>
            <dd>
              {pedido.viaPortal
                ? formatearFecha(pedido.entregaPrevista)
                : <>
                    {new Date(pedido.entregaPrevista).toLocaleTimeString('es-ES')}
                    <span className="secundario"> · en la demo tarda segundos; en la realidad, {pedido.diasEntrega} {pedido.diasEntrega === 1 ? 'día' : 'días'}</span>
                  </>}
            </dd>
          </>
        )}
        <dt>Productos</dt>
        <dd>{pedido.lineas.filter((l) => l.cantidad > 0).map((l) => `${l.cantidad} × ${l.nombre}`).join(', ')}</dd>
        <dt>Total</dt><dd>{euros.format(pedido.total)}</dd>
      </dl>

      {cancelable && !confirmarCancelar && (
        <div className="acciones pedido-acciones">
          <button className="boton-secundario" onClick={() => setConfirmarCancelar(true)} disabled={ocupado}>
            Cancelar pedido
          </button>
        </div>
      )}

      {cancelable && confirmarCancelar && (
        <div className="acciones pedido-acciones" role="group" aria-label="Confirmar cancelación">
          <p className="nota">¿Cancelar el pedido #{pedido.id}? {pedido.distribuidoraNombre} ya no podrá confirmarlo ni enviarlo.</p>
          <button onClick={cancelar} disabled={ocupado}>{ocupado ? 'Cancelando…' : 'Sí, cancelar'}</button>
          <button className="boton-secundario" onClick={() => setConfirmarCancelar(false)} disabled={ocupado}>No, mantenerlo</button>
        </div>
      )}

      {pedido.viaPortal && pedido.estado === 'ENVIADO' && (
        <div className="acciones pedido-acciones">
          <button onClick={recibir} disabled={ocupado}>
            {ocupado ? 'Dando entrada…' : 'Ya ha llegado: sumar al stock'}
          </button>
        </div>
      )}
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
                  : <span className="badge badge-agotado">
                      {p.rechazadoPor === 'DISTRIBUIDORA' ? 'No servido' : 'Rechazado'}
                    </span>}
                {p.rechazadoPor === 'DISTRIBUIDORA' && p.notaDistribuidora &&
                  <div className="secundario">{p.notaDistribuidora}</div>}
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
