import { useId, useState, type ChangeEvent, type CSSProperties } from 'react'
import { Camera } from 'lucide-react'
import { interpretarAlbaran, leerTextoDeFoto, lineasACsv, MAX_BYTES_IMAGEN, TIPOS_IMAGEN, type LineaAlbaran } from '../../albaran'

/**
 * Importar productos haciendo una foto a un albarán.
 * 1) Foto  2) El navegador lee el texto (la imagen no sale del dispositivo)  3) El cliente revisa y corrige
 * 4) Se pasa al importador normal, que vuelve a comprobarlo todo antes de guardar.
 */
export default function FotoAlbaran({ onListo }: { onListo: (csv: string) => void }) {
  const idFoto = useId()
  const [progreso, setProgreso] = useState<{ porcentaje: number; fase: string } | null>(null)
  const [lineas, setLineas] = useState<LineaAlbaran[] | null>(null)
  const [distribuidora, setDistribuidora] = useState('')
  const [vistaPrevia, setVistaPrevia] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function leer(e: ChangeEvent<HTMLInputElement>) {
    const foto = e.target.files?.[0]
    e.target.value = '' // permite elegir la misma foto otra vez
    if (!foto) return
    setError(null)
    setLineas(null)
    if (vistaPrevia) URL.revokeObjectURL(vistaPrevia)
    setVistaPrevia(TIPOS_IMAGEN.includes(foto.type) && foto.size <= MAX_BYTES_IMAGEN ? URL.createObjectURL(foto) : null)
    try {
      const texto = await leerTextoDeFoto(foto, (porcentaje, fase) => setProgreso({ porcentaje, fase }))
      const leidas = interpretarAlbaran(texto)
      if (leidas.length === 0) {
        setError('No hemos encontrado productos en la foto. Prueba con más luz, el albarán plano y la cámara recta, o usa otra forma de añadirlos.')
      }
      setLineas(leidas)
    } catch (err) {
      setError((err as Error).message || 'No se ha podido leer la foto')
    } finally {
      setProgreso(null)
    }
  }

  const cambiar = (i: number, campo: keyof LineaAlbaran, valor: string | boolean) =>
    setLineas((ls) => ls && ls.map((l, j) => (j === i ? { ...l, [campo]: valor, ...(campo !== 'incluir' ? { dudosa: false } : {}) } : l)))

  const incluidas = lineas?.filter((l) => l.incluir && l.nombre.trim()).length ?? 0
  const dudosas = lineas?.filter((l) => l.incluir && l.dudosa).length ?? 0

  return (
    <div className="foto-albaran">
      <ol className="mini-pasos">
        <li>Pon el albarán <strong>plano y con buena luz</strong>, y haz la foto <strong>recta</strong>, que se vean bien las filas.</li>
        <li>Revisa lo que hemos leído y <strong>corrige lo que haga falta</strong> antes de guardar.</li>
      </ol>
      <p className="nota nota-privacidad">
        La foto se lee en tu propio móvil u ordenador: no se envía a ningún sitio. La primera vez tarda un poco más
        porque descarga el lector (unos 6 MB).
      </p>

      <label htmlFor={idFoto} className={`boton-grande ${progreso ? 'deshabilitado' : ''}`}>
        <Camera aria-hidden="true" size={22} /> {lineas ? 'Hacer otra foto' : 'Hacer foto o elegir imagen'}
      </label>
      <input id={idFoto} className="solo-lectores" type="file" accept={TIPOS_IMAGEN.join(',')} capture="environment"
        onChange={leer} disabled={!!progreso} />

      {progreso && vistaPrevia && (
        // Mientras se lee, la foto se va «revelando» de arriba abajo al ritmo del progreso: el cliente ve que
        // algo está pasando con SU albarán. Es decorativa (el progreso real se anuncia en texto justo debajo).
        <div className="foto-leyendo" aria-hidden="true" style={{ '--avance': `${progreso.porcentaje}%` } as CSSProperties}>
          <img src={vistaPrevia} alt="" className="foto-velada" />
          <img src={vistaPrevia} alt="" className="foto-nitida" />
          <span className="foto-linea" />
        </div>
      )}

      <div aria-live="polite" className="estado-ocr">
        {progreso && (
          <>
            <span>{progreso.fase}… {progreso.porcentaje}%</span>
            <progress max={100} value={progreso.porcentaje} aria-label="Progreso de la lectura" />
          </>
        )}
        {lineas && !progreso && lineas.length > 0 && (
          <span>Hemos leído {lineas.length} líneas.{dudosas > 0 && ` Revisa las ${dudosas} marcadas en amarillo.`}</span>
        )}
      </div>
      {error && <p className="error" role="alert">{error}</p>}

      {lineas && lineas.length > 0 && (
        <div className="revision-albaran">
          {vistaPrevia && (
            <details className="foto-original">
              <summary>Ver la foto para comparar</summary>
              <img src={vistaPrevia} alt="Foto del albarán que has subido" />
            </details>
          )}
          <label className="campo-distribuidora">
            ¿De qué distribuidora es este albarán? (opcional)
            <input value={distribuidora} maxLength={120} onChange={(e) => setDistribuidora(e.target.value)}
              placeholder="Distribuciones del Sur" />
            <span className="secundario">Si lo pones, guardamos también el precio de compra de cada producto.</span>
          </label>

          <div className="tabla-scroll">
            <table className="tabla-albaran">
              <caption className="solo-lectores">Productos leídos del albarán. Revisa y corrige antes de guardar.</caption>
              <thead>
                <tr>
                  <th scope="col">Incluir</th>
                  <th scope="col">Producto</th>
                  <th scope="col">Código</th>
                  <th scope="col" className="num">Tienes</th>
                  <th scope="col" className="num">Precio compra</th>
                </tr>
              </thead>
              <tbody>
                {lineas.map((l, i) => (
                  <tr key={i} className={`${l.dudosa && l.incluir ? 'fila-bajo' : ''} ${!l.incluir ? 'linea-quitada' : ''}`}>
                    <td>
                      <input type="checkbox" className="check-grande" checked={l.incluir}
                        aria-label={`Incluir ${l.nombre || `línea ${i + 1}`}`} onChange={(e) => cambiar(i, 'incluir', e.target.checked)} />
                    </td>
                    <td>
                      <input value={l.nombre} maxLength={160} aria-label={`Nombre, línea ${i + 1}`}
                        onChange={(e) => cambiar(i, 'nombre', e.target.value)} />
                      {l.dudosa && l.incluir && <span className="secundario aviso-minimo">Revisa la cantidad y el precio</span>}
                    </td>
                    <td><input className="input-codigo" value={l.codigo} maxLength={40} aria-label={`Código, línea ${i + 1}`}
                      onChange={(e) => cambiar(i, 'codigo', e.target.value)} /></td>
                    <td className="num"><input className="input-cantidad" inputMode="numeric" value={l.cantidad}
                      aria-label={`Cantidad que tienes, línea ${i + 1}`} onChange={(e) => cambiar(i, 'cantidad', e.target.value)} /></td>
                    <td className="num"><input className="input-cantidad" inputMode="decimal" value={l.precio}
                      aria-label={`Precio de compra, línea ${i + 1}`} onChange={(e) => cambiar(i, 'precio', e.target.value)} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="nota">
            «Tienes» es lo que hay ahora en la tienda: lo rellenamos con la cantidad del albarán. Si ya tenías unidades,
            súmalas.
          </p>
          <div className="acciones">
            <button type="button" onClick={() => onListo(lineasACsv(lineas, distribuidora.trim()))} disabled={incluidas === 0}>
              Seguir con {incluidas} {incluidas === 1 ? 'producto' : 'productos'} →
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
