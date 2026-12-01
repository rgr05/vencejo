import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react'
import { api, type Producto, type ResultadoImportacion } from '../../api'
import { useTienda } from '../../tienda'

interface Props {
  onAnterior: () => void
  onSiguiente: () => void
}

// Filas de ejemplo de la plantilla según el tipo de negocio, para que se entienda a la primera.
const EJEMPLOS: Record<string, string[]> = {
  'Alimentación / ultramarinos': [
    'ACE-1L;Aceite de oliva virgen extra 1 l;Aceites;ud;8;4;12;Distribuciones del Sur;6,90;6',
    'ARR-1K;Arroz redondo 1 kg;Legumbres y arroz;ud;20;6;24;Distribuciones del Sur;1,10;10',
    ';Leche entera 1 l;Lácteos;brik;12;6;24;Lácteos Vega;0,85;6',
  ],
  default: [
    'TOR-440;Tornillo madera 4x40 (caja 100);Tornillería;caja;3;5;15;Suministros Norte;4,20;6',
    ';Cinta aislante negra;Electricidad;rollo;12;5;20;Electro Sur;0,90;10',
    'MAR-500;Martillo carpintero 500 g;Herramientas;ud;4;2;6;;;',
  ],
}
const CABECERA = 'codigo;nombre;categoria;unidad;stock;minimo;objetivo;distribuidora;precio_compra;lote'

/** Paso 2: cargar productos importando un CSV de Excel, pegando celdas o uno a uno. */
export default function PasoProductos({ onAnterior, onSiguiente }: Props) {
  const { tienda, recargar } = useTienda()
  const [modo, setModo] = useState<'importar' | 'manual'>('importar')
  const [productos, setProductos] = useState<Producto[]>([])
  const [error, setError] = useState<string | null>(null)

  const cargarProductos = useCallback(() => {
    api.productos().then(setProductos).catch((e: Error) => setError(e.message))
  }, [])
  useEffect(cargarProductos, [cargarProductos])

  const alImportar = () => {
    cargarProductos()
    recargar()
  }

  function descargarPlantilla() {
    const ejemplos = EJEMPLOS[tienda?.datos.tipoNegocio ?? ''] ?? EJEMPLOS.default
    // \uFEFF (BOM) hace que Excel abra bien las tildes; «;» es el separador de Excel en español
    const csv = '\uFEFF' + [CABECERA, ...ejemplos].join('\r\n') + '\r\n'
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'vencejo-plantilla-productos.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <>
      <h2>¿Qué vendes?</h2>
      <p className="secundario">
        Si ya tienes tus productos en un Excel, impórtalos de golpe. Si no, añádelos uno a uno: con los 20 o 30 que más
        vendes es suficiente para empezar.
      </p>

      <div className="pestanas" role="tablist">
        <button role="tab" aria-selected={modo === 'importar'} className={`pestana ${modo === 'importar' ? 'activa' : ''}`} onClick={() => setModo('importar')}>
          Importar desde Excel o CSV
        </button>
        <button role="tab" aria-selected={modo === 'manual'} className={`pestana ${modo === 'manual' ? 'activa' : ''}`} onClick={() => setModo('manual')}>
          Añadir uno a uno
        </button>
      </div>

      {modo === 'importar'
        ? <Importador onImportado={alImportar} onPlantilla={descargarPlantilla} />
        : <AltaRapida onCreado={alImportar} />}

      {error && <p className="error">{error}</p>}

      <div className="resumen-productos">
        <strong>{productos.length === 0 ? 'Aún no tienes productos' : `Tienes ${productos.length} productos`}</strong>
        {productos.length > 0 && (
          <span className="secundario">
            {' '}· entre ellos: {productos.slice(0, 4).map((p) => p.nombre).join(', ')}
          </span>
        )}
      </div>

      <div className="acciones navegacion-pasos">
        <button className="boton-secundario" onClick={onAnterior}>← Atrás</button>
        <button onClick={onSiguiente} disabled={productos.length === 0}>Seguir: mínimos →</button>
      </div>
    </>
  )
}

function Importador({ onImportado, onPlantilla }: { onImportado: () => void; onPlantilla: () => void }) {
  const [texto, setTexto] = useState('')
  const [archivo, setArchivo] = useState<string | null>(null)
  const [vista, setVista] = useState<ResultadoImportacion | null>(null)
  const [hecho, setHecho] = useState<ResultadoImportacion | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function leerArchivo(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    const bytes = await file.arrayBuffer()
    // Excel guarda los CSV en UTF-8 o en "ANSI" (windows-1252) según la versión: probamos los dos.
    let contenido: string
    try {
      contenido = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    } catch {
      contenido = new TextDecoder('windows-1252').decode(bytes)
    }
    setArchivo(file.name)
    setTexto(contenido)
    await revisar(contenido)
  }

  async function revisar(csv = texto) {
    // El servidor rechaza peticiones de más de 64 KB: avisamos antes con un mensaje que se entienda
    if (new Blob([csv]).size > 64 * 1024) {
      setVista(null)
      setError('El archivo es demasiado grande para importarlo de una vez. Divídelo en varios de unos 500 productos.')
      return
    }
    setOcupado(true)
    setError(null)
    setHecho(null)
    try {
      setVista(await api.importarProductos(csv, false))
    } catch (err) {
      setVista(null)
      setError((err as Error).message)
    } finally {
      setOcupado(false)
    }
  }

  async function importar() {
    setOcupado(true)
    setError(null)
    try {
      setHecho(await api.importarProductos(texto, true))
      setVista(null)
      setTexto('')
      setArchivo(null)
      onImportado()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setOcupado(false)
    }
  }

  return (
    <div className="importador">
      <ol className="mini-pasos">
        <li>
          <strong>Descarga la plantilla</strong> y ábrela con Excel (o usa tu propio archivo: entendemos columnas como
          «código», «nombre», «stock», «mínimo», «proveedor» o «precio»).{' '}
          <button type="button" className="boton-secundario" onClick={onPlantilla}>Descargar plantilla</button>
        </li>
        <li><strong>Rellénala</strong> con tus productos. Solo el nombre es obligatorio; el código lo ponemos nosotros si no tienes.</li>
        <li>
          <strong>Súbela</strong> guardada como CSV, o <strong>copia las celdas en Excel y pégalas</strong> aquí abajo
          (con la fila de títulos).
        </li>
      </ol>

      <label className="subir-archivo">
        <input type="file" accept=".csv,.txt,text/csv,text/plain" onChange={leerArchivo} />
        <span>{archivo ? `Archivo: ${archivo}` : 'Elegir archivo CSV…'}</span>
      </label>
      <textarea
        className="pegar-csv"
        rows={6}
        value={texto}
        onChange={(e) => { setTexto(e.target.value); setVista(null) }}
        placeholder={'nombre;stock;minimo\nAceite de oliva 1 l;8;4\nArroz redondo 1 kg;20;6'}
        aria-label="Pega aquí tus productos"
        spellCheck={false}
      />
      <div className="acciones">
        <button type="button" className="boton-secundario" onClick={() => revisar()} disabled={ocupado || !texto.trim()}>
          {ocupado && !vista ? 'Revisando…' : 'Revisar antes de importar'}
        </button>
      </div>

      {error && <p className="error">{error}</p>}

      {hecho && (
        <p className="exito">
          ✓ {hecho.creados} productos importados.
          {hecho.distribuidorasNuevas.length > 0 && ` También hemos creado las distribuidoras ${hecho.distribuidorasNuevas.join(', ')}.`}
          {hecho.conErrores > 0 && ` ${hecho.conErrores} filas con errores se han saltado.`}
        </p>
      )}

      {vista && (
        <div className="vista-previa">
          <p>
            <strong>{vista.validas} productos listos</strong>
            {vista.conErrores > 0 && <span className="aviso-minimo"> · {vista.conErrores} con errores (no se importarán)</span>}
            <br />
            <span className="secundario">
              Columnas reconocidas: {vista.columnasReconocidas.join(', ')}
              {vista.columnasIgnoradas.length > 0 && ` · ignoradas: ${vista.columnasIgnoradas.join(', ')}`}
            </span>
          </p>
          <div className="tabla-scroll">
            <table>
              <thead>
                <tr>
                  <th>Fila</th><th>Código</th><th>Nombre</th><th className="num">Stock</th>
                  <th className="num">Mín.</th><th className="num">Obj.</th><th>Distribuidora</th>
                </tr>
              </thead>
              <tbody>
                {vista.filas.slice(0, 50).map((f) => (
                  <tr key={f.linea} className={f.errores.length ? 'fila-agotado' : undefined}>
                    <td className="secundario">{f.linea}</td>
                    <td className="mono">{f.sku}</td>
                    <td>
                      {f.nombre ?? <em className="secundario">sin nombre</em>}
                      {f.errores.map((er) => <div key={er} className="error-fila">{er}</div>)}
                    </td>
                    <td className="num">{f.stock} {f.unidad}</td>
                    <td className="num">{f.minimo ?? '—'}</td>
                    <td className="num">{f.objetivo ?? '—'}</td>
                    <td>{f.distribuidora ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {vista.filas.length > 50 && <p className="nota">Y {vista.filas.length - 50} filas más.</p>}
          <div className="acciones">
            <button onClick={importar} disabled={ocupado || vista.validas === 0}>
              {ocupado ? 'Importando…' : `Importar ${vista.validas} productos`}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

/** Para quien no tiene Excel: nombre, unidad y cuántos tiene. Reutiliza la importación (una fila). */
function AltaRapida({ onCreado }: { onCreado: () => void }) {
  const vacio = { nombre: '', codigo: '', unidad: 'ud', stock: '' }
  const [form, setForm] = useState(vacio)
  const [ocupado, setOcupado] = useState(false)
  const [mensaje, setMensaje] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const comillas = (s: string) => `"${s.replace(/"/g, '""')}"`

  async function crear(e: FormEvent) {
    e.preventDefault()
    setOcupado(true)
    setError(null)
    try {
      const csv = `codigo;nombre;unidad;stock\n${[form.codigo, form.nombre, form.unidad, form.stock || '0'].map(comillas).join(';')}`
      const r = await api.importarProductos(csv, true)
      const fila = r.filas[0]
      if (r.creados === 0) throw new Error(fila?.errores.join('. ') || 'No se pudo crear')
      setMensaje(`✓ «${fila.nombre}» añadido (código ${fila.sku}).`)
      setForm(vacio)
      onCreado()
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setOcupado(false)
    }
  }

  return (
    <form className="formulario alta-rapida" onSubmit={crear}>
      <div className="fila-alta">
        <label className="crece">
          Nombre del producto *
          <input required maxLength={160} value={form.nombre} onChange={(e) => setForm({ ...form, nombre: e.target.value })} placeholder="Bombilla LED E27 9 W" />
        </label>
        <label>
          Código (opcional)
          <input maxLength={40} value={form.codigo} onChange={(e) => setForm({ ...form, codigo: e.target.value })} />
        </label>
        <label>
          Unidad
          <select value={form.unidad} onChange={(e) => setForm({ ...form, unidad: e.target.value })}>
            {['ud', 'caja', 'bolsa', 'pack', 'rollo', 'kg', 'l', 'm'].map((u) => <option key={u}>{u}</option>)}
          </select>
        </label>
        <label>
          ¿Cuántos tienes?
          <input type="number" min={0} value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} placeholder="0" />
        </label>
        <button type="submit" disabled={ocupado || !form.nombre.trim()}>Añadir</button>
      </div>
      {mensaje && <p className="exito">{mensaje}</p>}
      {error && <p className="error">{error}</p>}
    </form>
  )
}
