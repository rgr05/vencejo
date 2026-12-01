import { useEffect, useState } from 'react'
import { api, type Producto } from '../../api'
import { useTienda } from '../../tienda'
import EstadoBadge from '../EstadoBadge'

interface Props {
  onAnterior: () => void
  onSiguiente: () => void
}

type Umbrales = Record<number, { minimo: number; objetivo: number }>

/**
 * Sugerencia para empezar cuando aún no hay historial de ventas:
 * avisar cuando quede ~1/3 de lo que tienes y reponer hasta el triple del mínimo.
 * Es solo un punto de partida; con unas semanas de ventas se podrá afinar.
 */
function sugerir(stock: number) {
  const minimo = Math.max(1, Math.ceil(stock / 3))
  return { minimo, objetivo: Math.max(stock, minimo * 3) }
}

/** Paso 3: para cada producto, cuándo avisar (mínimo) y hasta dónde reponer (objetivo). */
export default function PasoMinimos({ onAnterior, onSiguiente }: Props) {
  const { recargar } = useTienda()
  const [productos, setProductos] = useState<Producto[] | null>(null)
  const [valores, setValores] = useState<Umbrales>({})
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    api.productos().then((lista) => {
      setProductos(lista)
      setValores(Object.fromEntries(lista.map((p) => [p.id, { minimo: p.stockMinimo, objetivo: p.stockObjetivo }])))
    }).catch((e: Error) => setError(e.message))
  }, [])

  if (!productos) return error ? <p className="error" role="alert">{error}</p> : <p className="cargando">Cargando…</p>

  const sinMinimo = productos.filter((p) => (valores[p.id]?.minimo ?? 0) === 0)
  const incoherentes = productos.filter((p) => valores[p.id] && valores[p.id].objetivo < valores[p.id].minimo)

  function cambiar(id: number, campo: 'minimo' | 'objetivo', valor: string) {
    setValores((v) => ({ ...v, [id]: { ...v[id], [campo]: Math.max(0, Math.floor(Number(valor) || 0)) } }))
  }

  function rellenarSugerencia() {
    setValores((v) => {
      const nuevos = { ...v }
      for (const p of sinMinimo) nuevos[p.id] = sugerir(p.stockActual)
      return nuevos
    })
  }

  async function guardar() {
    if (!productos) return
    const cambiados = productos
      .filter((p) => valores[p.id].minimo !== p.stockMinimo || valores[p.id].objetivo !== p.stockObjetivo)
      .map((p) => ({ productoId: p.id, stockMinimo: valores[p.id].minimo, stockObjetivo: valores[p.id].objetivo }))
    setOcupado(true)
    setError(null)
    try {
      if (cambiados.length > 0) await api.guardarUmbrales(cambiados)
      await recargar()
      onSiguiente()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setOcupado(false)
    }
  }

  return (
    <>
      <h2>¿Cuándo quieres que te avisemos?</h2>
      <div className="explicacion-umbrales">
        <div>
          <strong>Mínimo</strong>
          <p>Cuando el stock baja hasta aquí, Vencejo te avisa y el agente prepara el pedido.</p>
        </div>
        <div>
          <strong>Objetivo</strong>
          <p>Hasta dónde quieres rellenar al reponer.</p>
        </div>
        <div className="ejemplo-umbral secundario">
          Ejemplo: tienes 10 cajas de tornillos, mínimo 4 y objetivo 15. Cuando queden 4, el agente propone pedir 11.
        </div>
      </div>

      {sinMinimo.length > 0 && (
        <div className="aviso-simulacion">
          <span>
            <strong>{sinMinimo.length} productos sin mínimo.</strong> ¿No sabes qué poner? Te proponemos unos valores
            a partir de lo que tienes ahora y luego los ajustas.
          </span>
          <button className="boton-secundario" onClick={rellenarSugerencia}>Rellenar con una sugerencia</button>
        </div>
      )}

      <div className="tabla-scroll tabla-umbrales">
        <table className="tabla-movil">
          <thead>
            <tr>
              <th scope="col">Producto</th>
              <th scope="col" className="num">Tienes</th>
              <th scope="col" className="num">Mínimo</th>
              <th scope="col" className="num">Objetivo</th>
              <th scope="col">Quedaría</th>
            </tr>
          </thead>
          <tbody>
            {productos.map((p) => {
              const v = valores[p.id]
              const estado = p.stockActual === 0 ? 'AGOTADO' : p.stockActual <= v.minimo ? 'BAJO' : 'OK'
              return (
                <tr key={p.id} className={v.objetivo < v.minimo ? 'fila-agotado' : undefined}>
                  <td className="celda-titulo">
                    <div>{p.nombre}</div>
                    <div className="secundario">{p.sku}</div>
                  </td>
                  <td className="num" data-l="Tienes">{p.stockActual} {p.unidad}</td>
                  <td className="num" data-l="Mínimo">
                    <input className="input-cantidad" type="number" inputMode="numeric" min={0} value={v.minimo}
                      aria-label={`Mínimo de ${p.nombre}`} onChange={(e) => cambiar(p.id, 'minimo', e.target.value)} />
                  </td>
                  <td className="num" data-l="Objetivo">
                    <input className="input-cantidad" type="number" inputMode="numeric" min={0} value={v.objetivo}
                      aria-label={`Objetivo de ${p.nombre}`} onChange={(e) => cambiar(p.id, 'objetivo', e.target.value)} />
                  </td>
                  <td data-l="Quedaría"><EstadoBadge estado={estado} /></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {incoherentes.length > 0 && (
        <p className="error" role="alert">El objetivo no puede ser menor que el mínimo ({incoherentes.map((p) => p.nombre).join(', ')}).</p>
      )}
      {error && <p className="error" role="alert">{error}</p>}

      <div className="acciones navegacion-pasos">
        <button className="boton-secundario" onClick={onAnterior}>← Atrás</button>
        <button onClick={guardar} disabled={ocupado || incoherentes.length > 0}>
          {ocupado ? 'Guardando…' : 'Guardar y seguir: distribuidoras →'}
        </button>
      </div>
    </>
  )
}
