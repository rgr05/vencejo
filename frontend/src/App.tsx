import { lazy, Suspense } from 'react'
import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import simbolo from './simbolo.svg'
import PanelPage from './pages/PanelPage'
import InventarioPage from './pages/InventarioPage'
import MovimientosPage from './pages/MovimientosPage'
import PedidosPage from './pages/PedidosPage'
import DistribuidorasPage from './pages/DistribuidorasPage'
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
  const { pathname } = useLocation()
  return (
    <div className="app">
      <header className="cabecera">
        <Link to="/" className="marca" aria-label="Vencejo, ir al panel">
          <img src={simbolo} alt="" />
          <span className="logo">vencejo</span>
          <span className="tienda">Ferretería El Tornillo · demo</span>
        </Link>
        <nav aria-label="Secciones">
          {secciones.map((s) => (
            <NavLink key={s.ruta} to={s.ruta} end={s.ruta === '/'}>
              {s.nombre}
            </NavLink>
          ))}
        </nav>
      </header>
      <main>
        <Routes>
          <Route path="/" element={<PanelPage />} />
          <Route path="/inventario" element={<InventarioPage />} />
          <Route path="/movimientos" element={<MovimientosPage />} />
          <Route path="/pedidos" element={<PedidosPage />} />
          <Route path="/temporada" element={<TemporadaPage />} />
          <Route path="/distribuidoras" element={<DistribuidorasPage />} />
          <Route path="/escanear" element={
            <Suspense fallback={<p className="cargando">Cargando escáner…</p>}><EscanearPage /></Suspense>
          } />
        </Routes>
      </main>
      {pathname !== '/escanear' && (
        // En el móvil, el escáner siempre a mano con el pulgar
        <NavLink to="/escanear" className="boton-flotante-escanear">Escanear</NavLink>
      )}
    </div>
  )
}
