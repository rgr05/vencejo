import { useState } from 'react'
import { avisar } from './avisar'
import { api, euros, formatearFecha, type Pedido } from '../api'

interface Props {
  pedido: Pedido
  onCambio: () => void
  onError: (mensaje: string | null) => void
  /** Elegido para aprobarlo junto con otros desde la barra de acciones */
  elegido?: boolean
  onElegir?: (elegido: boolean) => void
  /** Avisa de las cantidades editadas (y aún no guardadas) para que la aprobación en grupo las respete */
  onEdicion?: (cambios: Record<number, number>) => void
}

/**
 * Un borrador del agente: explicación, líneas editables y los botones Aprobar / Rechazar.
 * Las cantidades editadas se guardan en el estado local y se envían al backend al aprobar.
 */
export default function PedidoBorrador({ pedido, onCambio, onError, elegido = false, onElegir, onEdicion }: Props) {
  // lineaId → cantidad editada (solo las que has cambiado)
  const [cambios, setCambios] = useState<Record<number, number>>({})
  const [ocupado, setOcupado] = useState(false)

  const cantidadDe = (lineaId: number, original: number) => cambios[lineaId] ?? original
  const hayCambios = Object.keys(cambios).length > 0
  const total = pedido.lineas.reduce((suma, l) => suma + cantidadDe(l.id, l.cantidad) * l.precioUnitario, 0)
  const quedanLineas = pedido.lineas.some((l) => cantidadDe(l.id, l.cantidad) > 0)
  const bajoMinimo = total < pedido.pedidoMinimo

  function cambiar(lineaId: number, original: number, valor: number) {
    const nuevos = { ...cambios }
    if (valor === original) delete nuevos[lineaId]
    else nuevos[lineaId] = valor
    setCambios(nuevos)
    onEdicion?.(nuevos)
  }

  async function ejecutar(accion: () => Promise<unknown>) {
    setOcupado(true)
    onError(null)
    try {
      await accion()
      setCambios({})
      onEdicion?.({})
      onCambio()
    } catch (e) {
      onError((e as Error).message)
    } finally {
      setOcupado(false)
    }
  }

  const aprobar = () => ejecutar(async () => {
    if (hayCambios) {
      await api.editarLineas(pedido.id, Object.entries(cambios).map(([lineaId, cantidad]) => ({ lineaId: Number(lineaId), cantidad })))
    }
    await api.aprobarPedido(pedido.id)
    avisar(`Pedido #${pedido.id} aprobado`, `Lo verás en «En camino» hasta que llegue de ${pedido.distribuidoraNombre}.`)
  })

  const rechazar = () => ejecutar(() => api.rechazarPedido(pedido.id))

  return (
    <section className={`tarjeta pedido${elegido ? ' pedido-elegido' : ''}`}>
      <div className="pedido-cabecera">
        {onElegir && (
          <label className="elegir">
            <input type="checkbox" checked={elegido} onChange={(e) => onElegir(e.target.checked)} disabled={ocupado} />
            <span className="solo-lectores">Elegir el pedido #{pedido.id} de {pedido.distribuidoraNombre}</span>
          </label>
        )}
        <div className="pedido-titulo">
          <h2>Pedido #{pedido.id} · {pedido.distribuidoraNombre}</h2>
          <div className="secundario">
            Preparado por el agente el {formatearFecha(pedido.creadoEn)} · entrega en {pedido.diasEntrega} {pedido.diasEntrega === 1 ? 'día' : 'días'}
          </div>
        </div>
        <span className="badge badge-borrador">Borrador</span>
      </div>

      {pedido.explicacionAgente && (
        <blockquote className="explicacion">
          <p>{pedido.explicacionAgente}</p>
          <footer>Explicación escrita por: {pedido.redactadoPor ?? 'el agente'}</footer>
        </blockquote>
      )}

      <div className="tabla-scroll">
        <table className="tabla-movil">
          <thead>
            <tr>
              <th>Producto</th>
              <th className="num">Stock</th>
              <th className="num">Cantidad</th>
              <th className="num col-precio">Precio</th>
              <th className="num">Subtotal</th>
            </tr>
          </thead>
          <tbody>
            {pedido.lineas.map((l) => {
              const cantidad = cantidadDe(l.id, l.cantidad)
              const quitada = cantidad === 0
              return (
                <tr key={l.id} className={quitada ? 'linea-quitada' : undefined}>
                  <td className="celda-titulo">
                    <div>{l.nombre}</div>
                    <div className="secundario">{l.sku}{l.unidadesPorLote > 1 && ` · se vende en lotes de ${l.unidadesPorLote}`}</div>
                  </td>
                  <td className="num" data-l="Stock">
                    <span>
                      {l.stockActual}
                      <span className="secundario bloque">mín. {l.stockMinimo} · obj. {l.stockObjetivo}</span>
                    </span>
                  </td>
                  <td className="num" data-l="Cantidad">
                    <span>
                    <input
                      className="input-cantidad"
                      type="number"
                      inputMode="numeric"
                      min={0}
                      step={l.unidadesPorLote}
                      value={cantidad}
                      aria-label={`Cantidad de ${l.nombre}`}
                      onChange={(e) => cambiar(l.id, l.cantidad, Math.max(0, Number(e.target.value)))}
                    />
                    {cambios[l.id] !== undefined && <span className="secundario bloque">el agente propuso {l.cantidad}</span>}
                    </span>
                  </td>
                  <td className="num col-precio" data-l="Precio">{euros.format(l.precioUnitario)}</td>
                  <td className="num" data-l="Subtotal">{euros.format(cantidad * l.precioUnitario)}</td>
                </tr>
              )
            })}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={3} className="num"><strong>Total</strong></td>
              <td className="col-precio" />
              <td className="num"><strong>{euros.format(total)}</strong></td>
            </tr>
          </tfoot>
        </table>
      </div>

      {bajoMinimo && (
        <p className="nota aviso-minimo">
          No llega al pedido mínimo de {pedido.distribuidoraNombre} ({euros.format(pedido.pedidoMinimo)}). Puedes aprobarlo
          igualmente o esperar a que el agente añada más productos.
        </p>
      )}

      <div className="acciones pedido-acciones">
        <button className="boton-secundario" onClick={rechazar} disabled={ocupado}>Rechazar</button>
        <button onClick={aprobar} disabled={ocupado || !quedanLineas}>
          {hayCambios ? 'Guardar cambios y aprobar' : 'Aprobar y enviar'}
        </button>
      </div>
    </section>
  )
}
