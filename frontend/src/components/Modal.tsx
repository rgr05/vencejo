import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

interface Props {
  titulo: string
  onCerrar: () => void
  children: ReactNode
}

/**
 * Ventana modal accesible: se cierra con Escape, el foco entra al abrirla y vuelve al botón
 * que la abrió al cerrarla, y Tab no se escapa a la página de detrás.
 */
export default function Modal({ titulo, onCerrar, children }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const idTitulo = useId()

  useEffect(() => {
    const anterior = document.activeElement as HTMLElement | null
    // El foco va a la ventana (el lector de pantalla lee su título), no a un campo:
    // así en el móvil no salta el teclado tapando media pantalla. Con Tab se entra al contenido.
    ref.current?.focus()
    return () => anterior?.focus?.()
  }, [])

  function teclado(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'Escape') {
      e.stopPropagation() // si hay una ventana dentro de otra, solo se cierra la de arriba
      onCerrar()
      return
    }
    if (e.key !== 'Tab' || !ref.current) return
    e.stopPropagation()
    const enfocables = ref.current.querySelectorAll<HTMLElement>(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])')
    if (enfocables.length === 0) return
    const primero = enfocables[0]
    const ultimo = enfocables[enfocables.length - 1]
    if (e.shiftKey && document.activeElement === primero) { e.preventDefault(); ultimo.focus() }
    else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primero.focus() }
  }

  // Se pinta al final de <body> (portal): así una ventana abierta desde un formulario no queda
  // dentro de ese formulario (un <form> dentro de otro no es HTML válido).
  return createPortal(
    <div className="modal-fondo" onClick={onCerrar}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby={idTitulo} tabIndex={-1} ref={ref}
        onKeyDown={teclado} onClick={(e) => e.stopPropagation()}>
        <div className="modal-cabecera">
          <h2 id={idTitulo}>{titulo}</h2>
          <button type="button" className="boton-icono" onClick={onCerrar} aria-label="Cerrar">×</button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  )
}
