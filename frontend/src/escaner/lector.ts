// Lee códigos de barras con la cámara del móvil, sin servicios externos ni coste.
//
// 1. Si el navegador trae su propio lector (BarcodeDetector: Chrome en Android, Safari reciente en Mac),
//    usamos ese: es nativo, rápido y no descarga nada.
// 2. Si no (p. ej. iPhone), cargamos ZXing, una librería libre que hace lo mismo en JavaScript.
//    Se descarga solo la primera vez que alguien abre el escáner, así no pesa al resto de la app.
//
// La imagen de la cámara nunca sale del móvil: todo se analiza en el propio navegador.

import type { DecodeHintType as TipoPista } from '@zxing/library'

/** Formatos de las etiquetas de una tienda: EAN/UPC (supermercado) y Code 128/39/ITF (etiquetas internas). */
const FORMATOS_NATIVOS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf']

/** Cada cuánto se analiza un fotograma con el lector nativo. Más seguido gasta batería sin leer mejor. */
const MS_ENTRE_LECTURAS = 120

export type ErrorCamara = 'sin-permiso' | 'sin-camara' | 'sin-https' | 'ocupada' | 'otro'

export class CamaraError extends Error {
  tipo: ErrorCamara
  constructor(tipo: ErrorCamara) {
    super(tipo)
    this.tipo = tipo
  }
}

export interface Lector {
  parar: () => void
  /** Enciende o apaga la linterna si el móvil lo permite. Devuelve si quedó encendida. */
  linterna?: (encender: boolean) => Promise<boolean>
}

interface DetectorNativo {
  detect(fuente: HTMLVideoElement): Promise<{ rawValue: string }[]>
}
interface ConstructorDetector {
  new (opciones: { formats: string[] }): DetectorNativo
  getSupportedFormats(): Promise<string[]>
}

async function detectorNativo(): Promise<DetectorNativo | null> {
  const Detector = (window as unknown as { BarcodeDetector?: ConstructorDetector }).BarcodeDetector
  if (!Detector) return null
  try {
    const soportados = await Detector.getSupportedFormats()
    const formatos = FORMATOS_NATIVOS.filter((f) => soportados.includes(f))
    // Sin EAN-13 no nos sirve (es el código de casi todo lo que se vende en España)
    return formatos.includes('ean_13') ? new Detector({ formats: formatos }) : null
  } catch {
    return null
  }
}

async function abrirCamara(): Promise<MediaStream> {
  if (!window.isSecureContext) throw new CamaraError('sin-https')
  if (!navigator.mediaDevices?.getUserMedia) throw new CamaraError('sin-camara')
  try {
    return await navigator.mediaDevices.getUserMedia({
      audio: false,
      // Cámara trasera y resolución media: suficiente para leer barras y mucho más ligera que 4K
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
    })
  } catch (e) {
    const nombre = (e as DOMException).name
    if (nombre === 'NotAllowedError' || nombre === 'SecurityError') throw new CamaraError('sin-permiso')
    if (nombre === 'NotFoundError' || nombre === 'OverconstrainedError') throw new CamaraError('sin-camara')
    if (nombre === 'NotReadableError' || nombre === 'AbortError') throw new CamaraError('ocupada')
    throw new CamaraError('otro')
  }
}

function controlLinterna(stream: MediaStream): Lector['linterna'] {
  const pista = stream.getVideoTracks()[0]
  const capacidades = pista?.getCapabilities?.() as (MediaTrackCapabilities & { torch?: boolean }) | undefined
  if (!capacidades?.torch) return undefined
  return async (encender) => {
    try {
      await pista.applyConstraints({ advanced: [{ torch: encender } as MediaTrackConstraintSet] })
      return encender
    } catch {
      return false
    }
  }
}

/**
 * Enciende la cámara, la muestra en `video` y llama a `alLeer` con cada código detectado.
 * Devuelve cómo pararla. Siempre hay que llamar a `parar()` al salir: apaga la cámara (y su luz).
 */
export async function iniciarLector(video: HTMLVideoElement, alLeer: (codigo: string) => void): Promise<Lector> {
  const stream = await abrirCamara()
  let activo = true
  const pararCamara = () => {
    activo = false
    stream.getTracks().forEach((t) => t.stop())
    video.srcObject = null
  }

  try {
    video.srcObject = stream
    video.setAttribute('playsinline', 'true') // en iPhone, sin esto se abre a pantalla completa
    video.muted = true
    await video.play()

    const nativo = await detectorNativo()
    if (nativo) {
      let ocupado = false
      const intervalo = window.setInterval(async () => {
        if (!activo || ocupado || video.readyState < 2 || document.hidden) return
        ocupado = true
        try {
          const codigos = await nativo.detect(video)
          if (activo && codigos[0]?.rawValue) alLeer(codigos[0].rawValue)
        } catch {
          // un fotograma que no se puede analizar no es un error: se prueba con el siguiente
        } finally {
          ocupado = false
        }
      }, MS_ENTRE_LECTURAS)
      return {
        parar: () => { window.clearInterval(intervalo); pararCamara() },
        linterna: controlLinterna(stream),
      }
    }

    // Plan B: ZXing (se descarga aquí, solo cuando hace falta)
    const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([
      import('@zxing/browser'),
      import('@zxing/library'),
    ])
    const pistas = new Map<TipoPista, unknown>([[DecodeHintType.POSSIBLE_FORMATS, [
      BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E,
      BarcodeFormat.CODE_128, BarcodeFormat.CODE_39, BarcodeFormat.ITF,
    ]]])
    const lectorZxing = new BrowserMultiFormatReader(pistas, { delayBetweenScanAttempts: 150 })
    if (!activo) return { parar: pararCamara }
    const controles = await lectorZxing.decodeFromStream(stream, video, (resultado) => {
      if (activo && resultado && !document.hidden) alLeer(resultado.getText())
    })
    return {
      parar: () => { controles.stop(); pararCamara() },
      linterna: controlLinterna(stream),
    }
  } catch (e) {
    pararCamara()
    throw e instanceof CamaraError ? e : new CamaraError('otro')
  }
}

/**
 * Mismo formato que acepta el servidor (ver CodigoBarras.java). Comprobarlo aquí evita llamadas
 * inútiles cuando la cámara lee basura o alguien teclea algo imposible.
 */
export function limpiarCodigo(entrada: string): string | null {
  const codigo = entrada.trim().toUpperCase()
  return /^[0-9A-Z.-]{4,32}$/.test(codigo) ? codigo : null
}

export function esEan13(codigo: string | null | undefined): codigo is string {
  return !!codigo && /^\d{13}$/.test(codigo)
}

/** Pitido corto y vibración al leer: confirma la lectura sin tener que mirar la pantalla. */
export function avisarLectura(bien: boolean) {
  try {
    navigator.vibrate?.(bien ? 60 : [80, 60, 80])
  } catch { /* algunos navegadores no vibran */ }
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctx) return
    const ctx = new Ctx()
    const osc = ctx.createOscillator()
    const vol = ctx.createGain()
    osc.frequency.value = bien ? 1400 : 320
    vol.gain.value = 0.08
    osc.connect(vol).connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + (bien ? 0.09 : 0.25))
    osc.onended = () => { void ctx.close() }
  } catch { /* sin sonido no pasa nada */ }
}

export const textoErrorCamara: Record<ErrorCamara, string> = {
  'sin-permiso': 'No tenemos permiso para usar la cámara. Toca el candado junto a la dirección de la web, permite la cámara y vuelve a intentarlo.',
  'sin-camara': 'No encontramos ninguna cámara en este dispositivo.',
  'sin-https': 'La cámara solo funciona en una dirección segura (https).',
  'ocupada': 'Otra aplicación está usando la cámara. Ciérrala y vuelve a intentarlo.',
  'otro': 'No se pudo encender la cámara.',
}
