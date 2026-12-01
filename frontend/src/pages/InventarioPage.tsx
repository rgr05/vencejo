import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api, type EstadoStock, type Producto } from '../api'
import EstadoBadge from '../components/EstadoBadge'
import Modal from '../components/Modal'
import MovimientoForm from '../components/MovimientoForm'
import ProductoModal from '../components/ProductoModal'
import EscanerModal from '../escaner/EscanerModal'

export default function InventarioPage() {
  const [params, setParams] = useSearchParams()
  const estado = (params.get('estado') ?? '') as EstadoStock | ''
  const [texto, setTexto] = useState('')
  const [productos, setProductos] = useState<Producto[]>([])
  const [error, setError] = useState<string | null>(null)
  const [editando, setEditando] = useState<Producto | 'nuevo' | null>(null)
  const [moviendo, setMoviendo] = useState<Producto | null>(null)
  const [escaneando, setEscaneando] = useState(false)

  const cargar = useCallback(() => {
    api.productos({ q: texto, estado }).then(setProductos).catch((e: Error) => setError(e.message))
  }, [texto, estado])

  useEffect(() => {
    const espera = setTimeout(cargar, 200) // espera a que el usuario deje de escribir
    return () => clearTimeout(espera)
  }, [cargar])

  function cambiarEstado(valor: string) {
    if (valor) setParams({ estado: valor })
    else setParams({})
  }

  return (
    <>
      <div className="titulo-pagina">
        <h1>Inventario</h1>
        <button onClick={() => setEditando('nuevo')}>Nuevo producto</button>
      </div>

      <div className="filtros">
        <input type="search" placeholder="Buscar por nombre, SKU o código…" aria-label="Buscar productos"
          value={texto} onChange={(e) => setTexto(e.target.value)} />
        <button type="button" className="boton-secundario" onClick={() => setEscaneando(true)}>Escanear</button>
        <select value={estado} onChange={(e) => cambiarEstado(e.target.value)} aria-label="Filtrar por estado">
          <option value="">Todos los estados</option>
          <option value="OK">OK</option>
          <option value="BAJO">Stock bajo</option>
          <option value="AGOTADO">Agotado</option>
        </select>
        <span className="secundario">{productos.length} productos</span>
      </div>

      {error && <p className="error">{error}</p>}

      <div className="tarjeta sin-relleno">
        <table className="tabla-movil">
          <thead>
            <tr>
              <th>SKU</th><th>Producto</th><th>Categoría</th>
              <th className="num">Stock</th><th className="num">Mínimo</th><th className="num">Objetivo</th>
              <th>Estado</th><th></th>
            </tr>
          </thead>
          <tbody>
            {productos.map((p) => (
              <tr key={p.id} className={p.estado !== 'OK' ? `fila-${p.estado.toLowerCase()}` : ''}>
                <td className="mono" data-l="Código">
                  <span>{p.sku}{p.codigoBarras && <span className="secundario bloque">{p.codigoBarras}</span>}</span>
                </td>
                <td className="celda-titulo">{p.nombre}</td>
                <td className="secundario" data-l="Categoría">{p.categoria}</td>
                <td className="num" data-l="Stock"><span><strong>{p.stockActual}</strong> <span className="secundario">{p.unidad}</span></span></td>
                <td className="num" data-l="Mínimo">{p.stockMinimo}</td>
                <td className="num" data-l="Objetivo">{p.stockObjetivo}</td>
                <td data-l="Estado"><EstadoBadge estado={p.estado} /></td>
                <td className="acciones-fila">
                  <button className="boton-secundario" onClick={() => setMoviendo(p)}>Movimiento</button>
                  <button className="boton-secundario" onClick={() => setEditando(p)}>Editar</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {editando && (
        <ProductoModal
          producto={editando === 'nuevo' ? null : editando}
          onCerrar={() => setEditando(null)}
          onGuardado={() => { setEditando(null); cargar() }}
        />
      )}

      {escaneando && (
        <EscanerModal titulo="Buscar por código de barras" onCerrar={() => setEscaneando(false)}
          onCodigo={(c) => setTexto(c)} />
      )}

      {moviendo && (
        <Modal titulo={`Movimiento · ${moviendo.nombre}`} onCerrar={() => setMoviendo(null)}>
          <MovimientoForm productos={productos} productoFijo={moviendo}
            onRegistrado={() => { setMoviendo(null); cargar() }} />
        </Modal>
      )}
    </>
  )
}
