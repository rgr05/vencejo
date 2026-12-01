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
  { titulo: 'Tu tienda', ayuda: 'Nombre y tipo de negocio' },
  { titulo: 'Tus productos', ayuda: 'Desde Excel o a mano' },
  { titulo: 'Mínimos', ayuda: 'Cuándo avisarte' },
  { titulo: 'Distribuidoras', ayuda: 'A quién le compras' },
  { titulo: 'Primera reposición', ayuda: 'El agente en acción' },
]

const PASO_REPOSICION = 4

export default function BienvenidaPage() {
  const { tienda } = useTienda()
  const [params, setParams] = useSearchParams()
  const paso = Math.min(Math.max(Number(params.get('paso')) || 0, 0), PASOS.length - 1)

  function irA(n: number) {
    setParams({ paso: String(n) })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  if (!tienda) return <p className="cargando">Cargando…</p>

  // Con la ferretería de ejemplo todo está "hecho", pero no lo has hecho tú: no marcamos nada.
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
        <h1>Deja tu tienda lista en 5 pasos</h1>
        <p className="secundario">
          Tardas unos 5 minutos. Puedes salir cuando quieras: lo que guardes se queda guardado.
        </p>
      </header>

      <ol className="pasos" aria-label="Pasos de la configuración">
        {PASOS.map((s, i) => (
          <li key={s.titulo} className={`${i === paso ? 'actual' : ''} ${hecho[i] && i !== paso ? 'hecho' : ''}`}>
            <button type="button" onClick={() => irA(i)} aria-current={i === paso ? 'step' : undefined}>
              <span className="paso-numero">{hecho[i] && i !== paso ? '✓' : i + 1}</span>
              <span className="paso-texto">
                <strong>{s.titulo}</strong>
                <span>{s.ayuda}</span>
              </span>
            </button>
          </li>
        ))}
      </ol>

      <section className="tarjeta paso-contenido">
        {paso === 0 && <PasoTienda onSiguiente={() => irA(1)} onDemo={() => irA(PASO_REPOSICION)} />}
        {paso === 1 && <PasoProductos onAnterior={() => irA(0)} onSiguiente={() => irA(2)} />}
        {paso === 2 && <PasoMinimos onAnterior={() => irA(1)} onSiguiente={() => irA(3)} />}
        {paso === 3 && <PasoDistribuidoras onAnterior={() => irA(2)} onSiguiente={() => irA(4)} />}
        {paso === 4 && <PasoReposicion onAnterior={() => irA(3)} />}
      </section>
    </div>
  )
}
