import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { api, type Tienda } from './api'

// La tienda (nombre, si es la demo, cuánto lleva configurado) la necesitan la cabecera, el panel
// y el asistente de bienvenida. Un "contexto" de React la comparte sin pasarla de componente en componente.

interface ValorTienda {
  tienda: Tienda | null
  error: string | null
  recargar: () => Promise<Tienda | null>
  actualizar: (t: Tienda) => void
}

const TiendaContext = createContext<ValorTienda | null>(null)

export function TiendaProvider({ children }: { children: ReactNode }) {
  const [tienda, setTienda] = useState<Tienda | null>(null)
  const [error, setError] = useState<string | null>(null)

  const recargar = useCallback(async () => {
    try {
      const t = await api.tienda()
      setTienda(t)
      setError(null)
      return t
    } catch (e) {
      setError((e as Error).message)
      return null
    }
  }, [])

  useEffect(() => {
    recargar()
  }, [recargar])

  return (
    <TiendaContext.Provider value={{ tienda, error, recargar, actualizar: setTienda }}>
      {children}
    </TiendaContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useTienda(): ValorTienda {
  const valor = useContext(TiendaContext)
  if (!valor) throw new Error('useTienda debe usarse dentro de <TiendaProvider>')
  return valor
}
