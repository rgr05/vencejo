import { useEffect, useId, useState, type FormEvent } from 'react'
import { api, type Distribuidora, type Producto, type ProductoForm } from '../api'
import EscanerModal from '../escaner/EscanerModal'
import EtiquetaEan13 from '../escaner/EtiquetaEan13'
import { esEan13 } from '../escaner/lector'
import Modal from './Modal'
import { avisar } from './avisar'

interface Props {
  producto: Producto | null // null = alta de un producto nuevo
  codigoInicial?: string // al dar de alta desde el escáner, el código ya viene puesto
  onCerrar: () => void
  onGuardado: () => void
}

const vacio: ProductoForm = {
  sku: '', nombre: '', categoria: '', unidad: 'ud',
  stockInicial: 0, stockMinimo: 0, stockObjetivo: 0, distribuidoraPreferidaId: null, codigoBarras: '',
}

export default function ProductoModal({ producto, codigoInicial, onCerrar, onGuardado }: Props) {
  const [form, setForm] = useState<ProductoForm>(
    producto
      ? { ...producto, categoria: producto.categoria ?? '', stockInicial: 0, codigoBarras: producto.codigoBarras ?? '' }
      : { ...vacio, codigoBarras: codigoInicial ?? '' },
  )
  const [escaneando, setEscaneando] = useState(false)
  const idCodigo = useId()
  const [distribuidoras, setDistribuidoras] = useState<Distribuidora[]>([])
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    api.distribuidoras().then(setDistribuidoras).catch(() => setDistribuidoras([]))
  }, [])

  const cambiar = <K extends keyof ProductoForm>(campo: K, valor: ProductoForm[K]) =>
    setForm((f) => ({ ...f, [campo]: valor }))

  async function guardar(e: FormEvent) {
    e.preventDefault()
    setError(null)
    if (form.stockObjetivo < form.stockMinimo) {
      setError('El stock objetivo no puede ser menor que el mínimo.')
      return
    }
    setGuardando(true)
    try {
      if (producto) {
        await api.editarProducto(producto.id, form)
        // El código tiene su propia ruta: solo se envía si ha cambiado
        if (form.codigoBarras.trim() !== (producto.codigoBarras ?? '')) {
          await api.asignarCodigoBarras(producto.id, form.codigoBarras.trim() || null)
        }
      } else {
        await api.crearProducto({ ...form, codigoBarras: form.codigoBarras.trim() })
      }
      // Confirmación breve: el cambio también se ve en la lista, así que puede cerrarse sola
      avisar(producto ? `Guardado: ${form.nombre}` : `Añadido: ${form.nombre}`)
      onGuardado()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal titulo={producto ? `Editar ${producto.nombre}` : 'Nuevo producto'} onCerrar={onCerrar}>
      <form className="formulario" onSubmit={guardar}>
        <div className="fila-2">
          <label>
            SKU
            <input value={form.sku} onChange={(e) => cambiar('sku', e.target.value)} required
              disabled={producto !== null} placeholder="TOR-440" />
          </label>
          <label>
            Unidad
            <input value={form.unidad} onChange={(e) => cambiar('unidad', e.target.value)} required placeholder="ud, caja, rollo..." />
          </label>
        </div>
        <label>
          Nombre
          <input value={form.nombre} onChange={(e) => cambiar('nombre', e.target.value)} required maxLength={160} />
        </label>
        <div className="formulario-campo">
          <label htmlFor={idCodigo}>Código de barras (opcional)</label>
          <div className="campo-con-boton">
            <input id={idCodigo} value={form.codigoBarras} onChange={(e) => cambiar('codigoBarras', e.target.value)}
              maxLength={32} autoComplete="off" spellCheck={false} placeholder="El de la etiqueta del producto" />
            <button type="button" className="boton-secundario" onClick={() => setEscaneando(true)}>Escanear</button>
          </div>
        </div>
        {producto && esEan13(producto.codigoBarras) && producto.codigoBarras === form.codigoBarras && (
          <EtiquetaEan13 codigo={producto.codigoBarras} nombre={producto.nombre} />
        )}
        <div className="fila-2">
          <label>
            Categoría
            <input value={form.categoria} onChange={(e) => cambiar('categoria', e.target.value)} placeholder="Tornillería" />
          </label>
          <label>
            Distribuidora preferida
            <select value={form.distribuidoraPreferidaId ?? ''}
              onChange={(e) => cambiar('distribuidoraPreferidaId', e.target.value ? Number(e.target.value) : null)}>
              <option value="">Sin preferencia</option>
              {distribuidoras.map((d) => <option key={d.id} value={d.id}>{d.nombre}</option>)}
            </select>
          </label>
        </div>
        <div className="fila-3">
          {!producto && (
            <label>
              Stock inicial
              <input type="number" inputMode="numeric" min={0} value={form.stockInicial}
                onChange={(e) => cambiar('stockInicial', Number(e.target.value))} />
            </label>
          )}
          <label>
            Mínimo (aviso)
            <input type="number" inputMode="numeric" min={0} value={form.stockMinimo}
              onChange={(e) => cambiar('stockMinimo', Number(e.target.value))} />
          </label>
          <label>
            Objetivo (reponer hasta)
            <input type="number" inputMode="numeric" min={0} value={form.stockObjetivo}
              onChange={(e) => cambiar('stockObjetivo', Number(e.target.value))} />
          </label>
        </div>
        {producto && <p className="nota">El stock actual no se edita aquí: regístralo como un movimiento para que quede en el historial.</p>}
        {error && <p className="error">{error}</p>}
        <div className="acciones">
          <button type="button" className="boton-secundario" onClick={onCerrar}>Cancelar</button>
          <button type="submit" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button>
        </div>
      </form>
      {escaneando && (
        <EscanerModal titulo="Escanear el código del producto" onCerrar={() => setEscaneando(false)}
          onCodigo={(c) => cambiar('codigoBarras', c)} />
      )}
    </Modal>
  )
}
