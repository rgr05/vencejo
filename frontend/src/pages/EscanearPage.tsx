import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, type Producto } from '../api'
import EstadoBadge from '../components/EstadoBadge'
import ProductoModal from '../components/ProductoModal'
import EscanerCamara from '../escaner/EscanerCamara'
import { avisarLectura } from '../escaner/lector'

// Pantalla pensada para el móvil y para usar con una mano detrás del mostrador:
// 1. Elige qué haces (vender, recibir mercancía o consultar). Se recuerda para la próxima vez.
// 2. Escanea. Si escaneas el mismo producto otra vez, suma una unidad (como en la caja del súper).
// 3. Confirma con un botón grande. La cámara sigue encendida para el siguiente.

type Modo = 'SALIDA' | 'ENTRADA' | 'CONSULTA'

const MODOS: { modo: Modo; nombre: string; detalle: string }[] = [
  { modo: 'SALIDA', nombre: 'Vender', detalle: 'resta del stock' },
  { modo: 'ENTRADA', nombre: 'Recibir', detalle: 'suma al stock' },
  { modo: 'CONSULTA', nombre: 'Consultar', detalle: 'solo mirar' },
]

const CLAVE_MODO = 'vencejo.escaner.modo'

function modoGuardado(): Modo {
  try {
    const m = localStorage.getItem(CLAVE_MODO)
    if (m === 'SALIDA' || m === 'ENTRADA' || m === 'CONSULTA') return m
  } catch { /* navegación privada: usamos el valor por defecto */ }
  return 'SALIDA'
}

type Actual =
  | { tipo: 'producto'; producto: Producto; cantidad: number }
  | { tipo: 'desconocido'; codigo: string }
  | null

interface Hecho { id: number; texto: string }

export default function EscanearPage() {
  const [modo, setModo] = useState<Modo>(modoGuardado)
  const [actual, setActual] = useState<Actual>(null)
  const [buscando, setBuscando] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [mensaje, setMensaje] = useState<{ texto: string; aviso: boolean } | null>(null)
  const [hechos, setHechos] = useState<Hecho[]>([])
  const [asignando, setAsignando] = useState(false)
  const [creando, setCreando] = useState<string | null>(null)
  const ultimaPeticion = useRef(0)
  const actualRef = useRef<Actual>(null)
  actualRef.current = actual

  function cambiarModo(m: Modo) {
    setModo(m)
    setMensaje(null)
    try { localStorage.setItem(CLAVE_MODO, m) } catch { /* no pasa nada si no se puede recordar */ }
  }

  async function alLeer(codigo: string) {
    const previo = actualRef.current
    // Mismo producto otra vez: una unidad más, sin volver a preguntar al servidor
    if (previo?.tipo === 'producto' && previo.producto.codigoBarras === codigo && modo !== 'CONSULTA') {
      setActual({ ...previo, cantidad: Math.min(previo.cantidad + 1, 9999) })
      setMensaje({ texto: `${previo.cantidad + 1} × ${previo.producto.nombre}`, aviso: false })
      return
    }
    const id = ++ultimaPeticion.current
    setBuscando(true)
    setError(null)
    setMensaje(null)
    setAsignando(false)
    try {
      const producto = await api.productoPorCodigo(codigo)
      if (id !== ultimaPeticion.current) return // llegó otra lectura más nueva mientras tanto
      if (producto) {
        setActual({ tipo: 'producto', producto, cantidad: 1 })
      } else {
        avisarLectura(false)
        setActual({ tipo: 'desconocido', codigo })
      }
    } catch (e) {
      if (id === ultimaPeticion.current) setError((e as Error).message)
    } finally {
      if (id === ultimaPeticion.current) setBuscando(false)
    }
  }

  async function confirmar() {
    if (actual?.tipo !== 'producto' || modo === 'CONSULTA') return
    const { producto, cantidad } = actual
    setGuardando(true)
    setError(null)
    try {
      await api.registrarMovimiento({
        productoId: producto.id, tipo: modo, cantidad,
        motivo: modo === 'SALIDA' ? 'Venta (escáner)' : 'Recepción de mercancía (escáner)',
      })
      // Volvemos a leer el producto para enseñar el stock real (por si otra persona vendió a la vez)
      const nuevo = producto.codigoBarras ? await api.productoPorCodigo(producto.codigoBarras) : null
      const quedan = nuevo?.stockActual ?? producto.stockActual + (modo === 'SALIDA' ? -cantidad : cantidad)
      const verbo = modo === 'SALIDA' ? 'Vendido' : 'Recibido'
      const bajo = nuevo && nuevo.estado !== 'OK'
      setMensaje({
        texto: `${verbo}: ${cantidad} × ${producto.nombre}. Quedan ${quedan} ${producto.unidad}.`
          + (bajo ? ' Queda poco: aparecerá en los avisos y el agente propondrá reponerlo.' : ''),
        aviso: Boolean(bajo),
      })
      setHechos((h) => [{ id: Date.now(), texto: `${verbo} ${cantidad} × ${producto.nombre}` }, ...h].slice(0, 5))
      setActual(null)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setGuardando(false)
    }
  }

  const producto = actual?.tipo === 'producto' ? actual.producto : null
  const cantidad = actual?.tipo === 'producto' ? actual.cantidad : 1
  const faltaStock = producto && modo === 'SALIDA' && cantidad > producto.stockActual

  function cambiarCantidad(n: number) {
    if (actual?.tipo !== 'producto' || !Number.isFinite(n)) return
    setActual({ ...actual, cantidad: Math.max(1, Math.min(Math.trunc(n), 9999)) })
  }

  return (
    <div className="escanear">
      <h1 className="solo-lectores">Escanear</h1>

      <div className="escanear-modos" role="group" aria-label="¿Qué quieres hacer?">
        {MODOS.map((m) => (
          <button key={m.modo} type="button" aria-pressed={modo === m.modo} onClick={() => cambiarModo(m.modo)}>
            {m.nombre}<small>{m.detalle}</small>
          </button>
        ))}
      </div>

      <EscanerCamara onCodigo={(c) => void alLeer(c)}
        indicacion={modo === 'SALIDA' ? 'Escanea lo que vendes' : modo === 'ENTRADA' ? 'Escanea lo que ha llegado' : 'Escanea un producto para ver su stock'}>

        <div role="status" aria-live="polite" className="escanear-avisos">
          {buscando && <p className="secundario">Buscando…</p>}
          {mensaje && <p className={`confirmacion${mensaje.aviso ? ' aviso' : ''}`}>{mensaje.texto}</p>}
        </div>
        {error && <p className="error" role="alert">{error}</p>}

        {producto && (
          <section className="ficha" aria-label={`Producto escaneado: ${producto.nombre}`}>
            <h2>{producto.nombre}</h2>
            <div className="ficha-stock">
              <strong>{producto.stockActual}</strong> <span>{producto.unidad} en tienda</span>
              <EstadoBadge estado={producto.estado} />
            </div>
            <p className="secundario" style={{ margin: 0 }}>
              Mínimo {producto.stockMinimo} · objetivo {producto.stockObjetivo} · <span className="ficha-codigo">{producto.codigoBarras}</span>
            </p>

            {modo === 'CONSULTA' ? (
              <div className="ficha-acciones">
                <button type="button" className="boton-medio" onClick={() => cambiarModo('SALIDA')}>Vender este</button>
                <button type="button" className="boton-medio boton-secundario" onClick={() => cambiarModo('ENTRADA')}>Recibir este</button>
              </div>
            ) : (
              <>
                <div className="selector-cantidad" role="group" aria-label="Cantidad">
                  <button type="button" aria-label="Una menos" onClick={() => cambiarCantidad(cantidad - 1)} disabled={cantidad <= 1}>−</button>
                  <input type="number" inputMode="numeric" min={1} max={9999} value={cantidad} aria-label="Cantidad"
                    onChange={(e) => cambiarCantidad(Number(e.target.value))} />
                  <button type="button" aria-label="Una más" onClick={() => cambiarCantidad(cantidad + 1)}>+</button>
                </div>
                {faltaStock && <p className="error">Solo quedan {producto.stockActual} {producto.unidad}. Si es un error de recuento, corrígelo en Movimientos con un ajuste.</p>}
                <div className="ficha-acciones">
                  <button type="button" className="boton-grande" onClick={() => void confirmar()} disabled={guardando || Boolean(faltaStock)}>
                    {guardando ? 'Guardando…' : `${modo === 'SALIDA' ? 'Vender' : 'Añadir'} ${cantidad} ${producto.unidad}`}
                  </button>
                  <button type="button" className="boton-secundario boton-medio" onClick={() => setActual(null)}>Cancelar</button>
                </div>
              </>
            )}
          </section>
        )}

        {actual?.tipo === 'desconocido' && (
          <section className="ficha ficha-nuevo" aria-label="Código desconocido">
            <h2>Este código aún no está en tu inventario</h2>
            <p className="ficha-codigo" style={{ margin: 0 }}>{actual.codigo}</p>
            {!asignando ? (
              <div className="ficha-acciones">
                <button type="button" className="boton-medio" onClick={() => setAsignando(true)}>Es un producto que ya tengo</button>
                <button type="button" className="boton-medio boton-secundario" onClick={() => setCreando(actual.codigo)}>Crear producto nuevo</button>
              </div>
            ) : (
              <AsignarCodigo codigo={actual.codigo} onCancelar={() => setAsignando(false)}
                onAsignado={(p) => {
                  setAsignando(false)
                  setActual({ tipo: 'producto', producto: p, cantidad: 1 })
                  setMensaje({ texto: `Listo: a partir de ahora este código es «${p.nombre}».`, aviso: false })
                }} />
            )}
          </section>
        )}
      </EscanerCamara>

      {hechos.length > 0 && (
        <section className="tarjeta">
          <h2>Hecho en esta sesión</h2>
          <ul className="historial-escaneos">
            {hechos.map((h) => <li key={h.id}>{h.texto}</li>)}
          </ul>
          <p className="nota"><Link to="/movimientos">Ver todos los movimientos</Link></p>
        </section>
      )}

      {creando && (
        <ProductoModal producto={null} codigoInicial={creando} onCerrar={() => setCreando(null)}
          onGuardado={() => {
            const codigo = creando
            setCreando(null)
            setActual(null)
            void alLeer(codigo)
          }} />
      )}
    </div>
  )
}

/** Lista para elegir a qué producto pertenece un código nuevo. Primero, los que aún no tienen código. */
function AsignarCodigo({ codigo, onAsignado, onCancelar }: {
  codigo: string
  onAsignado: (p: Producto) => void
  onCancelar: () => void
}) {
  const [productos, setProductos] = useState<Producto[] | null>(null)
  const [filtro, setFiltro] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    api.productos().then(setProductos).catch((e: Error) => setError(e.message))
  }, [])

  const texto = filtro.trim().toLowerCase()
  const visibles = (productos ?? [])
    .filter((p) => !texto || p.nombre.toLowerCase().includes(texto) || p.sku.toLowerCase().includes(texto))
    .sort((a, b) => Number(Boolean(a.codigoBarras)) - Number(Boolean(b.codigoBarras)))
    .slice(0, 50)

  async function elegir(p: Producto) {
    setGuardando(true)
    setError(null)
    try {
      onAsignado(await api.asignarCodigoBarras(p.id, codigo))
    } catch (e) {
      setError((e as Error).message)
      setGuardando(false)
    }
  }

  return (
    <div className="formulario">
      <label>
        ¿Qué producto es?
        <input type="search" value={filtro} onChange={(e) => setFiltro(e.target.value)} placeholder="Escribe parte del nombre" autoFocus />
      </label>
      {productos === null && !error && <p className="cargando">Cargando productos…</p>}
      {productos && (
        <ul className="lista-asignar">
          {visibles.map((p) => (
            <li key={p.id}>
              <button type="button" disabled={guardando} onClick={() => void elegir(p)}>
                <span>{p.nombre}</span>
                <span className="secundario">{p.codigoBarras ? 'cambiar su código' : p.sku}</span>
              </button>
            </li>
          ))}
          {visibles.length === 0 && <li className="vacio" style={{ padding: 12 }}>Ningún producto coincide.</li>}
        </ul>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="acciones">
        <button type="button" className="boton-secundario boton-medio" onClick={onCancelar}>Volver</button>
      </div>
    </div>
  )
}
