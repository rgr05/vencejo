import { useEffect, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useTienda } from '../tienda'
import PasoTienda from '../components/onboarding/PasoTienda'
import PasoProductos from '../components/onboarding/PasoProductos'
import PasoMinimos from '../components/onboarding/PasoMinimos'
import PasoDistribuidoras from '../components/onboarding/PasoDistribuidoras'
import PasoReposicion from '../components/onboarding/PasoReposicion'

/**
 * Asistente de bienvenida: deja una tienda nueva lista en 5 pasos.
 * El paso actual va en la dirección (?paso=2) para que recargar la página no te devuelva al principio.
 */
const PASOS = [
  { titulo: 'Empezar', ayuda: 'Tu comercio o tu casa' },
  { titulo: 'Tus productos', ayuda: 'Desde Excel o a mano' },
  { titulo: 'Mínimos', ayuda: 'Cuándo avisarte' },
  { titulo: 'Distribuidoras', ayuda: 'A quién le compras' },
  { titulo: 'Primera reposición', ayuda: 'El agente en acción' },
]

const PASO_REPOSICION = 4

export default function BienvenidaPage() {
  const { tienda, error, recargar } = useTienda()
  const [params, setParams] = useSearchParams()
  const paso = Math.min(Math.max(Number(params.get('paso')) || 0, 0), PASOS.length - 1)

  // Al cambiar de paso, el foco va al contenido nuevo: quien usa lector de pantalla oye dónde está
  const contenido = useRef<HTMLElement>(null)
  const primeraVez = useRef(true)
  useEffect(() => {
    if (primeraVez.current) { primeraVez.current = false; return }
    contenido.current?.focus()
  }, [paso])

  function irA(n: number) {
    setParams({ paso: String(n) })
    const suave = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    window.scrollTo({ top: 0, behavior: suave ? 'smooth' : 'auto' })
  }

  if (!tienda && error) {
    return (
      <div className="error" role="alert">
        <p>No se ha podido cargar tu tienda: {error}</p>
        <button onClick={() => { recargar() }}>Reintentar</button>
      </div>
    )
  }
  if (!tienda) return <p className="cargando">Cargando…</p>

  // Con la tienda de ejemplo todo está "hecho", pero no lo has hecho tú: no marcamos nada.
  const p = tienda.progreso
  const hecho = tienda.datos.esDemo ? PASOS.map(() => false) : [
    true,
    p.productos > 0,
    p.productos > 0 && p.conMinimo > 0,
    p.distribuidoras > 0 && p.conDistribuidora > 0,
    p.pedidos > 0,
  ]

  return (
    <div className="bienvenida">
      <header className="bienvenida-cabecera">
        <p className="antetitulo">Bienvenida a Vencejo</p>
        <h1>Déjalo todo listo en 5 pasos</h1>
        <p className="secundario">
          Tardas unos 5 minutos. Puedes salir cuando quieras: lo que guardes se queda guardado.
        </p>
      </header>

      <ol className="pasos" aria-label="Pasos de la configuración">
        {PASOS.map((s, i) => (
          <li key={s.titulo} className={`${i === paso ? 'actual' : ''} ${hecho[i] && i !== paso ? 'hecho' : ''}`}>
            <button type="button" onClick={() => irA(i)} aria-current={i === paso ? 'step' : undefined}
              aria-label={`Paso ${i + 1} de ${PASOS.length}: ${s.titulo}${hecho[i] ? ', hecho' : ''}`}>
              <span className="paso-numero" aria-hidden="true">{hecho[i] && i !== paso ? '✓' : i + 1}</span>
              <span className="paso-texto">
                <strong>{s.titulo}</strong>
                <span>{s.ayuda}</span>
              </span>
            </button>
          </li>
        ))}
      </ol>

      <section className="tarjeta paso-contenido" ref={contenido} tabIndex={-1}
        aria-label={`Paso ${paso + 1} de ${PASOS.length}: ${PASOS[paso].titulo}`}>
        {paso === 0 && <PasoTienda onSiguiente={() => irA(1)} onDemo={() => irA(PASO_REPOSICION)} />}
        {paso === 1 && <PasoProductos onAnterior={() => irA(0)} onSiguiente={() => irA(2)} />}
        {paso === 2 && <PasoMinimos onAnterior={() => irA(1)} onSiguiente={() => irA(3)} />}
        {paso === 3 && <PasoDistribuidoras onAnterior={() => irA(2)} onSiguiente={() => irA(4)} />}
        {paso === 4 && <PasoReposicion onAnterior={() => irA(3)} />}
      </section>
    </div>
  )
}
