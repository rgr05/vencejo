import { useState } from 'react'
import { reiniciarDemo } from './servidor'
import './demo.css'

/** Franja fija arriba del todo: deja claro que es una versión de prueba con datos de ejemplo. */
export default function BandaDemo() {
  const [confirmando, setConfirmando] = useState(false)

  function empezarDeNuevo() {
    reiniciarDemo()
    window.location.assign(import.meta.env.BASE_URL)
  }

  return (
    <aside className="banda-demo" aria-label="Versión de prueba">
      <p>
        <strong>Versión de prueba</strong> con datos de ejemplo. Todo se queda en este navegador.
      </p>
      {confirmando ? (
        <div className="banda-demo-acciones" role="group" aria-label="Confirmar">
          <span>¿Borrar tus cambios y volver al ejemplo?</span>
          <button type="button" onClick={empezarDeNuevo}>Sí, empezar de nuevo</button>
          <button type="button" className="secundario" onClick={() => setConfirmando(false)}>Cancelar</button>
        </div>
      ) : (
        <button type="button" onClick={() => setConfirmando(true)}>Empezar de nuevo</button>
      )}
    </aside>
  )
}
