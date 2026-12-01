import { useCallback, useEffect, useRef, useState } from 'react'
import { api, formatearFecha, urlDelPortal, type Distribuidora } from '../api'

const euros = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' })

export default function DistribuidorasPage() {
  const [distribuidoras, setDistribuidoras] = useState<Distribuidora[]>([])
  const [error, setError] = useState<string | null>(null)

  const cargar = useCallback(() => {
    api.distribuidoras().then(setDistribuidoras).catch((e: Error) => setError(e.message))
  }, [])

  useEffect(cargar, [cargar])

  return (
    <>
      <div className="titulo-pagina"><h1>Distribuidoras</h1></div>
      <p className="nota nota-portal">
        Dale a cada distribuidora su <strong>portal de pedidos</strong>: un enlace donde ve los pedidos que apruebas,
        los confirma y te avisa cuando los envía. Sin usuario ni contraseña, desde el móvil.
        Las que no tienen portal responden solas (son simuladas en esta demo).
      </p>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="rejilla">
        {distribuidoras.map((d) => (
          <section key={d.id} className="tarjeta" aria-labelledby={`dist-${d.id}`}>
            <h2 id={`dist-${d.id}`}>{d.nombre}</h2>
            <dl>
              <dt>Pedido mínimo</dt><dd>{euros.format(d.pedidoMinimo)}</dd>
              <dt>Entrega</dt><dd>{d.diasEntrega} {d.diasEntrega === 1 ? 'día' : 'días'}</dd>
              <dt>Productos en catálogo</dt><dd>{d.productosEnCatalogo}</dd>
              <dt>Contacto</dt><dd>{d.email}<br />{d.telefono}</dd>
            </dl>
            <PortalDistribuidora distribuidora={d} onCambio={cargar} />
          </section>
        ))}
      </div>
    </>
  )
}

type Paso = 'normal' | 'confirmar-nuevo' | 'confirmar-quitar'

/**
 * Dar o quitar acceso al portal. El enlace solo se puede ver justo al crearlo (por seguridad
 * no se guarda): por eso aquí mismo se ofrece copiarlo o mandarlo por WhatsApp o correo.
 */
function PortalDistribuidora({ distribuidora: d, onCambio }: { distribuidora: Distribuidora; onCambio: () => void }) {
  const [enlace, setEnlace] = useState<string | null>(null)
  const [paso, setPaso] = useState<Paso>('normal')
  const [ocupado, setOcupado] = useState(false)
  const [mensaje, setMensaje] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const campoRef = useRef<HTMLInputElement>(null)

  async function crear() {
    setOcupado(true)
    setError(null)
    setMensaje(null)
    try {
      const nuevo = await api.crearEnlacePortal(d.id)
      setEnlace(urlDelPortal(nuevo.secreto))
      setPaso('normal')
      onCambio()
      requestAnimationFrame(() => campoRef.current?.focus())
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setOcupado(false)
    }
  }

  async function quitar() {
    setOcupado(true)
    setError(null)
    try {
      await api.quitarPortal(d.id)
      setEnlace(null)
      setPaso('normal')
      setMensaje('Acceso quitado. Sus próximos pedidos los atenderá la distribuidora simulada.')
      onCambio()
    } catch (e) {
      setError((e as Error).message)
      setPaso('normal')
    } finally {
      setOcupado(false)
    }
  }

  async function copiar() {
    if (!enlace) return
    try {
      await navigator.clipboard.writeText(enlace)
      setMensaje('Enlace copiado. Pégalo en un mensaje para la distribuidora.')
    } catch {
      campoRef.current?.select()
      setMensaje('Selecciona el enlace y cópialo (mantén pulsado en el móvil o Ctrl+C en el ordenador).')
    }
  }

  const texto = enlace && `Hola, os paso el enlace para ver y confirmar nuestros pedidos en Vencejo: ${enlace}`

  return (
    <div className="portal-dist">
      <h3>Portal de pedidos</h3>
      <p className="portal-dist-estado">
        {d.usaPortal
          ? <><span className="badge badge-ok">Activado</span> Recibe tus pedidos en su portal.</>
          : <><span className="badge badge-borrador">Sin portal</span> Responde la distribuidora simulada.</>}
      </p>
      {d.usaPortal && d.portalEnlaceCreadoEn && !enlace && (
        <p className="secundario">Enlace creado el {formatearFecha(d.portalEnlaceCreadoEn)}.</p>
      )}

      {enlace && (
        <div className="enlace-nuevo">
          <label htmlFor={`enlace-${d.id}`}>Enlace para {d.nombre}</label>
          <input id={`enlace-${d.id}`} ref={campoRef} type="text" readOnly value={enlace}
                 onFocus={(e) => e.currentTarget.select()} aria-describedby={`enlace-ayuda-${d.id}`} />
          <p id={`enlace-ayuda-${d.id}`} className="secundario">
            Envíaselo ahora: por seguridad no lo volveremos a mostrar. Si se pierde, crea uno nuevo.
          </p>
          <div className="acciones-enlace">
            <button type="button" onClick={copiar}>Copiar enlace</button>
            <a className="boton-enlace" href={`https://wa.me/?text=${encodeURIComponent(texto!)}`}
               target="_blank" rel="noopener noreferrer">WhatsApp</a>
            {d.email && (
              <a className="boton-enlace"
                 href={`mailto:${d.email}?subject=${encodeURIComponent('Portal de pedidos de la tienda')}&body=${encodeURIComponent(texto!)}`}>
                Correo
              </a>
            )}
            <a className="boton-enlace" href={enlace} target="_blank" rel="noopener noreferrer">
              Abrir el portal<span className="solo-lectores"> (se abre en otra pestaña)</span>
            </a>
          </div>
        </div>
      )}

      <p className="portal-dist-aviso" role="status" aria-live="polite">{mensaje}</p>
      {error && <p className="error" role="alert">{error}</p>}

      {paso === 'confirmar-nuevo' && (
        <div className="confirmar-accion" role="group" aria-label="Confirmar enlace nuevo">
          <p>El enlace que tiene ahora dejará de funcionar. ¿Crear uno nuevo?</p>
          <div className="acciones">
            <button type="button" className="boton-secundario" onClick={() => setPaso('normal')} disabled={ocupado}>Cancelar</button>
            <button type="button" onClick={crear} disabled={ocupado}>Sí, crear enlace nuevo</button>
          </div>
        </div>
      )}
      {paso === 'confirmar-quitar' && (
        <div className="confirmar-accion" role="group" aria-label="Confirmar quitar acceso">
          <p>Su enlace dejará de funcionar y sus próximos pedidos los atenderá la distribuidora simulada. ¿Quitar el acceso?</p>
          <div className="acciones">
            <button type="button" className="boton-secundario" onClick={() => setPaso('normal')} disabled={ocupado}>Cancelar</button>
            <button type="button" className="boton-peligro" onClick={quitar} disabled={ocupado}>Sí, quitar acceso</button>
          </div>
        </div>
      )}

      {paso === 'normal' && (
        <div className="acciones acciones-portal">
          {d.usaPortal ? (
            <>
              <button type="button" className="boton-secundario" onClick={() => setPaso('confirmar-quitar')} disabled={ocupado}>
                Quitar acceso
              </button>
              <button type="button" className="boton-secundario" onClick={() => setPaso('confirmar-nuevo')} disabled={ocupado}>
                Crear enlace nuevo
              </button>
            </>
          ) : (
            <button type="button" onClick={crear} disabled={ocupado}>
              {ocupado ? 'Creando…' : 'Darle acceso al portal'}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
