// Engancha la versión de prueba: las llamadas a /api/... las responde el "backend" del navegador
// (servidor.ts) en vez de salir a internet. El resto de peticiones (fuentes, OCR...) siguen su camino.

import { atender, formatoSecretoValido, huella } from './servidor'

export function instalarDemo() {
  const fetchOriginal = window.fetch.bind(window)
  // Las peticiones se atienden de una en una, como haría la base de datos con sus transacciones
  let cola: Promise<unknown> = Promise.resolve()

  window.fetch = async (entrada: RequestInfo | URL, opciones?: RequestInit): Promise<Response> => {
    const peticion = new Request(entrada, opciones)
    const url = new URL(peticion.url)
    if (url.origin !== window.location.origin || !url.pathname.startsWith('/api/')) {
      return fetchOriginal(entrada, opciones)
    }
    const textoPlano = peticion.method === 'GET' || peticion.method === 'HEAD' ? '' : await peticion.text()
    let cuerpo: unknown = null
    if (textoPlano && (peticion.headers.get('Content-Type') ?? '').includes('application/json')) {
      try {
        cuerpo = JSON.parse(textoPlano)
      } catch {
        return responder(400, { mensaje: 'La petición no tiene un formato válido' })
      }
    }
    const token = peticion.headers.get('X-Portal-Token')
    const hashPortal = formatoSecretoValido(token) ? await huella(token!) : null

    const turno = cola.then(() => atender({
      metodo: peticion.method.toUpperCase(), ruta: url.pathname, params: url.searchParams, cuerpo, textoPlano, hashPortal,
    }))
    cola = turno.catch(() => undefined)
    const { estado, cuerpo: respuesta } = await turno
    return responder(estado, respuesta)
  }
}

function responder(estado: number, cuerpo: unknown): Response {
  if (estado === 204) return new Response(null, { status: 204 })
  return new Response(JSON.stringify(cuerpo), {
    status: estado,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  })
}
