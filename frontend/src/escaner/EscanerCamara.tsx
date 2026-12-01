import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { avisarLectura, CamaraError, iniciarLector, limpiarCodigo, textoErrorCamara, type Lector } from './lector'
import './escaner.css'

interface Props {
  /** Se llama con el código ya limpio, venga de la cámara, de un lector USB o tecleado. */
  onCodigo: (codigo: string) => void
  /** Texto bajo la cámara, p. ej. «Apunta al código de barras del producto». */
  indicacion?: string
  /** Lo que se pinta justo debajo de la cámara (p. ej. la ficha del producto leído), antes de la entrada manual. */
  children?: ReactNode
}

/** Si la cámara ve el mismo código varias veces seguidas, solo cuenta una vez en este intervalo. */
const MS_IGNORAR_REPETIDO = 2000

type Estado = 'apagada' | 'encendiendo' | 'activa' | 'error'

export default function EscanerCamara({ onCodigo, indicacion = 'Apunta al código de barras', children }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const lectorRef = useRef<Lector | null>(null)
  const encendiendoRef = useRef(false)
  const montadoRef = useRef(false)
  const ultimo = useRef({ codigo: '', momento: 0 })
  const onCodigoRef = useRef(onCodigo)
  onCodigoRef.current = onCodigo

  const [estado, setEstado] = useState<Estado>('apagada')
  const [error, setError] = useState<string | null>(null)
  const [hayLinterna, setHayLinterna] = useState(false)
  const [linterna, setLinterna] = useState(false)
  const [manual, setManual] = useState('')
  const [errorManual, setErrorManual] = useState<string | null>(null)
  const idManual = useId()

  const apagar = useCallback(() => {
    lectorRef.current?.parar()
    lectorRef.current = null
    setLinterna(false)
    setHayLinterna(false)
    setEstado((e) => (e === 'error' ? e : 'apagada'))
  }, [])

  const encender = useCallback(async () => {
    if (!videoRef.current || lectorRef.current || encendiendoRef.current) return
    encendiendoRef.current = true
    setEstado('encendiendo')
    setError(null)
    try {
      const lector = await iniciarLector(videoRef.current, (leido) => {
        const codigo = limpiarCodigo(leido)
        if (!codigo) return
        const ahora = Date.now()
        if (codigo === ultimo.current.codigo && ahora - ultimo.current.momento < MS_IGNORAR_REPETIDO) {
          ultimo.current.momento = ahora // sigue delante de la cámara: no lo cuentes otra vez
          return
        }
        ultimo.current = { codigo, momento: ahora }
        avisarLectura(true)
        onCodigoRef.current(codigo)
      })
      if (!montadoRef.current || document.hidden) {
        lector.parar() // se cerró el escáner (o se cambió de app) mientras la cámara arrancaba
        setEstado('apagada')
        return
      }
      lectorRef.current = lector
      setHayLinterna(Boolean(lector.linterna))
      setEstado('activa')
    } catch (e) {
      setEstado('error')
      setError(e instanceof CamaraError ? textoErrorCamara[e.tipo] : textoErrorCamara.otro)
    } finally {
      encendiendoRef.current = false
    }
  }, [])

  // Encender al abrir; apagar siempre al salir (privacidad y batería)
  useEffect(() => {
    montadoRef.current = true
    void encender()
    return () => {
      montadoRef.current = false
      lectorRef.current?.parar()
      lectorRef.current = null
    }
  }, [encender])

  // Si el usuario cambia de app o bloquea el móvil, apagamos la cámara; al volver, se enciende sola
  useEffect(() => {
    const alCambiar = () => {
      if (document.hidden) apagar()
      else if (!lectorRef.current) void encender()
    }
    document.addEventListener('visibilitychange', alCambiar)
    return () => document.removeEventListener('visibilitychange', alCambiar)
  }, [apagar, encender])

  async function cambiarLinterna() {
    const lector = lectorRef.current
    if (!lector?.linterna) return
    setLinterna(await lector.linterna(!linterna))
  }

  function enviarManual(e: FormEvent) {
    e.preventDefault()
    e.stopPropagation() // que no se envíe también el formulario de la pantalla que abrió el escáner
    const codigo = limpiarCodigo(manual)
    if (!codigo) {
      setErrorManual('Escribe entre 4 y 32 números o letras, sin espacios.')
      return
    }
    setErrorManual(null)
    setManual('')
    ultimo.current = { codigo, momento: Date.now() }
    onCodigoRef.current(codigo)
  }

  return (
    <div className="escaner">
      <div className={`escaner-visor escaner-${estado}`}>
        <video ref={videoRef} muted playsInline aria-hidden="true" />
        {estado === 'activa' && <div className="escaner-marco" aria-hidden="true"><span className="escaner-laser" /></div>}
        {estado === 'activa' && (
          <div className="escaner-controles">
            {hayLinterna && (
              <button type="button" className="boton-sobre-video" aria-pressed={linterna} onClick={() => void cambiarLinterna()}>
                {linterna ? 'Apagar linterna' : 'Linterna'}
              </button>
            )}
            <button type="button" className="boton-sobre-video" onClick={apagar}>Apagar cámara</button>
          </div>
        )}
        {estado !== 'activa' && (
          <div className="escaner-mensaje">
            {estado === 'encendiendo' && <p>Encendiendo la cámara…</p>}
            {estado === 'apagada' && <p>Cámara apagada</p>}
            {estado === 'error' && <p>{error}</p>}
            {(estado === 'apagada' || estado === 'error') && (
              <button type="button" className="boton-grande" onClick={() => void encender()}>
                {estado === 'error' ? 'Reintentar' : 'Encender cámara'}
              </button>
            )}
          </div>
        )}
      </div>

      <p className="escaner-estado" role="status" aria-live="polite">
        {estado === 'activa' ? indicacion : estado === 'encendiendo' ? 'Encendiendo la cámara…' : ''}
      </p>

      {children}

      <form className="escaner-manual" onSubmit={enviarManual} noValidate>
        <label htmlFor={idManual}>¿No lo lee? Escribe el código (o usa un lector USB)</label>
        <div className="escaner-manual-fila">
          <input id={idManual} value={manual} onChange={(e) => setManual(e.target.value)}
            inputMode="text" autoComplete="off" autoCapitalize="characters" spellCheck={false}
            maxLength={32} placeholder="Ej.: 8412345678905"
            aria-invalid={errorManual ? true : undefined}
            aria-describedby={errorManual ? `${idManual}-error` : undefined} />
          <button type="submit" className="boton-medio">Buscar</button>
        </div>
        {errorManual && <p id={`${idManual}-error`} className="error">{errorManual}</p>}
      </form>
    </div>
  )
}
