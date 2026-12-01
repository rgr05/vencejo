import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, ArrowRight, ClipboardCheck, ShoppingBag, Truck, type LucideIcon } from 'lucide-react'
import { api, formatearFecha, type ActividadDia, type Panel, type ResultadoSimulacion } from '../api'
import CantidadMovimiento from '../components/CantidadMovimiento'
import { useTienda } from '../tienda'
import './panel.css'

/**
 * Panel de inicio: de un vistazo, cómo va la tienda ahora mismo y qué hay que hacer.
 * Móvil primero: todo se apila en una columna; en el ordenador, rejilla de 3 columnas.
 * Cada gráfico lleva su versión en texto para lectores de pantalla y nunca depende solo del color.
 */
export default function PanelPage() {
  const { tienda } = useTienda()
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

  if (error) return <p className="error" role="alert">No se pudo cargar el panel: {error}</p>
  if (!panel) return <p className="cargando" role="status">Cargando…</p>

  const actividad = panel.actividad ?? []
  const hoy = actividad[actividad.length - 1]
  const semana = actividad.slice(-7)
  const mediaPrevia = media(actividad.slice(-7, -1).map((d) => d.salidas))

  return (
    <>
      <div className="panel-cabecera">
        <div>
          <Reloj />
          <h1>{saludo()}</h1>
          <p className="panel-subtitulo">Así va {tienda ? <strong>{tienda.datos.nombre}</strong> : 'tu tienda'} ahora mismo.</p>
        </div>
        <button className="boton-secundario" onClick={simular} disabled={simulando}>
          {simulando ? 'Simulando…' : 'Simular un día de ventas'}
        </button>
      </div>

      {resultado && (
        <div className="aviso-simulacion" role="status">
          <span>
            <strong>{resultado.ventas.length} ventas simuladas.</strong>{' '}
            {resultado.nuevosAvisos.length > 0
              ? `Nuevos avisos: ${resultado.nuevosAvisos.map((a) => a.nombre).join(', ')}.`
              : 'Ningún producto nuevo ha bajado del mínimo.'}
            {agente && <> {agente} {!agente.endsWith('…') && <Link to="/pedidos">Ver pedidos</Link>}</>}
          </span>
          <button className="boton-icono" onClick={() => { setResultado(null); setAgente(null) }} aria-label="Cerrar">×</button>
        </div>
      )}

      <section className="kpis kpis-panel" aria-label="Resumen">
        <Kpi Icono={ShoppingBag} texto="Vendido hoy" valor={hoy?.salidas ?? 0} detalle="unidades" enlace="/movimientos"
          chip={chipVariacion(hoy?.salidas ?? 0, mediaPrevia)}>
          <MiniBarras valores={semana.map((d) => d.salidas)} etiqueta="Ventas de los últimos 7 días" />
        </Kpi>
        <Kpi Icono={AlertTriangle} texto="En stock bajo" valor={panel.enStockBajo} detalle={`de ${panel.totalProductos}`}
          enlace="/inventario?estado=BAJO" alerta={panel.agotados > 0}
          chip={panel.agotados > 0 ? { texto: `${panel.agotados} ${panel.agotados === 1 ? 'agotado' : 'agotados'}`, tono: 'malo' } : undefined}>
          <MiniSalud total={panel.totalProductos} bajos={panel.enStockBajo} agotados={panel.agotados} />
        </Kpi>
        <Kpi Icono={ClipboardCheck} texto="Pedidos por aprobar" valor={panel.pedidosPendientes} detalle="borradores" enlace="/pedidos"
          chip={panel.pedidosPendientes > 0 ? { texto: 'Revisar', tono: 'aviso' } : undefined} />
        <Kpi Icono={Truck} texto="Pedidos en camino" valor={panel.pedidosEnCamino} detalle="aprobados" enlace="/pedidos" />
      </section>

      <div className="panel-rejilla">
        <GraficoActividad actividad={actividad} />
        <SaludStock total={panel.totalProductos} bajos={panel.enStockBajo} agotados={panel.agotados} />
        <LoUrgente panel={panel} />

        <section className="tarjeta panel-ancho-2" aria-labelledby="titulo-avisos">
          <h2 id="titulo-avisos">Avisos de stock bajo</h2>
          {panel.avisos.length === 0 ? (
            <p className="vacio">Todo el stock está por encima del mínimo.</p>
          ) : (
            <ul className="lista-avisos">
              {panel.avisos.map((a) => (
                <li key={a.id}>
                  <div className="aviso-producto">
                    <span className="aviso-nombre">{a.nombre}</span>
                    <span className="secundario">{a.categoria ?? a.sku}</span>
                  </div>
                  <div className="aviso-barra">
                    <BarraStock actual={a.stockActual} minimo={a.stockMinimo} objetivo={a.stockObjetivo} />
                    <span className="secundario">
                      Quedan <strong className={a.stockActual === 0 ? 'texto-agotado' : undefined}>{a.stockActual}</strong> de{' '}
                      {a.stockObjetivo} {a.unidad} · aviso al quedar {a.stockMinimo}
                    </span>
                  </div>
                  <span className="aviso-sugerido"><span className="solo-lectores">Pedir </span>+{a.cantidadSugerida}</span>
                </li>
              ))}
            </ul>
          )}
          <p className="nota">
            El agente convierte estos avisos en borradores de pedido.{' '}
            {panel.pedidosPendientes > 0
              ? <Link to="/pedidos">Tienes {panel.pedidosPendientes} por aprobar →</Link>
              : 'Los que ya están pedidos desaparecen cuando llega la mercancía.'}
          </p>
        </section>

        <section className="tarjeta" aria-labelledby="titulo-movimientos">
          <h2 id="titulo-movimientos">Últimos movimientos</h2>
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

// ---------- Cabecera ----------

function saludo(): string {
  const h = new Date().getHours()
  return h >= 6 && h < 14 ? 'Buenos días' : h >= 14 && h < 21 ? 'Buenas tardes' : 'Buenas noches'
}

/** Fecha y hora en directo; se actualiza cada minuto (no cada segundo: no hace falta gastar batería). */
function Reloj() {
  const [ahora, setAhora] = useState(() => new Date())
  useEffect(() => {
    const id = setInterval(() => setAhora(new Date()), 60_000)
    return () => clearInterval(id)
  }, [])
  const fecha = ahora.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })
  const hora = ahora.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })
  return (
    <p className="panel-fecha">
      <span className="punto-vivo" aria-hidden="true" />
      En directo · <time dateTime={ahora.toISOString()}>{fecha} · {hora}</time>
    </p>
  )
}

// ---------- Indicadores ----------

interface Chip { texto: string; tono: 'bueno' | 'malo' | 'aviso' | 'neutro' }

function Kpi({ Icono, texto, valor, detalle, enlace, alerta = false, chip, children }: {
  Icono: LucideIcon; texto: string; valor: number; detalle: string; enlace: string; alerta?: boolean; chip?: Chip; children?: ReactNode
}) {
  return (
    <Link to={enlace} className={`kpi${alerta ? ' kpi-alerta' : ''}`}>
      <span className="kpi-arriba">
        <span className="kpi-icono" aria-hidden="true"><Icono size={18} /></span>
        <span className="kpi-texto">{texto}</span>
        {chip && <span className={`chip chip-${chip.tono}`}>{chip.texto}</span>}
      </span>
      <span className="kpi-abajo">
        <span><span className="kpi-valor">{valor}</span> <span className="kpi-detalle">{detalle}</span></span>
        {children}
      </span>
    </Link>
  )
}

function media(valores: number[]): number {
  return valores.length ? valores.reduce((a, b) => a + b, 0) / valores.length : 0
}

/** «↑ 20 % más que tu media»: compara un valor con su referencia (la media de días anteriores, la semana pasada…). */
function chipVariacion(valor: number, referencia: number, frente = 'tu media'): Chip | undefined {
  if (referencia <= 0) return undefined
  const pct = Math.round(((valor - referencia) / referencia) * 100)
  if (Math.abs(pct) < 5) return { texto: 'Como siempre', tono: 'neutro' }
  return { texto: `${pct > 0 ? '↑' : '↓'} ${Math.abs(pct)} % ${pct > 0 ? 'más' : 'menos'} que ${frente}`, tono: pct > 0 ? 'bueno' : 'neutro' }
}

/** Mini gráfico de barras dentro de un indicador; el último valor (hoy) en terracota. */
function MiniBarras({ valores, etiqueta }: { valores: number[]; etiqueta: string }) {
  const max = Math.max(1, ...valores)
  return (
    <span className="mini-barras" role="img" aria-label={`${etiqueta}: ${valores.join(', ')}`}>
      {valores.map((v, i) => (
        <span key={i} className={i === valores.length - 1 ? 'actual' : undefined} style={{ height: `${Math.max(8, (v / max) * 100)}%` }} />
      ))}
    </span>
  )
}

/** Mini barra apilada: bien / bajo / agotado. */
function MiniSalud({ total, bajos, agotados }: { total: number; bajos: number; agotados: number }) {
  if (total === 0) return null
  const soloBajos = bajos - agotados
  return (
    <span className="mini-salud" aria-hidden="true">
      <span className="ok" style={{ flexGrow: total - bajos }} />
      <span className="bajo" style={{ flexGrow: soloBajos }} />
      <span className="agotado" style={{ flexGrow: agotados }} />
    </span>
  )
}

// ---------- Ventas y entradas ----------

const nombreDia = (iso: string, opciones: Intl.DateTimeFormatOptions) =>
  new Date(`${iso}T12:00:00`).toLocaleDateString('es-ES', opciones)

function GraficoActividad({ actividad }: { actividad: ActividadDia[] }) {
  const [periodo, setPeriodo] = useState<7 | 28>(7)
  const dias = actividad.slice(-periodo)
  const anterior = actividad.slice(-periodo * 2, -periodo)
  const vendido = dias.reduce((t, d) => t + d.salidas, 0)
  const recibido = dias.reduce((t, d) => t + d.entradas, 0)
  const max = Math.max(1, ...dias.flatMap((d) => [d.salidas, d.entradas]))
  const pico = dias.reduce<ActividadDia | null>((p, d) => (d.salidas > (p?.salidas ?? 0) ? d : p), null)
  const variacion = periodo === 7 && anterior.length === 7 ? chipVariacion(vendido, anterior.reduce((t, d) => t + d.salidas, 0), 'la semana pasada') : undefined

  return (
    <section className="tarjeta panel-ancho-2 grafico-actividad" aria-labelledby="titulo-actividad">
      <div className="tarjeta-cabecera">
        <div>
          <h2 id="titulo-actividad">Ventas y entradas</h2>
          <p className="secundario">Unidades que salen (ventas) y que llegan (pedidos recibidos)</p>
        </div>
        <div className="selector" role="group" aria-label="Periodo">
          <button type="button" aria-pressed={periodo === 7} onClick={() => setPeriodo(7)}>Semana</button>
          <button type="button" aria-pressed={periodo === 28} onClick={() => setPeriodo(28)}>4 semanas</button>
        </div>
      </div>

      <p className="actividad-total">
        <span className="kpi-valor">{vendido}</span> unidades vendidas
        {variacion && <span className={`chip chip-${variacion.tono}`}>{variacion.texto}</span>}
      </p>
      <ul className="leyenda" aria-hidden="true">
        <li><span className="muestra muestra-salidas" />Ventas</li>
        <li><span className="muestra muestra-entradas" />Entradas ({recibido} recibidas)</li>
      </ul>

      <div className={`actividad-barras dias-${periodo}`} aria-hidden="true">
        {dias.map((d, i) => {
          const esPico = pico?.dia === d.dia && d.salidas > 0
          const etiqueta = periodo === 7
            ? nombreDia(d.dia, { weekday: 'short' }).slice(0, 3)
            : (i % 7 === 6 || i === 0) ? nombreDia(d.dia, { day: 'numeric', month: 'short' }) : ''
          return (
            <div key={d.dia} className={`actividad-dia${esPico ? ' pico' : ''}`}>
              {esPico && <span className="pico-etiqueta">{d.salidas}</span>}
              <div className="actividad-par">
                <span className="barra-salidas" style={{ height: `${(d.salidas / max) * 100}%` }} />
                <span className="barra-entradas" style={{ height: `${(d.entradas / max) * 100}%` }} />
              </div>
              <span className="actividad-etiqueta">{etiqueta}</span>
            </div>
          )
        })}
      </div>

      <div className="solo-lectores"><table>
        <caption>Ventas y entradas por día</caption>
        <thead><tr><th>Día</th><th>Ventas</th><th>Entradas</th></tr></thead>
        <tbody>
          {dias.map((d) => (
            <tr key={d.dia}><td>{nombreDia(d.dia, { weekday: 'long', day: 'numeric', month: 'long' })}</td><td>{d.salidas}</td><td>{d.entradas}</td></tr>
          ))}
        </tbody>
      </table></div>
    </section>
  )
}

// ---------- Salud del stock ----------

function SaludStock({ total, bajos, agotados }: { total: number; bajos: number; agotados: number }) {
  const bien = total - bajos
  const soloBajos = bajos - agotados
  const pct = total ? Math.round((bien / total) * 100) : 0
  // Anillo hecho con trazos de un círculo: cada estado ocupa su parte de la circunferencia
  const r = 52
  const c = 2 * Math.PI * r
  const tramos = [
    { valor: bien, clase: 'ok' }, { valor: soloBajos, clase: 'bajo' }, { valor: agotados, clase: 'agotado' },
  ].filter((t) => t.valor > 0)
  let recorrido = 0
  return (
    <section className="tarjeta salud-stock" aria-labelledby="titulo-salud">
      <h2 id="titulo-salud">Salud del stock</h2>
      <p className="secundario">Productos por encima del mínimo</p>
      <div className="anillo">
        <svg viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="60" r={r} className="anillo-fondo" />
          {total > 0 && tramos.map((t) => {
            const largo = (t.valor / total) * c
            const el = <circle key={t.clase} cx="60" cy="60" r={r} className={`anillo-${t.clase}`}
              strokeDasharray={`${Math.max(0, largo - (tramos.length > 1 ? 2 : 0))} ${c}`} strokeDashoffset={-recorrido} />
            recorrido += largo
            return el
          })}
        </svg>
        <p className="anillo-centro"><span className="anillo-pct">{pct} %</span><span>bien de stock</span></p>
      </div>
      <dl className="salud-leyenda">
        <div><dt><span className="muestra ok" aria-hidden="true" />Bien</dt><dd>{bien}</dd></div>
        <div><dt><span className="muestra bajo" aria-hidden="true" />Bajo</dt><dd>{soloBajos}</dd></div>
        <div><dt><span className="muestra agotado" aria-hidden="true" />Agotado</dt><dd>{agotados}</dd></div>
      </dl>
    </section>
  )
}

// ---------- Lo urgente ----------

function LoUrgente({ panel }: { panel: Panel }) {
  const nada = panel.agotados === 0 && panel.pedidosPendientes === 0 && panel.sugerenciasTemporada === 0
  return (
    <section className="tarjeta lo-urgente" aria-labelledby="titulo-urgente">
      <h2 id="titulo-urgente">Lo urgente</h2>
      {nada ? (
        <p>Nada urgente. Tu stock está en orden y no hay pedidos esperando.</p>
      ) : (
        <>
          <div className="urgente-cifras">
            <Link to="/inventario?estado=AGOTADO" className="urgente-cifra">
              <span className="urgente-valor">{panel.agotados}</span>
              <span>{panel.agotados === 1 ? 'producto agotado' : 'productos agotados'}</span>
            </Link>
            <Link to="/temporada" className="urgente-cifra">
              <span className="urgente-valor">{panel.sugerenciasTemporada}</span>
              <span>{panel.sugerenciasTemporada === 1 ? 'ajuste de temporada' : 'ajustes de temporada'}</span>
            </Link>
          </div>
          {panel.pedidosPendientes > 0 && (
            <div className="urgente-accion">
              <span className="urgente-icono" aria-hidden="true"><ClipboardCheck size={20} /></span>
              <span className="urgente-texto">
                <strong>{panel.pedidosPendientes} {panel.pedidosPendientes === 1 ? 'pedido espera' : 'pedidos esperan'} tu visto bueno</strong>
                <span>El agente ya los ha preparado</span>
              </span>
              <Link to="/pedidos" className="boton-grande urgente-boton">Revisar <ArrowRight size={18} aria-hidden="true" /></Link>
            </div>
          )}
        </>
      )}
    </section>
  )
}

/** Barra hacia el objetivo («reponer hasta»), con una marca en el mínimo. */
function BarraStock({ actual, minimo, objetivo }: { actual: number; minimo: number; objetivo: number }) {
  const max = Math.max(objetivo, actual, 1)
  return (
    <div className="barra" aria-hidden="true">
      <div className={`barra-relleno ${actual === 0 ? 'agotado' : 'bajo'}`} style={{ width: `${(actual / max) * 100}%` }} />
      <div className="barra-minimo" style={{ left: `${(minimo / max) * 100}%` }} />
    </div>
  )
}
