import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'

interface Props {
  titulo: string
  onCerrar: () => void
  children: ReactNode
  /** «hoja»: sale desde abajo en el móvil (menús); por defecto, ventana centrada */
  variante?: 'ventana' | 'hoja'
}

/**
 * Ventana modal accesible con el <dialog> nativo del navegador (0 kB de librerías). Al abrirse con
 * showModal(), el navegador ya se encarga de lo difícil: el resto de la página queda inerte (ni el
 * teclado ni el lector de pantalla salen de la ventana), Escape cierra solo la de arriba si hay una
 * dentro de otra y se pinta por encima de todo. Aquí añadimos: cerrar al tocar fuera, devolver el foco
 * al botón que la abrió y no dejar que la página de detrás haga scroll (CSS en index.css).
 * Se pinta al final de <body> (portal): así una ventana abierta desde un formulario no queda dentro
 * de ese formulario (un <form> dentro de otro no es HTML válido).
 */
export default function Modal({ titulo, onCerrar, children, variante = 'ventana' }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const idTitulo = useId()
  const cerrarRef = useRef(onCerrar)
  cerrarRef.current = onCerrar

  useEffect(() => {
    const dialogo = ref.current
    if (!dialogo) return
    const anterior = document.activeElement as HTMLElement | null
    if (!dialogo.open) dialogo.showModal()
    // El foco va a la ventana (el lector de pantalla lee su título), no a un campo:
    // así en el móvil no salta el teclado tapando media pantalla. Con Tab se entra al contenido.
    dialogo.focus()
    return () => {
      if (dialogo.open) dialogo.close()
      anterior?.focus?.()
    }
  }, [])

  return createPortal(
    <dialog ref={ref} className={variante === 'hoja' ? 'modal modal-hoja' : 'modal'} aria-labelledby={idTitulo} tabIndex={-1}
      // Escape: lo decide React (quien abrió la ventana la quita), no el navegador por su cuenta
      onCancel={(e) => { e.preventDefault(); e.stopPropagation(); cerrarRef.current() }}
      // Tocar el fondo oscuro (fuera de la caja) cierra la ventana
      onClick={(e) => { if (e.target === e.currentTarget) cerrarRef.current() }}>
      <div className="modal-caja">
        <div className="modal-cabecera">
          <h2 id={idTitulo}>{titulo}</h2>
          <button type="button" className="boton-icono" onClick={() => cerrarRef.current()} aria-label="Cerrar">
            <X aria-hidden="true" size={22} />
          </button>
        </div>
        {children}
      </div>
    </dialog>,
    document.body,
  )
}
