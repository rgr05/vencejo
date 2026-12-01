import type { EstadoAgente } from '../api'

/** Una línea que dice si el agente usa la IA (Ollama) o solo reglas, y cómo activarla. */
export default function AgenteEstado({ estado }: { estado: EstadoAgente | null }) {
  if (!estado) return null
  const { ollama } = estado

  if (!estado.iaActivada) {
    return <p className="agente-estado">Agente en modo <strong>solo reglas</strong> (sin IA), configurado así en el backend.</p>
  }
  if (ollama.responde && ollama.modeloDescargado) {
    return (
      <p className="agente-estado agente-ia">
        Agente con IA local: <strong>Ollama · {ollama.modelo}</strong>. Elige distribuidora cuando hay dudas y redacta las explicaciones.
      </p>
    )
  }
  return (
    <p className="agente-estado">
      {ollama.responde
        ? <>Ollama responde pero falta el modelo. Descárgalo con <code>ollama pull {ollama.modelo}</code>.</>
        : <>Ollama no está arrancado, así que el agente usa <strong>solo reglas</strong>. Para activar la IA, instala Ollama y ejecuta <code>ollama pull {ollama.modelo}</code>.</>}
    </p>
  )
}
