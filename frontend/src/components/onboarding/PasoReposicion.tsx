import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, type Aviso, type Pedido } from '../../api'
import { useTienda } from '../../tienda'
import PedidoBorrador from '../PedidoBorrador'

interface Props {
  onAnterior: () => void
}

/**
 * Paso 5: el momento "¡ajá!". El agente revisa el stock, prepara el borrador y tú lo apruebas.
 * Si nada está bajo mínimos, se puede simular un día de ventas para verlo funcionar.
 */
export default function PasoReposicion({ onAnterior }: Props) {
  const { tienda, actualizar, recargar } = useTienda()
  const navigate = useNavigate()
  const [avisos, setAvisos] = useState<Aviso[] | null>(null)
  const [pedidos, setPedidos] = useState<Pedido[]>([])
  const [resumen, setResumen] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const cargar = useCallback(async () => {
    try {
      const [a, p] = await Promise.all([api.avisos(), api.pedidos()])
      setAvisos(a)
      setPedidos(p)
    } catch (e) {
      setError((e as Error).message)
    }
  }, [])
  useEffect(() => { cargar() }, [cargar])

  // Mientras un pedido está en camino, refresca para ver cómo llega (la distribuidora simulada tarda unos segundos)
  const enCamino = pedidos.some((p) => p.estado === 'APROBADO' || p.estado === 'ENVIADO')
  useEffect(() => {
    if (!enCamino) return
    const id = setInterval(cargar, 3000)
    return () => clearInterval(id)
  }, [enCamino, cargar])

  async function accion(nombre: string, fn: () => Promise<void>) {
    setOcupado(nombre)
    setError(null)
    try {
      await fn()
      await cargar()
      await recargar()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setOcupado(null)
    }
  }

  const revisar = () => accion('revisar', async () => {
    const { resumen: r, resultado } = await api.ejecutarAgente()
    const sinDistribuidora = resultado.productosSinDistribuidora.length > 0
      ? ` No ha podido pedir ${resultado.productosSinDistribuidora.join(', ')} porque no tienen distribuidora.`
      : ''
    setResumen(r + sinDistribuidora)
  })

  const simular = () => accion('simular', async () => {
    const s = await api.simularDiaDeVentas()
    setResumen(`Hemos simulado ${s.ventas.length} ventas. ${s.nuevosAvisos.length > 0
      ? `Ahora hay ${s.nuevosAvisos.length} productos nuevos bajo mínimos.`
      : 'Ninguno ha bajado del mínimo todavía: prueba otra vez.'}`)
  })

  const terminar = () => accion('terminar', async () => {
    actualizar(await api.completarOnboarding())
    navigate('/')
  })

  if (!avisos) return error ? <p className="error" role="alert">{error}</p> : <p className="cargando">Cargando…</p>

  const borradores = pedidos.filter((p) => p.estado === 'BORRADOR')
  const aprobados = pedidos.filter((p) => p.estado !== 'BORRADOR' && p.estado !== 'RECHAZADO')

  return (
    <>
      <h2>Tu primera reposición</h2>
      <p className="secundario">
        Así trabaja Vencejo cada día: cuando un producto baja del mínimo, el agente prepara el pedido a la distribuidora
        adecuada y <strong>te lo deja en borrador</strong>. Nunca envía nada sin que tú lo apruebes.
      </p>

      <ol className="mini-pasos linea-tiempo">
        <li className={avisos.length > 0 ? 'hecho' : ''}>
          <strong>Detectar.</strong>{' '}
          {avisos.length > 0
            ? `${avisos.length} productos están en el mínimo o por debajo: ${avisos.slice(0, 4).map((a) => a.nombre).join(', ')}${avisos.length > 4 ? '…' : ''}.`
            : 'Ahora mismo todo está por encima del mínimo.'}
          {avisos.length === 0 && (
            <div className="acciones-izquierda">
              <button className="boton-secundario" onClick={simular} disabled={!!ocupado}>
                {ocupado === 'simular' ? 'Simulando…' : 'Simular un día de ventas'}
              </button>
            </div>
          )}
        </li>
        <li className={borradores.length + aprobados.length > 0 ? 'hecho' : ''}>
          <strong>Preparar.</strong> El agente calcula cuánto falta hasta tu objetivo, respeta los lotes y elige distribuidora.
          {avisos.length > 0 && (
            <div className="acciones-izquierda">
              <button onClick={revisar} disabled={!!ocupado}>
                {ocupado === 'revisar' ? 'El agente está revisando…' : 'Pedir al agente que revise mi stock'}
              </button>
            </div>
          )}
        </li>
        <li className={aprobados.length > 0 ? 'hecho' : ''}>
          <strong>Aprobar.</strong> Revisas el borrador, cambias cantidades si quieres y lo envías.
        </li>
      </ol>

      {resumen && <p className="aviso-simulacion">{resumen}</p>}
      {error && <p className="error" role="alert">{error}</p>}

      {borradores.map((p) => (
        <PedidoBorrador key={p.id} pedido={p} onCambio={cargar} onError={setError} />
      ))}

      {aprobados.length > 0 && (
        <p className="exito" role="status">
          ✓ {aprobados.length === 1 ? 'Pedido aprobado' : `${aprobados.length} pedidos aprobados`}.{' '}
          {aprobados.some((p) => p.estado === 'RECIBIDO')
            ? 'Ya ha llegado: el stock ha subido y el aviso ha desaparecido.'
            : 'La distribuidora simulada lo entregará en unos segundos y el stock subirá solo.'}
        </p>
      )}

      <div className="acciones navegacion-pasos">
        <button className="boton-secundario" onClick={onAnterior}>← Atrás</button>
        <button onClick={terminar} disabled={!!ocupado}>
          {tienda?.datos.onboardingCompletado ? 'Ir al panel →' : 'Terminar y abrir mi panel →'}
        </button>
      </div>
    </>
  )
}
