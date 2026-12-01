import { useCallback, useEffect, useRef, useState } from 'react'
import { api, unidades, type Prevision } from '../api'

/**
 * Sugerencias de temporada: Vencejo mira lo que se vendió otros años y propone cuándo avisar (mínimo)
 * y hasta dónde reponer (objetivo). El tendero solo tiene que pulsar "Aceptar" (y puede deshacerlo).
 *
 * Accesibilidad: botones grandes, todo se maneja con teclado, los mensajes se anuncian a los lectores
 * de pantalla (aria-live) y cada gráfico tiene su descripción en texto.
 */

/** Lo que había antes de aceptar, para poder deshacerlo. */
type Anterior = Pick<Prevision, 'id' | 'nombre' | 'categoria' | 'unidad' | 'stockMinimo' | 'stockObjetivo' | 'distribuidoraPreferidaId'>

export default function TemporadaPage() {
  const [previsiones, setPrevisiones] = useState<Prevision[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [mensaje, setMensaje] = useState<string | null>(null)
  const [deshacer, setDeshacer] = useState<Anterior[]>([])
  const avisoRef = useRef<HTMLDivElement>(null)

  const cargar = useCallback(() => {
    api.prevision().then(setPrevisiones).catch((e: Error) => setError(e.message))
  }, [])

  useEffect(cargar, [cargar])

  async function aceptar(productos: Prevision[]) {
    if (productos.length === 0) return
    setOcupado(true)
    setError(null)
    try {
      const { aplicadas, previsiones: nuevas } = await api.aplicarPrevision(productos.map((p) => p.id))
      setPrevisiones(nuevas)
      setDeshacer(productos.map(({ id, nombre, categoria, unidad, stockMinimo, stockObjetivo, distribuidoraPreferidaId }) =>
        ({ id, nombre, categoria, unidad, stockMinimo, stockObjetivo, distribuidoraPreferidaId })))
      setMensaje(
        productos.length === 1
          ? `Hecho: ${productos[0].nombre} avisará al quedar ${productos[0].minimoSugerido} y se repondrá hasta ${productos[0].objetivoSugerido}.`
          : `Hecho: ${aplicadas} productos actualizados.`,
      )
      avisoRef.current?.focus()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setOcupado(false)
    }
  }

  async function deshacerCambios() {
    setOcupado(true)
    setError(null)
    try {
      for (const a of deshacer) {
        await api.editarProducto(a.id, {
          sku: '', stockInicial: 0, codigoBarras: '', // no se usan al editar (el código de barras no cambia)
          nombre: a.nombre, categoria: a.categoria as string, unidad: a.unidad,
          stockMinimo: a.stockMinimo, stockObjetivo: a.stockObjetivo, distribuidoraPreferidaId: a.distribuidoraPreferidaId,
        })
      }
      setMensaje('Deshecho: los productos vuelven a tener sus números de antes.')
      setDeshacer([])
      cargar()
      avisoRef.current?.focus()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setOcupado(false)
    }
  }

  if (error && !previsiones) return <p className="error" role="alert">No se pudo cargar la previsión: {error}</p>
  if (!previsiones) return <p className="cargando" role="status">Cargando previsión…</p>

  // Lo más urgente primero: los picos de temporada más fuertes arriba
  const subir = previsiones.filter((p) => p.cambio === 'SUBIR').sort((a, b) => b.indiceMesClave - a.indiceMesClave)
  const bajar = previsiones.filter((p) => p.cambio === 'BAJAR').sort((a, b) => a.indiceMesClave - b.indiceMesClave)
  const sugerencias = [...subir, ...bajar]
  const enOrden = previsiones.filter((p) => p.cambio === 'IGUAL')
  const sinDatos = previsiones.filter((p) => p.cambio === 'SIN_DATOS')

  return (
    <>
      <div className="titulo-pagina">
        <h1>Temporada</h1>
        {sugerencias.length > 1 && (
          <button className="boton-grande" onClick={() => aceptar(sugerencias)} disabled={ocupado}>
            {ocupado ? 'Guardando…' : `Aceptar las ${sugerencias.length} sugerencias`}
          </button>
        )}
      </div>

      <p className="intro">
        Vencejo mira lo que vendiste otros años en estas fechas y te dice <strong>cuándo avisarte</strong> y{' '}
        <strong>hasta dónde reponer</strong> cada producto. Si aceptas, el agente de pedidos lo usará.
      </p>

      <div ref={avisoRef} tabIndex={-1} aria-live="polite" className="zona-aviso">
        {mensaje && (
          <div className="aviso-simulacion" role="status">
            <span>{mensaje}</span>
            {deshacer.length > 0 && deshacer.length <= 30 && (
              <button className="boton-secundario" onClick={deshacerCambios} disabled={ocupado}>Deshacer</button>
            )}
            <button className="boton-icono" onClick={() => { setMensaje(null); setDeshacer([]) }} aria-label="Cerrar aviso">×</button>
          </div>
        )}
      </div>
      {error && <p className="error" role="alert">{error}</p>}

      {sugerencias.length === 0 && (
        <p className="tarjeta vacio">Todo en orden: tus avisos ya encajan con lo que se suele vender en estas fechas.</p>
      )}

      {subir.length > 0 && (
        <section aria-labelledby="titulo-subir">
          <h2 id="titulo-subir">Se va a vender más: conviene tener más</h2>
          <div className="rejilla">
            {subir.map((p) => <Sugerencia key={p.id} p={p} ocupado={ocupado} onAceptar={() => aceptar([p])} />)}
          </div>
        </section>
      )}

      {bajar.length > 0 && (
        <section aria-labelledby="titulo-bajar">
          <h2 id="titulo-bajar">Se va a vender menos: no inmovilices dinero</h2>
          <div className="rejilla">
            {bajar.map((p) => <Sugerencia key={p.id} p={p} ocupado={ocupado} onAceptar={() => aceptar([p])} />)}
          </div>
        </section>
      )}

      {(enOrden.length > 0 || sinDatos.length > 0) && (
        <details className="tarjeta plegable">
          <summary>Productos sin cambios ({enOrden.length + sinDatos.length})</summary>
          <ul className="lista-simple">
            {[...enOrden, ...sinDatos].map((p) => (
              <li key={p.id}>
                <strong>{p.nombre}</strong>
                <span className="secundario">{p.explicacion}</span>
              </li>
            ))}
          </ul>
        </details>
      )}

      <p className="nota">
        Cómo se calcula: ventas de los últimos 3 meses, corregidas por lo que suele pasar en cada mes del año
        (con 2 años de historial). Mínimo = lo que se vende mientras llega el pedido más una semana de margen.
        El agente solo se adelanta por su cuenta en los picos de temporada, y nunca pide menos de lo que tú configuras.
      </p>
    </>
  )
}

function Sugerencia({ p, ocupado, onAceptar }: { p: Prevision; ocupado: boolean; onAceptar: () => void }) {
  const sube = p.cambio === 'SUBIR'
  const idTitulo = `sugerencia-${p.id}`
  return (
    <article className={`tarjeta sugerencia ${sube ? 'sugerencia-sube' : 'sugerencia-baja'}`} aria-labelledby={idTitulo}>
      <div className="sugerencia-cabecera">
        <h3 id={idTitulo}>{p.nombre}</h3>
        <span className={`badge ${sube ? 'badge-sube' : 'badge-baja'}`}>
          {sube ? '▲ Más' : '▼ Menos'}
        </span>
      </div>
      <p className="secundario">Ahora tienes {unidades(p.stockActual, p.unidad)} · {p.categoria}</p>

      <dl className="cambios">
        <dt>Avisarme al quedar</dt>
        <dd><Cambio antes={p.stockMinimo} despues={p.minimoSugerido} /></dd>
        <dt>Reponer hasta</dt>
        <dd><Cambio antes={p.stockObjetivo} despues={p.objetivoSugerido} /></dd>
      </dl>

      <p className="sugerencia-texto">{p.explicacion}</p>

      <GraficoAnio p={p} />

      <button className="boton-grande boton-ancho" onClick={onAceptar} disabled={ocupado}
              aria-label={`Aceptar la sugerencia para ${p.nombre}`}>
        Aceptar
      </button>
    </article>
  )
}

function Cambio({ antes, despues }: { antes: number; despues: number }) {
  return (
    <>
      <span className="valor-antes"><span className="solo-lector">antes </span>{antes}</span>
      <span aria-hidden="true"> → </span>
      <strong className="valor-despues"><span className="solo-lector">, ahora </span>{despues}</strong>
    </>
  )
}

/**
 * Barras de ventas de los últimos 12 meses, con el mes que manda en la previsión resaltado en terracota
 * (el mismo mes del año pasado), para que se vea de un vistazo por qué se sugiere el cambio.
 * Para lectores de pantalla, la misma información en texto.
 */
function GraficoAnio({ p }: { p: Prevision }) {
  const max = Math.max(1, ...p.ultimoAnio.map((m) => m.unidades))
  const clave = p.mesClave?.slice(0, 3).toLowerCase() ?? null
  const esClave = (m: Prevision['ultimoAnio'][number]) => clave !== null && m.etiqueta.slice(0, 3).toLowerCase() === clave
  const hayClave = p.ultimoAnio.some(esClave)
  const descripcion = 'Ventas de los últimos 12 meses: ' +
    p.ultimoAnio.map((m) => `${m.etiqueta} ${m.unidades}`).join(', ') + '.'
  return (
    <figure className="grafico-anio">
      <figcaption className="secundario">
        Lo que vendiste el último año
        {hayClave && <> · <span className="leyenda-clave" aria-hidden="true" /> {p.mesClave}</>}
      </figcaption>
      <div className="barras" role="img" aria-label={descripcion}>
        {p.ultimoAnio.map((m) => (
          <div key={m.mes} className={`barra-mes${esClave(m) ? ' barra-mes-clave' : ''}`}
            title={`${m.etiqueta}: ${unidades(m.unidades, p.unidad)}`}>
            <div className="barra-mes-relleno" style={{ height: `${Math.max(2, (m.unidades / max) * 100)}%` }} />
            <span className="barra-mes-etiqueta" aria-hidden="true">{m.etiqueta.charAt(0).toUpperCase()}</span>
          </div>
        ))}
      </div>
    </figure>
  )
}
