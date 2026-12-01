import { NavLink, Route, Routes } from 'react-router-dom'
import PanelPage from './pages/PanelPage'
import InventarioPage from './pages/InventarioPage'
import MovimientosPage from './pages/MovimientosPage'
import PedidosPage from './pages/PedidosPage'
import DistribuidorasPage from './pages/DistribuidorasPage'

const secciones = [
  { ruta: '/', nombre: 'Panel' },
  { ruta: '/inventario', nombre: 'Inventario' },
  { ruta: '/movimientos', nombre: 'Movimientos' },
  { ruta: '/pedidos', nombre: 'Pedidos' },
  { ruta: '/distribuidoras', nombre: 'Distribuidoras' },
]

export default function App() {
  return (
    <div className="app">
      <header className="cabecera">
        <div className="marca">
          <span className="logo">Vencejo</span>
          <span className="tienda">Ferretería El Tornillo · demo</span>
        </div>
        <nav>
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
          <Route path="/distribuidoras" element={<DistribuidorasPage />} />
        </Routes>
      </main>
    </div>
  )
}
