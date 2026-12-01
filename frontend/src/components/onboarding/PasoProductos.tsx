import { useCallback, useEffect, useRef, useState, type ChangeEvent, type FormEvent, type KeyboardEvent } from 'react'
import FotoAlbaran from './FotoAlbaran'
import { plantillaCsv } from '../../negocio'
import { api, type Producto, type ResultadoImportacion } from '../../api'
import { useTienda } from '../../tienda'

interface Props {
  onAnterior: () => void
  onSiguiente: () => void
}


/** Paso 2: cargar productos importando un CSV de Excel, pegando celdas o uno a uno. */
export default function PasoProductos({ onAnterior, onSiguiente }: Props) {
  const { tienda, recargar } = useTienda()
  // En el móvil lo más cómodo suele ser la foto del albarán; en el ordenador, el Excel
  const [modo, setModo] = useState<Modo>(() => (window.matchMedia('(pointer: coarse)').matches ? 'foto' : 'importar'))
  // Cuando la foto del albarán ya está revisada, pasa al importador como CSV (mismas validaciones)
  const [csvDeFoto, setCsvDeFoto] = useState<string | null>(null)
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
    const csv = plantillaCsv(tienda?.datos.tipoNegocio)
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
        Elige lo que te resulte más cómodo: tu Excel, una foto de un albarán de tu distribuidora, o a mano. Con los 20 o
        30 productos que más vendes es suficiente para empezar.
      </p>

      <Pestanas
        actual={modo}
        onCambio={setModo}
        opciones={[
          { id: 'importar', texto: 'Desde Excel' },
          { id: 'foto', texto: 'Foto del albarán' },
          { id: 'manual', texto: 'Uno a uno' },
        ]}
      />

      <div role="tabpanel" id={`panel-${modo}`} aria-labelledby={`pestana-${modo}`}>
        {modo === 'importar' && (
          <Importador key={csvDeFoto ?? 'vacio'} csvInicial={csvDeFoto} onImportado={alImportar} onPlantilla={descargarPlantilla} />
        )}
        {modo === 'foto' && <FotoAlbaran onListo={(csv) => { setCsvDeFoto(csv); setModo('importar') }} />}
        {modo === 'manual' && <AltaRapida onCreado={alImportar} />}
      </div>

      {error && <p className="error" role="alert">{error}</p>}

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
        <button onClick={onSiguiente} disabled={productos.length === 0} aria-describedby={productos.length === 0 ? 'falta-producto' : undefined}>
          Seguir: mínimos →
        </button>
      </div>
      {productos.length === 0 && <p id="falta-producto" className="nota texto-derecha">Añade al menos un producto para seguir.</p>}
    </>
  )
}

type Modo = 'importar' | 'foto' | 'manual'

/** Pestañas accesibles: se cambian con las flechas del teclado y el lector de pantalla las anuncia como tales. */
function Pestanas({ actual, onCambio, opciones }: { actual: Modo; onCambio: (m: Modo) => void; opciones: { id: Modo; texto: string }[] }) {
  function teclado(e: KeyboardEvent<HTMLDivElement>) {
    const i = opciones.findIndex((o) => o.id === actual)
    let siguiente = -1
    if (e.key === 'ArrowRight') siguiente = (i + 1) % opciones.length
    if (e.key === 'ArrowLeft') siguiente = (i - 1 + opciones.length) % opciones.length
    if (e.key === 'Home') siguiente = 0
    if (e.key === 'End') siguiente = opciones.length - 1
    if (siguiente < 0) return
    e.preventDefault()
    onCambio(opciones[siguiente].id)
    document.getElementById(`pestana-${opciones[siguiente].id}`)?.focus()
  }
  return (
    <div className="pestanas" role="tablist" aria-label="Cómo quieres añadir tus productos" onKeyDown={teclado}>
      {opciones.map((o) => (
        <button key={o.id} id={`pestana-${o.id}`} type="button" role="tab" aria-selected={actual === o.id}
          aria-controls={`panel-${o.id}`} tabIndex={actual === o.id ? 0 : -1}
          className={`pestana ${actual === o.id ? 'activa' : ''}`} onClick={() => onCambio(o.id)}>
          {o.texto}
        </button>
      ))}
    </div>
  )
}

function Importador({ onImportado, onPlantilla, csvInicial }: { onImportado: () => void; onPlantilla: () => void; csvInicial: string | null }) {
  const [texto, setTexto] = useState(csvInicial ?? '')
  const [archivo, setArchivo] = useState<string | null>(null)
  const [vista, setVista] = useState<ResultadoImportacion | null>(null)
  const [hecho, setHecho] = useState<ResultadoImportacion | null>(null)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Si viene de la foto del albarán, enseñamos ya la vista previa
  const revisado = useRef(false)
  useEffect(() => {
    if (csvInicial && !revisado.current) {
      revisado.current = true
      revisar(csvInicial)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [csvInicial])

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
        <input type="file" accept=".csv,.txt,text/csv,text/plain" onChange={leerArchivo} aria-label="Elegir archivo CSV guardado desde Excel" />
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

      {error && <p className="error" role="alert">{error}</p>}

      {hecho && (
        <p className="exito" role="status">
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
                  <th scope="col">Fila</th><th scope="col">Código</th><th scope="col">Nombre</th><th scope="col" className="num">Stock</th>
                  <th scope="col" className="num">Mín.</th><th scope="col" className="num">Obj.</th><th scope="col">Distribuidora</th>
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
          <input type="number" inputMode="numeric" min={0} value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} placeholder="0" />
        </label>
        <button type="submit" disabled={ocupado || !form.nombre.trim()}>Añadir</button>
      </div>
      {mensaje && <p className="exito" role="status">{mensaje}</p>}
      {error && <p className="error" role="alert">{error}</p>}
    </form>
  )
}
