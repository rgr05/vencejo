import { useEffect, useState } from 'react'
import { CircleCheck, X } from 'lucide-react'
import { avisosActuales, oyentes, quitar, type Aviso } from './avisar'

/** Dónde se pintan los avisos de avisar() (ver avisos.ts). */
export default function Avisos() {
  const [lista, setLista] = useState<Aviso[]>(avisosActuales)
  useEffect(() => {
    oyentes.add(setLista)
    return () => { oyentes.delete(setLista) }
  }, [])
  return (
    // La región existe siempre (vacía) para que los lectores de pantalla anuncien lo que entre
    <section className="avisos" aria-label="Avisos" aria-live="polite">
      {lista.map((a) => <AvisoBreve key={a.id} aviso={a} />)}
    </section>
  )
}

function AvisoBreve({ aviso }: { aviso: Aviso }) {
  const [pausado, setPausado] = useState(false)
  useEffect(() => {
    if (pausado) return
    const t = setTimeout(() => quitar(aviso.id), 4000)
    return () => clearTimeout(t)
  }, [pausado, aviso.id])
  return (
    <div className="aviso-breve"
      onMouseEnter={() => setPausado(true)} onMouseLeave={() => setPausado(false)}
      onFocus={() => setPausado(true)} onBlur={() => setPausado(false)}>
      <CircleCheck size={20} aria-hidden="true" className="aviso-breve-icono" />
      <div className="aviso-breve-texto">
        <strong>{aviso.titulo}</strong>
        {aviso.detalle && <span>{aviso.detalle}</span>}
      </div>
      <button type="button" className="aviso-breve-cerrar" onClick={() => quitar(aviso.id)} aria-label="Cerrar aviso">
        <X size={18} aria-hidden="true" />
      </button>
    </div>
  )
}
