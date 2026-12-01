import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import App from './App'
import ErrorBoundary from './components/ErrorBoundary'
import { TiendaProvider } from './tienda'
import './index.css'

// El portal de distribuidoras se carga aparte (otro archivo JS): la tienda no lo descarga
// y la distribuidora, desde el móvil, solo baja lo que necesita.
const PortalPage = lazy(() => import('./portal/PortalPage'))

// Versión de prueba (npm run build:demo): la API la responde el propio navegador con datos de ejemplo.
// En el build normal DEMO es false y Vite quita todo este código: la app real no lleva ni un byte de la demo.
const DEMO = import.meta.env.VITE_DEMO === '1'
const BandaDemo = DEMO ? lazy(() => import('./demo/BandaDemo')) : null

async function arrancar() {
  if (DEMO) {
    const { instalarDemo } = await import('./demo/instalar')
    instalarDemo()
  }
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      {BandaDemo && <Suspense fallback={null}><BandaDemo /></Suspense>}
      <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
        <ErrorBoundary>
          <Routes>
            <Route path="/portal" element={<Suspense fallback={null}><PortalPage /></Suspense>} />
            <Route path="*" element={<TiendaProvider><App /></TiendaProvider>} />
          </Routes>
        </ErrorBoundary>
      </BrowserRouter>
    </StrictMode>,
  )
}

arrancar()
