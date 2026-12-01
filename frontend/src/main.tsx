import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Route, Routes } from 'react-router-dom'
import App from './App'
import { TiendaProvider } from './tienda'
import './index.css'

// El portal de distribuidoras se carga aparte (otro archivo JS): la tienda no lo descarga
// y la distribuidora, desde el móvil, solo baja lo que necesita.
const PortalPage = lazy(() => import('./portal/PortalPage'))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <Routes>
        <Route path="/portal" element={<Suspense fallback={null}><PortalPage /></Suspense>} />
        <Route path="*" element={<TiendaProvider><App /></TiendaProvider>} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
)
