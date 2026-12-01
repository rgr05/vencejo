import { useEffect, useState } from 'react'
import { api, type Distribuidora } from '../api'

const euros = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' })

export default function DistribuidorasPage() {
  const [distribuidoras, setDistribuidoras] = useState<Distribuidora[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api.distribuidoras().then(setDistribuidoras).catch((e: Error) => setError(e.message))
  }, [])

  return (
    <>
      <div className="titulo-pagina"><h1>Distribuidoras</h1></div>
      <p className="nota">Son distribuidoras simuladas para la demo: no se envía nada a ninguna empresa real.</p>
      {error && <p className="error">{error}</p>}
      <div className="rejilla">
        {distribuidoras.map((d) => (
          <section key={d.id} className="tarjeta">
            <h2>{d.nombre}</h2>
            <dl>
              <dt>Pedido mínimo</dt><dd>{euros.format(d.pedidoMinimo)}</dd>
              <dt>Entrega</dt><dd>{d.diasEntrega} {d.diasEntrega === 1 ? 'día' : 'días'}</dd>
              <dt>Productos en catálogo</dt><dd>{d.productosEnCatalogo}</dd>
              <dt>Contacto</dt><dd>{d.email}<br />{d.telefono}</dd>
            </dl>
          </section>
        ))}
      </div>
    </>
  )
}
