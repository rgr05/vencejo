/** Lo mismo que las excepciones del backend: 400 dato mal, 401 portal, 404 no existe, 409 regla de negocio. */
export class ErrorDemo extends Error {
  readonly estado: number
  constructor(estado: number, mensaje: string) {
    super(mensaje)
    this.estado = estado
  }
}

export const datoIncorrecto = (m: string) => new ErrorDemo(400, m)
export const noExiste = (m: string) => new ErrorDemo(404, m)
export const reglaNegocio = (m: string) => new ErrorDemo(409, m)
