import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { api, euros, type Distribuidora, type NuevaDistribuidora, type Producto } from '../../api'
import { useTienda } from '../../tienda'
import { esParticular } from '../../negocio'

interface Props {
  onAnterior: () => void
  onSiguiente: () => void
}

type Asignacion = { distribuidoraId: string; precio: string; lote: string }

/** Paso 4: a quién compras y qué te vende cada uno (precio y lote), para que el agente sepa a quién pedir. */
export default function PasoDistribuidoras({ onAnterior, onSiguiente }: Props) {
  const { tienda, recargar } = useTienda()
  const particular = esParticular(tienda?.datos.tipoNegocio)
  const [distribuidoras, setDistribuidoras] = useState<Distribuidora[]>([])
  const [productos, setProductos] = useState<Producto[]>([])
  const [asignaciones, setAsignaciones] = useState<Record<number, Asignacion>>({})
  const [verTodos, setVerTodos] = useState(false)
  const [paraTodos, setParaTodos] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const cargar = useCallback(() => {
    api.distribuidoras().then(setDistribuidoras).catch((e: Error) => setError(e.message))
    api.productos().then(setProductos).catch((e: Error) => setError(e.message))
  }, [])
  useEffect(cargar, [cargar])

  const pendientes = productos.filter((p) => p.distribuidoraPreferidaId === null)
  const visibles = verTodos ? productos : pendientes
  const nombreDistribuidora = (id: number | null) => distribuidoras.find((d) => d.id === id)?.nombre

  const asignacionDe = (p: Producto): Asignacion =>
    asignaciones[p.id] ?? { distribuidoraId: '', precio: '', lote: '1' }

  function cambiar(p: Producto, campo: keyof Asignacion, valor: string) {
    setAsignaciones((a) => ({ ...a, [p.id]: { ...asignacionDe(p), [campo]: valor } }))
  }

  function asignarATodos(id: string) {
    setParaTodos(id)
    if (!id) return
    setAsignaciones((a) => {
      const nuevas = { ...a }
      for (const p of pendientes) nuevas[p.id] = { ...(a[p.id] ?? { precio: '', lote: '1' }), distribuidoraId: id }
      return nuevas
    })
  }

  async function guardarYSeguir() {
    const lista = Object.entries(asignaciones)
      .filter(([, a]) => a.distribuidoraId)
      .map(([productoId, a]) => ({
        productoId: Number(productoId),
        distribuidoraId: Number(a.distribuidoraId),
        precioUnitario: Number(a.precio.replace(',', '.')) || 0,
        unidadesPorLote: Math.max(1, Math.floor(Number(a.lote) || 1)),
      }))
    setOcupado(true)
    setError(null)
    try {
      if (lista.length > 0) await api.asignarCatalogo(lista)
      await recargar()
      onSiguiente()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setOcupado(false)
    }
  }

  const quedanSinAsignar = pendientes.filter((p) => !asignaciones[p.id]?.distribuidoraId).length

  return (
    <>
      <h2>¿A quién le compras?</h2>
      <p className="secundario">
        {particular
          ? 'Pon dónde sueles comprar (tu supermercado, la farmacia, una tienda online…). Así Vencejo te prepara la lista de la compra de cada sitio.'
          : 'Da de alta a tus distribuidoras o proveedores y dinos qué te vende cada uno. Así el agente sabe a quién pedir cada producto.'}{' '}
        En esta demo los pedidos son simulados: no se envía nada a ninguna empresa real.
      </p>

      <div className="rejilla-distribuidoras">
        {distribuidoras.map((d) => (
          <div key={d.id} className="chip-distribuidora">
            <strong>{d.nombre}</strong>
            <span className="secundario">
              {d.productosEnCatalogo} {d.productosEnCatalogo === 1 ? 'producto' : 'productos'} · entrega {d.diasEntrega} {d.diasEntrega === 1 ? 'día' : 'días'}
              {d.pedidoMinimo > 0 && ` · mínimo ${euros.format(d.pedidoMinimo)}`}
            </span>
          </div>
        ))}
        <NuevaDistribuidoraForm onCreada={cargar} primera={distribuidoras.length === 0} />
      </div>

      {distribuidoras.length > 0 && productos.length > 0 && (
        <>
          <div className="titulo-seccion">
            <h3>Qué te vende cada una</h3>
            <label className="check">
              <input type="checkbox" checked={verTodos} onChange={(e) => setVerTodos(e.target.checked)} />
              Ver también los ya asignados
            </label>
          </div>

          {pendientes.length > 0 && (
            <div className="aviso-simulacion">
              <span><strong>{pendientes.length} productos sin distribuidora.</strong> ¿Los compras casi todos al mismo sitio?</span>
              <select value={paraTodos} onChange={(e) => asignarATodos(e.target.value)} aria-label="Asignar todos a">
                <option value="">Asignar todos a…</option>
                {distribuidoras.map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}
              </select>
            </div>
          )}

          {visibles.length === 0 ? (
            <p className="exito" role="status">✓ Todos tus productos tienen distribuidora.</p>
          ) : (
            <div className="tabla-scroll">
              <table className="tabla-movil">
                <thead>
                  <tr>
                    <th scope="col">Producto</th>
                    <th scope="col">Distribuidora</th>
                    <th scope="col" className="num">Precio de compra</th>
                    <th scope="col" className="num">Se vende en lotes de</th>
                  </tr>
                </thead>
                <tbody>
                  {visibles.map((p) => {
                    const a = asignacionDe(p)
                    const actual = nombreDistribuidora(p.distribuidoraPreferidaId)
                    return (
                      <tr key={p.id}>
                        <td className="celda-titulo">
                          <div>{p.nombre}</div>
                          <div className="secundario">{actual ? `Ahora: ${actual}` : p.sku}</div>
                        </td>
                        <td data-l="Distribuidora">
                          <select value={a.distribuidoraId} onChange={(e) => cambiar(p, 'distribuidoraId', e.target.value)}
                            aria-label={`Distribuidora de ${p.nombre}`}>
                            <option value="">{actual ? 'Sin cambios' : 'Elige…'}</option>
                            {distribuidoras.map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}
                          </select>
                        </td>
                        <td className="num" data-l="Precio de compra">
                          <input className="input-cantidad" inputMode="decimal" placeholder="0,00 €" value={a.precio}
                            aria-label={`Precio de ${p.nombre}`} onChange={(e) => cambiar(p, 'precio', e.target.value)} />
                        </td>
                        <td className="num" data-l="Lote">
                          <input className="input-cantidad" type="number" inputMode="numeric" min={1} value={a.lote}
                            aria-label={`Lote de ${p.nombre}`} onChange={(e) => cambiar(p, 'lote', e.target.value)} />
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
          <p className="nota">
            El lote es cómo te lo vende la distribuidora: si los tornillos van en cajas de 6, el agente pedirá 6, 12, 18…
            Si no sabes el precio, déjalo vacío y el pedido saldrá sin importe.
          </p>
        </>
      )}

      {error && <p className="error" role="alert">{error}</p>}
      {quedanSinAsignar > 0 && distribuidoras.length > 0 && (
        <p className="nota aviso-minimo">
          {quedanSinAsignar} productos se quedarán sin distribuidora: el agente te avisará de ellos pero no podrá pedirlos.
        </p>
      )}

      <div className="acciones navegacion-pasos">
        <button className="boton-secundario" onClick={onAnterior}>← Atrás</button>
        <button onClick={guardarYSeguir} disabled={ocupado || distribuidoras.length === 0}>
          {ocupado ? 'Guardando…' : 'Guardar y seguir: primera reposición →'}
        </button>
      </div>
    </>
  )
}

function NuevaDistribuidoraForm({ onCreada, primera }: { onCreada: () => void; primera: boolean }) {
  const vacia: NuevaDistribuidora = { nombre: '', email: '', telefono: '', pedidoMinimo: 0, diasEntrega: 2 }
  const [abierto, setAbierto] = useState(false)
  const [form, setForm] = useState(vacia)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function crear(e: FormEvent) {
    e.preventDefault()
    setOcupado(true)
    setError(null)
    try {
      await api.crearDistribuidora(form)
      setForm(vacia)
      setAbierto(false)
      onCreada()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setOcupado(false)
    }
  }

  // Sin ninguna distribuidora, el formulario aparece ya abierto
  if (!abierto && !primera) {
    return (
      <button type="button" className="chip-distribuidora chip-nueva" onClick={() => setAbierto(true)}>
        + Añadir distribuidora
      </button>
    )
  }

  return (
    <form className="formulario tarjeta-nueva" onSubmit={crear}>
      <label>
        Nombre *
        <input required maxLength={120} value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} placeholder="Distribuciones del Sur" autoFocus />
      </label>
      <div className="fila-2">
        <label>
          Email de pedidos
          <input type="email" maxLength={160} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        </label>
        <label>
          Teléfono
          <input maxLength={30} value={form.telefono} onChange={(e) => setForm({ ...form, telefono: e.target.value })} />
        </label>
      </div>
      <div className="fila-2">
        <label>
          Pedido mínimo (€)
          <input type="number" inputMode="decimal" min={0} step="0.01" value={form.pedidoMinimo} onChange={(e) => setForm({ ...form, pedidoMinimo: Number(e.target.value) })} />
        </label>
        <label>
          Tarda en entregar (días)
          <input type="number" inputMode="numeric" min={0} max={60} value={form.diasEntrega} onChange={(e) => setForm({ ...form, diasEntrega: Number(e.target.value) })} />
        </label>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="acciones">
        {!primera && <button type="button" className="boton-secundario" onClick={() => setAbierto(false)}>Cancelar</button>}
        <button type="submit" disabled={ocupado || !form.nombre.trim()}>Guardar distribuidora</button>
      </div>
    </form>
  )
}
