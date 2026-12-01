import { lazy, Suspense } from 'react'
import { Link, Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import simbolo from './simbolo.svg'
import PanelPage from './pages/PanelPage'
import InventarioPage from './pages/InventarioPage'
import MovimientosPage from './pages/MovimientosPage'
import PedidosPage from './pages/PedidosPage'
import DistribuidorasPage from './pages/DistribuidorasPage'
import BienvenidaPage from './pages/BienvenidaPage'
import { useTienda } from './tienda'
import TemporadaPage from './pages/TemporadaPage'
import './escaner/escaner.css'
import './accesibilidad.css'

// El escáner se descarga solo cuando alguien lo abre: el resto de la app no carga ni un byte de más
const EscanearPage = lazy(() => import('./pages/EscanearPage'))

const secciones = [
  { ruta: '/', nombre: 'Panel' },
  { ruta: '/escanear', nombre: 'Escanear' },
  { ruta: '/inventario', nombre: 'Inventario' },
  { ruta: '/movimientos', nombre: 'Movimientos' },
  { ruta: '/pedidos', nombre: 'Pedidos' },
  { ruta: '/temporada', nombre: 'Temporada' },
  { ruta: '/distribuidoras', nombre: 'Distribuidoras' },
]

export default function App() {
  const { tienda } = useTienda()
  const { pathname } = useLocation()
  const enBienvenida = pathname === '/bienvenida'

  // Tienda recién creada y sin productos: lo primero es el asistente de bienvenida.
  const debeEmpezar = tienda && !tienda.datos.onboardingCompletado && tienda.progreso.productos === 0
  if (debeEmpezar && !enBienvenida) return <Navigate to="/bienvenida" replace />

  return (
    <div className="app">
      <header className="cabecera">
        <Link to="/" className="marca" aria-label="Vencejo, ir al panel">
          <img src={simbolo} alt="" />
          <span className="logo">vencejo</span>
          {tienda && (
            <span className="tienda">
              {tienda.datos.nombre}
              {tienda.datos.esDemo && ' · demo'}
            </span>
          )}
        </Link>
        <nav aria-label="Secciones">
          {secciones.map((s) => (
            <NavLink key={s.ruta} to={s.ruta} end={s.ruta === '/'}>
              {s.nombre}
            </NavLink>
          ))}
        </nav>
      </header>
      {tienda && !enBienvenida && <AvisoConfiguracion />}
      <main>
        <Routes>
          <Route path="/" element={<PanelPage />} />
          <Route path="/inventario" element={<InventarioPage />} />
          <Route path="/movimientos" element={<MovimientosPage />} />
          <Route path="/pedidos" element={<PedidosPage />} />
          <Route path="/temporada" element={<TemporadaPage />} />
          <Route path="/distribuidoras" element={<DistribuidorasPage />} />
          <Route path="/bienvenida" element={<BienvenidaPage />} />
          <Route path="/escanear" element={
            <Suspense fallback={<p className="cargando">Cargando escáner…</p>}><EscanearPage /></Suspense>
          } />
        </Routes>
      </main>
      {pathname !== '/escanear' && !enBienvenida && (
        // En el móvil, el escáner siempre a mano con el pulgar
        <NavLink to="/escanear" className="boton-flotante-escanear">Escanear</NavLink>
      )}
    </div>
  )
}

/** Franja bajo la cabecera: invita a configurar la tienda propia o a terminar el asistente. */
function AvisoConfiguracion() {
  const { tienda } = useTienda()
  if (!tienda) return null
  const { esDemo, onboardingCompletado } = tienda.datos

  if (!onboardingCompletado) {
    return (
      <div className="franja-onboarding">
        <span>Te faltan unos pasos para dejar <strong>{tienda.datos.nombre}</strong> lista.</span>
        <Link to="/bienvenida" className="boton-enlace">Seguir configurando →</Link>
      </div>
    )
  }
  if (esDemo && tienda.permitirReinicio) {
    return (
      <div className="franja-onboarding franja-demo">
        <span>Estás viendo una ferretería de ejemplo. ¿Lo pruebas con tus productos? Son 5 minutos.</span>
        <Link to="/bienvenida" className="boton-enlace">Configurar mi tienda →</Link>
      </div>
    )
  }
  return null
}
