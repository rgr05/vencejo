import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { conUnidad, cuando, ErrorPortal, euros, portalApi, secretoDeLaDireccion, type PedidoPortal, type Portal } from './portalApi'
import './portal.css'

/**
 * Portal de distribuidoras: la página que abre la distribuidora con su enlace, normalmente desde el móvil.
 *
 * Pensada para gente con prisa y poco tiempo para aprender una herramienta:
 * - Un solo enlace, sin usuario ni contraseña.
 * - Lo normal (confirmar o marcar como enviado) es UN toque. Lo demás (cambiar cantidades, rechazar)
 *   está a mano, pero no estorba.
 * - Accesible (WCAG 2.1 AA): botones de 48 px, buen contraste, todo usable con teclado y con lector de
 *   pantalla, y los cambios se anuncian en voz alta (zona "aria-live").
 */
export default function PortalPage() {
  const [secreto] = useState(secretoDeLaDireccion)
  const [portal, setPortal] = useState<Portal | null>(null)
  const [error, setError] = useState<ErrorPortal | null>(null)
  const [aviso, setAviso] = useState('')
  const avisoRef = useRef<HTMLParagraphElement>(null)

  const cargar = useCallback(() => {
    if (!secreto) return
    portalApi.cargar(secreto)
      .then((p) => { setPortal(p); setError(null) })
      .catch((e: ErrorPortal) => setError(e))
  }, [secreto])

  useEffect(() => {
    document.title = 'Portal de pedidos · Vencejo'
    cargar()
    // Se actualiza solo cada 20 s, pero solo si la pestaña está a la vista (ahorra batería y datos)
    const id = setInterval(() => { if (document.visibilityState === 'visible') cargar() }, 20_000)
    const alVolver = () => { if (document.visibilityState === 'visible') cargar() }
    document.addEventListener('visibilitychange', alVolver)
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', alVolver) }
  }, [cargar])

  /** Tras una acción: actualiza el pedido, lo anuncia y lleva el foco al aviso para no perderse. */
  function hecho(actualizado: PedidoPortal, mensaje: string) {
    setPortal((p) => p && { ...p, pedidos: p.pedidos.map((x) => (x.id === actualizado.id ? actualizado : x)) })
    setAviso(mensaje)
    requestAnimationFrame(() => avisoRef.current?.focus())
  }

  if (!secreto || error?.estado === 401) {
    return (
      <Marco>
        <section className="p-tarjeta p-problema" role="alert">
          <h1>Este enlace no funciona</h1>
          <p>Puede que se haya copiado incompleto o que la tienda haya creado uno nuevo.</p>
          <p><strong>Qué hacer:</strong> pide a la tienda que te envíe el enlace del portal otra vez.</p>
        </section>
      </Marco>
    )
  }

  if (!portal) {
    return (
      <Marco>
        {error
          ? <ErrorConReintento mensaje={error.message} onReintentar={cargar} />
          : <p className="p-cargando" role="status">Cargando tus pedidos…</p>}
      </Marco>
    )
  }

  const porConfirmar = portal.pedidos.filter((p) => p.estado === 'APROBADO')
  const porEnviar = portal.pedidos.filter((p) => p.estado === 'CONFIRMADO')
  const anteriores = portal.pedidos.filter((p) => p.estado !== 'APROBADO' && p.estado !== 'CONFIRMADO')

  return (
    <Marco distribuidora={portal.distribuidora}>
      <h1 className="p-saludo">Pedidos de {portal.tienda}</h1>
      <p className="p-resumen">
        {porConfirmar.length === 0 && porEnviar.length === 0
          ? 'Lo tienes todo al día. Esta página se actualiza sola.'
          : [cuenta(porConfirmar.length, 'pedido por confirmar', 'pedidos por confirmar'),
             cuenta(porEnviar.length, 'pedido por enviar', 'pedidos por enviar')].filter(Boolean).join(' y ') + '.'}
      </p>

      <p ref={avisoRef} tabIndex={-1} className={aviso ? 'p-aviso' : 'solo-lectores'} role="status" aria-live="polite">
        {aviso}
      </p>
      {error && <ErrorConReintento mensaje={error.message} onReintentar={cargar} />}

      <section aria-labelledby="t-confirmar">
        <h2 id="t-confirmar">Por confirmar <span className="p-contador">{porConfirmar.length}</span></h2>
        {porConfirmar.length === 0
          ? <p className="p-vacio">No hay pedidos nuevos. Cuando {portal.tienda} apruebe uno, aparecerá aquí.</p>
          : porConfirmar.map((p) => (
              <PorConfirmar key={p.id} pedido={p} secreto={secreto} tienda={portal.tienda} onHecho={hecho} onError={setError} />
            ))}
      </section>

      <section aria-labelledby="t-enviar">
        <h2 id="t-enviar">Por enviar <span className="p-contador">{porEnviar.length}</span></h2>
        {porEnviar.length === 0
          ? <p className="p-vacio">Nada pendiente de enviar.</p>
          : porEnviar.map((p) => (
              <PorEnviar key={p.id} pedido={p} secreto={secreto} tienda={portal.tienda} onHecho={hecho} onError={setError} />
            ))}
      </section>

      {anteriores.length > 0 && (
        <section aria-labelledby="t-anteriores">
          <h2 id="t-anteriores">Anteriores</h2>
          <ul className="p-anteriores">
            {anteriores.map((p) => <Anterior key={p.id} pedido={p} />)}
          </ul>
        </section>
      )}
    </Marco>
  )
}

function cuenta(n: number, uno: string, varios: string): string {
  return n === 0 ? '' : `${n} ${n === 1 ? uno : varios}`
}

function Marco({ distribuidora, children }: { distribuidora?: string; children: React.ReactNode }) {
  return (
    <div className="portal">
      {/* El secreto del portal va en el # de la dirección: el enlace no puede cambiarlo, o al recargar
          la página dejaría de funcionar. Por eso mueve el foco en vez de navegar a #contenido. */}
      <a className="solo-lectores enfocable" href="#contenido" onClick={(e) => {
        e.preventDefault()
        document.getElementById('contenido')?.focus()
      }}>Saltar al contenido</a>
      <header className="p-cabecera">
        <span className="p-logo" aria-hidden="true">Vencejo</span>
        <span className="p-quien">{distribuidora ? `Portal de ${distribuidora}` : 'Portal de pedidos'}</span>
      </header>
      <main id="contenido" className="p-main" tabIndex={-1}>{children}</main>
      <footer className="p-pie">
        Este enlace es personal: no lo compartas fuera de tu empresa.
      </footer>
    </div>
  )
}

function ErrorConReintento({ mensaje, onReintentar }: { mensaje: string; onReintentar: () => void }) {
  return (
    <div className="p-error" role="alert">
      <p>{mensaje}</p>
      <button type="button" className="p-boton p-secundario" onClick={onReintentar}>Reintentar</button>
    </div>
  )
}

interface PropsAccion {
  pedido: PedidoPortal
  secreto: string
  tienda: string
  onHecho: (p: PedidoPortal, mensaje: string) => void
  onError: (e: ErrorPortal | null) => void
}

function useAccion(onError: (e: ErrorPortal | null) => void) {
  const [ocupado, setOcupado] = useState(false)
  async function ejecutar(accion: () => Promise<void>) {
    setOcupado(true)
    onError(null)
    try {
      await accion()
    } catch (e) {
      onError(e as ErrorPortal)
    } finally {
      setOcupado(false)
    }
  }
  return { ocupado, ejecutar }
}

type Modo = 'ver' | 'ajustar' | 'rechazar'

const MOTIVOS = ['No tenemos existencias', 'No podemos entregarlo a tiempo', 'Otro motivo']

function PorConfirmar({ pedido, secreto, tienda, onHecho, onError }: PropsAccion) {
  const [modo, setModo] = useState<Modo>('ver')
  const [cantidades, setCantidades] = useState<Record<number, number>>({})
  const [nota, setNota] = useState('')
  const [referencia, setReferencia] = useState('')
  const [motivo, setMotivo] = useState(MOTIVOS[0])
  const [detalle, setDetalle] = useState('')
  const { ocupado, ejecutar } = useAccion(onError)
  const ids = useId()

  const servida = (lineaId: number, pedida: number) => cantidades[lineaId] ?? pedida
  const total = pedido.lineas.reduce((s, l) => s + servida(l.id, l.cantidad) * l.precioUnitario, 0)
  const hayCambios = pedido.lineas.some((l) => servida(l.id, l.cantidad) !== l.cantidad)
  const nadaQueServir = pedido.lineas.every((l) => servida(l.id, l.cantidad) === 0)

  function poner(lineaId: number, pedida: number, valor: number) {
    const v = Math.max(0, Math.min(pedida, Number.isFinite(valor) ? Math.round(valor) : 0))
    setCantidades((c) => ({ ...c, [lineaId]: v }))
  }

  const confirmar = () => ejecutar(async () => {
    const cambios = modo === 'ajustar'
      ? pedido.lineas.filter((l) => servida(l.id, l.cantidad) !== l.cantidad)
          .map((l) => ({ lineaId: l.id, cantidad: servida(l.id, l.cantidad) }))
      : []
    const p = await portalApi.confirmar(secreto, pedido.id, {
      cambios, nota: nota.trim() || undefined, referencia: referencia.trim() || undefined,
    })
    onHecho(p, `Pedido nº ${p.id} confirmado. ${tienda} ya lo sabe. Cuando salga, pulsa «Ya lo he enviado».`)
  })

  const rechazar = () => ejecutar(async () => {
    const texto = motivo === 'Otro motivo' ? detalle.trim() : [motivo, detalle.trim()].filter(Boolean).join('. ')
    const p = await portalApi.rechazar(secreto, pedido.id, texto)
    onHecho(p, `Pedido nº ${p.id} rechazado. Le hemos dicho a ${tienda}: «${p.nota}».`)
  })

  const tituloId = `${ids}-titulo`
  return (
    <article className="p-tarjeta" aria-labelledby={tituloId}>
      <div className="p-tarjeta-cabecera">
        <h3 id={tituloId}>Pedido nº {pedido.id}</h3>
        <span className="p-cuando">Llegó {cuando(pedido.aprobadoEn)}</span>
      </div>

      <ul className="p-lineas">
        {pedido.lineas.map((l) => {
          const v = servida(l.id, l.cantidad)
          const campo = `${ids}-l${l.id}`
          return (
            <li key={l.id} className="p-linea">
              <div className="p-producto">
                <span className="p-nombre">{l.nombre}</span>
                <span className="p-sku">Ref. {l.sku} · {euros.format(l.precioUnitario)}/{l.unidad}</span>
              </div>
              {modo === 'ajustar' ? (
                <div className="p-ajuste">
                  <label htmlFor={campo} className="p-etiqueta">
                    Sirves <span className="solo-lectores">de {l.nombre}</span>
                  </label>
                  <div className="p-paso">
                    <button type="button" className="p-boton-paso" onClick={() => poner(l.id, l.cantidad, v - 1)}
                            disabled={v <= 0} aria-label={`Una menos de ${l.nombre}`}>−</button>
                    <input id={campo} type="number" inputMode="numeric" min={0} max={l.cantidad} value={v}
                           aria-describedby={`${campo}-pidieron`}
                           onChange={(e) => poner(l.id, l.cantidad, e.target.valueAsNumber)} />
                    <button type="button" className="p-boton-paso" onClick={() => poner(l.id, l.cantidad, v + 1)}
                            disabled={v >= l.cantidad} aria-label={`Una más de ${l.nombre}`}>+</button>
                  </div>
                  <span id={`${campo}-pidieron`} className="p-pidieron">
                    Pidieron {conUnidad(l.cantidad, l.unidad)}
                    {v !== 0 && <> · <button type="button" className="p-enlace" onClick={() => poner(l.id, l.cantidad, 0)}>No me queda</button></>}
                  </span>
                </div>
              ) : (
                <span className="p-cantidad">{conUnidad(l.cantidad, l.unidad)}</span>
              )}
            </li>
          )
        })}
      </ul>

      <p className="p-total">
        Total <strong>{euros.format(total)}</strong>
        {hayCambios && <span className="p-cambio"> (antes {euros.format(pedido.total)})</span>}
      </p>

      {modo === 'rechazar' ? (
        <fieldset className="p-rechazo">
          <legend>¿Por qué no puedes servirlo?</legend>
          {MOTIVOS.map((m) => (
            <label key={m} className="p-opcion">
              <input type="radio" name={`${ids}-motivo`} value={m} checked={motivo === m} onChange={() => setMotivo(m)} />
              {m}
            </label>
          ))}
          <label htmlFor={`${ids}-detalle`} className="p-etiqueta">
            {motivo === 'Otro motivo' ? 'Cuéntaselo a la tienda' : 'Algo más para la tienda (opcional)'}
          </label>
          <textarea id={`${ids}-detalle`} rows={2} maxLength={400} value={detalle} onChange={(e) => setDetalle(e.target.value)}
                    placeholder="Por ejemplo: vuelve a haber el lunes" required={motivo === 'Otro motivo'} />
          <div className="p-botones">
            <button type="button" className="p-boton p-peligro" onClick={rechazar}
                    disabled={ocupado || (motivo === 'Otro motivo' && !detalle.trim())}>
              {ocupado ? 'Enviando…' : 'Avisar a la tienda'}
            </button>
            <button type="button" className="p-boton p-secundario" onClick={() => setModo('ver')} disabled={ocupado}>
              Volver
            </button>
          </div>
        </fieldset>
      ) : (
        <>
          <details className="p-extra">
            <summary>Añadir un mensaje o tu nº de pedido (opcional)</summary>
            <label htmlFor={`${ids}-nota`} className="p-etiqueta">Mensaje para la tienda</label>
            <textarea id={`${ids}-nota`} rows={2} maxLength={500} value={nota} onChange={(e) => setNota(e.target.value)}
                      placeholder="Por ejemplo: sale mañana por la mañana" />
            <label htmlFor={`${ids}-ref`} className="p-etiqueta">Tu número de pedido o albarán</label>
            <input id={`${ids}-ref`} type="text" maxLength={40} value={referencia} autoComplete="off"
                   onChange={(e) => setReferencia(e.target.value)} placeholder="Si lo dejas vacío, lo ponemos nosotros" />
          </details>
          <div className="p-botones">
            <button type="button" className="p-boton p-principal" onClick={confirmar} disabled={ocupado || nadaQueServir}>
              {ocupado ? 'Confirmando…' : hayCambios ? 'Confirmar con estos cambios' : 'Confirmar pedido'}
            </button>
            {modo === 'ver' ? (
              <button type="button" className="p-boton p-secundario" onClick={() => setModo('ajustar')} disabled={ocupado}>
                Cambiar cantidades
              </button>
            ) : (
              <button type="button" className="p-boton p-secundario" disabled={ocupado}
                      onClick={() => { setCantidades({}); setModo('ver') }}>
                Deshacer cambios
              </button>
            )}
            <button type="button" className="p-boton p-terciario" onClick={() => setModo('rechazar')} disabled={ocupado}>
              No puedo servirlo
            </button>
          </div>
          {nadaQueServir && (
            <p className="p-ayuda">Si no puedes servir nada, pulsa «No puedo servirlo» y avisamos a la tienda.</p>
          )}
        </>
      )}
    </article>
  )
}

function PorEnviar({ pedido, secreto, tienda, onHecho, onError }: PropsAccion) {
  const { ocupado, ejecutar } = useAccion(onError)
  const tituloId = `envio-${pedido.id}`
  const servidas = pedido.lineas.filter((l) => l.cantidad > 0)

  const enviado = () => ejecutar(async () => {
    const p = await portalApi.enviado(secreto, pedido.id)
    onHecho(p, `Pedido nº ${p.id} marcado como enviado. ${tienda} lo está esperando.`)
  })

  return (
    <article className="p-tarjeta" aria-labelledby={tituloId}>
      <div className="p-tarjeta-cabecera">
        <h3 id={tituloId}>Pedido nº {pedido.id}</h3>
        <span className="p-cuando">Confirmado {cuando(pedido.confirmadoEn)}</span>
      </div>
      <p className="p-ref">Tu referencia: <strong>{pedido.referencia}</strong></p>
      <ul className="p-lineas p-lineas-compactas">
        {servidas.map((l) => (
          <li key={l.id} className="p-linea">
            <span className="p-nombre">{l.nombre}</span>
            <span className="p-cantidad">{conUnidad(l.cantidad, l.unidad)}</span>
          </li>
        ))}
      </ul>
      <p className="p-total">Total <strong>{euros.format(pedido.total)}</strong></p>
      <div className="p-botones">
        <button type="button" className="p-boton p-principal" onClick={enviado} disabled={ocupado}>
          {ocupado ? 'Guardando…' : 'Ya lo he enviado'}
        </button>
      </div>
    </article>
  )
}

const TEXTO_ESTADO: Record<string, { texto: string; clase: string }> = {
  ENVIADO: { texto: 'Enviado', clase: 'p-estado-camino' },
  RECIBIDO: { texto: 'Entregado', clase: 'p-estado-ok' },
  RECHAZADO: { texto: 'No servido', clase: 'p-estado-no' },
}

function Anterior({ pedido }: { pedido: PedidoPortal }) {
  const estado = TEXTO_ESTADO[pedido.estado] ?? { texto: pedido.estado, clase: '' }
  const fecha = pedido.recibidoEn ?? pedido.enviadoEn ?? pedido.rechazadoEn
  return (
    <li className="p-anterior">
      <div>
        <strong>Pedido nº {pedido.id}</strong>
        <span className="p-sku"> · {cuando(fecha)}{pedido.referencia ? ` · ${pedido.referencia}` : ''}</span>
      </div>
      <div className="p-anterior-derecha">
        <span className={`p-estado ${estado.clase}`}>{estado.texto}</span>
        {pedido.estado !== 'RECHAZADO' && <span>{euros.format(pedido.total)}</span>}
      </div>
    </li>
  )
}
