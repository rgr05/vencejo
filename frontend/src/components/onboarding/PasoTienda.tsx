import { useState, type FormEvent } from 'react'
import { api, type DatosTienda } from '../../api'
import { useTienda } from '../../tienda'

const TIPOS = ['Ferretería', 'Alimentación / ultramarinos', 'Droguería', 'Papelería', 'Bazar', 'Farmacia / parafarmacia', 'Otro']

interface Props {
  onSiguiente: () => void
  onDemo: () => void
}

/** Paso 1: los datos de la tienda, y la decisión de empezar con la tienda vacía o con el ejemplo. */
export default function PasoTienda({ onSiguiente, onDemo }: Props) {
  const { tienda, actualizar } = useTienda()
  const esDemo = tienda?.datos.esDemo ?? true
  const [datos, setDatos] = useState<DatosTienda>(() =>
    esDemo
      ? { nombre: '', tipoNegocio: '', ciudad: '', responsable: '', email: '' }
      : {
          nombre: tienda?.datos.nombre ?? '',
          tipoNegocio: tienda?.datos.tipoNegocio ?? '',
          ciudad: tienda?.datos.ciudad ?? '',
          responsable: tienda?.datos.responsable ?? '',
          email: tienda?.datos.email ?? '',
        },
  )
  const [confirmarBorrado, setConfirmarBorrado] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const productosActuales = tienda?.progreso.productos ?? 0
  // Si ahora mismo hay datos de ejemplo, empezar con tu tienda los borra: lo pedimos confirmar.
  const hayQueBorrar = esDemo && productosActuales > 0

  const cambiar = (campo: keyof DatosTienda) => (e: { target: { value: string } }) =>
    setDatos((d) => ({ ...d, [campo]: e.target.value }))

  async function guardar(e: FormEvent) {
    e.preventDefault()
    if (hayQueBorrar && !confirmarBorrado) {
      setConfirmarBorrado(true)
      return
    }
    await ejecutar(async () => {
      actualizar(esDemo ? await api.empezar(false, datos) : await api.guardarTienda(datos))
      onSiguiente()
    })
  }

  async function verDemo() {
    await ejecutar(async () => {
      actualizar(await api.empezar(true))
      onDemo()
    })
  }

  async function ejecutar(accion: () => Promise<void>) {
    setOcupado(true)
    setError(null)
    try {
      await accion()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setOcupado(false)
    }
  }

  return (
    <>
      <h2>¿Cómo se llama tu tienda?</h2>
      <p className="secundario">
        Con esto personalizamos la app. Solo el nombre es obligatorio.
      </p>

      <form className="formulario" onSubmit={guardar}>
        <div className="fila-2">
          <label>
            Nombre de la tienda *
            <input required maxLength={120} value={datos.nombre} onChange={cambiar('nombre')} placeholder="Ultramarinos Paqui" autoFocus />
          </label>
          <label>
            Tipo de negocio
            <select value={datos.tipoNegocio ?? ''} onChange={cambiar('tipoNegocio')}>
              <option value="">Elige uno…</option>
              {TIPOS.map((t) => <option key={t}>{t}</option>)}
            </select>
          </label>
        </div>
        <div className="fila-3">
          <label>
            Ciudad o barrio
            <input maxLength={80} value={datos.ciudad ?? ''} onChange={cambiar('ciudad')} placeholder="Triana, Sevilla" />
          </label>
          <label>
            Tu nombre
            <input maxLength={120} value={datos.responsable ?? ''} onChange={cambiar('responsable')} />
          </label>
          <label>
            Email (para los avisos)
            <input type="email" maxLength={160} value={datos.email ?? ''} onChange={cambiar('email')} />
          </label>
        </div>

        {confirmarBorrado && (
          <div className="confirmacion" role="alert">
            <strong>Vamos a vaciar la ferretería de ejemplo.</strong> Se borrarán sus {productosActuales} productos,
            distribuidoras, pedidos y movimientos para empezar con tu tienda en blanco. Siempre puedes volver a cargar
            el ejemplo desde este mismo paso.
          </div>
        )}
        {error && <p className="error">{error}</p>}

        <div className="acciones">
          <button type="submit" disabled={ocupado || !datos.nombre.trim()}>
            {ocupado ? 'Guardando…' : confirmarBorrado ? 'Sí, empezar con mi tienda' : 'Guardar y seguir'}
          </button>
        </div>
      </form>

      {tienda?.permitirReinicio && (
        <div className="alternativa">
          <div>
            <strong>¿Solo quieres curiosear?</strong>
            <p className="secundario">
              Carga una ferretería de ejemplo con 31 productos y 3 distribuidoras y salta directo a ver cómo el agente
              prepara un pedido.
            </p>
          </div>
          <button type="button" className="boton-secundario" onClick={verDemo} disabled={ocupado}>
            Ver la demo con la ferretería
          </button>
        </div>
      )}
    </>
  )
}
