import { Component, type ErrorInfo, type ReactNode } from 'react'

/**
 * Si algo falla al pintar una pantalla (por ejemplo, tras publicar una versión nueva el móvil pide
 * un archivo que ya no existe al abrir el escáner), en vez de quedarse la pantalla en blanco
 * enseñamos qué ha pasado y un botón para recargar.
 */
export default class ErrorBoundary extends Component<{ children: ReactNode }, { fallo: boolean }> {
  state = { fallo: false }

  static getDerivedStateFromError() {
    return { fallo: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Error al mostrar la pantalla', error, info.componentStack)
  }

  render() {
    if (!this.state.fallo) return this.props.children
    return (
      <main className="error-pantalla" role="alert">
        <h1>Algo no se ha cargado bien</h1>
        <p>Puede que haya una versión nueva de Vencejo o que se haya cortado la conexión. Tus datos no se han perdido.</p>
        <button onClick={() => window.location.reload()}>Volver a cargar</button>
      </main>
    )
  }
}
