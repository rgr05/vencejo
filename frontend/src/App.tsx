import { lazy, Suspense, useState } from 'react'
import { Link, Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import {
  ArrowLeftRight, CalendarDays, ClipboardList, LayoutDashboard, Menu, Package, ScanBarcode, Truck, type LucideIcon,
} from 'lucide-react'
import Modal from './components/Modal'
import Avisos from './components/Avisos'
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

interface Seccion { ruta: string; nombre: string; Icono: LucideIcon }

const secciones: Seccion[] = [
  { ruta: '/', nombre: 'Panel', Icono: LayoutDashboard },
  { ruta: '/escanear', nombre: 'Escanear', Icono: ScanBarcode },
  { ruta: '/inventario', nombre: 'Inventario', Icono: Package },
  { ruta: '/movimientos', nombre: 'Movimientos', Icono: ArrowLeftRight },
  { ruta: '/pedidos', nombre: 'Pedidos', Icono: ClipboardList },
  { ruta: '/temporada', nombre: 'Temporada', Icono: CalendarDays },
  { ruta: '/distribuidoras', nombre: 'Distribuidoras', Icono: Truck },
]

// En el móvil, abajo y al alcance del pulgar, lo que se usa a diario; el resto, en «Más»
const enBarra = ['/', '/inventario', '/escanear', '/pedidos'] // en este orden: Escanear queda en el centro
const enMas = secciones.filter((s) => !enBarra.includes(s.ruta))

export default function App() {
  const { tienda } = useTienda()
  const { pathname } = useLocation()
  const enBienvenida = pathname.replace(/\/$/, '') === '/bienvenida' // con o sin barra final (/app/bienvenida/)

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
        <nav aria-label="Secciones" className="nav-superior">
          {secciones.map(({ ruta, nombre, Icono }) => (
            <NavLink key={ruta} to={ruta} end={ruta === '/'}>
              <Icono aria-hidden="true" size={18} strokeWidth={2} />
              {nombre}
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
      {!enBienvenida && <BarraInferior />}
      {/* Avisos breves de confirmación. Los errores NO van ahí: se quedan en la pantalla. */}
      <Avisos />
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
        <span>Estás viendo una tienda de ejemplo. ¿Lo pruebas con tus productos? Son 5 minutos.</span>
        <Link to="/bienvenida" className="boton-enlace">Configurar mi tienda →</Link>
      </div>
    )
  }
  return null
}

/**
 * Barra de navegación inferior (solo en el móvil): Panel, Inventario, Escanear (destacado, en el centro
 * del pulgar), Pedidos y «Más», que abre una hoja con el resto de secciones. Sustituye al botón flotante
 * de Escanear, que tapaba contenido. Cada botón lleva icono y texto (nunca solo icono).
 */
function BarraInferior() {
  const { pathname } = useLocation()
  const [masAbierto, setMasAbierto] = useState(false)
  const enSeccionDeMas = enMas.some((s) => pathname.startsWith(s.ruta))
  const orden = enBarra.map((r) => secciones.find((s) => s.ruta === r)!)

  return (
    <nav className="barra-inferior" aria-label="Secciones principales">
      {orden.map(({ ruta, nombre, Icono }) => (
        <NavLink key={ruta} to={ruta} end={ruta === '/'} className={ruta === '/escanear' ? 'barra-escanear' : undefined}>
          <Icono aria-hidden="true" size={ruta === '/escanear' ? 26 : 22} strokeWidth={2} />
          <span>{nombre}</span>
        </NavLink>
      ))}
      <button type="button" className={enSeccionDeMas ? 'active' : undefined} onClick={() => setMasAbierto(true)}
        aria-haspopup="dialog" aria-current={enSeccionDeMas ? 'page' : undefined}>
        <Menu aria-hidden="true" size={22} strokeWidth={2} />
        <span>Más</span>
      </button>
      {masAbierto && (
        <Modal titulo="Más secciones" variante="hoja" onCerrar={() => setMasAbierto(false)}>
          <ul className="lista-mas">
            {enMas.map(({ ruta, nombre, Icono }) => (
              <li key={ruta}>
                <NavLink to={ruta} onClick={() => setMasAbierto(false)}>
                  <Icono aria-hidden="true" size={22} strokeWidth={2} />
                  {nombre}
                </NavLink>
              </li>
            ))}
          </ul>
        </Modal>
      )}
    </nav>
  )
}
