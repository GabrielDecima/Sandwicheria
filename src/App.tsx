import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router'
import { AuthProvider } from './auth/AuthProvider'
import { LoginPage } from './auth/LoginPage'
import { RequiereRol } from './auth/RequiereRol'
import { CajaPage } from './features/caja/CajaPage'
import { CierreCaja } from './features/caja/CierreCaja'
import { StockPage } from './features/stock/StockPage'
import { Layout } from './ui/Layout'
import { Pendiente } from './ui/Pendiente'

const ADMIN = ['categorias', 'insumos', 'extras', 'productos', 'cupones', 'medios-pago', 'usuarios']

// Cada ruta usa <Pendiente>; las tareas siguientes reemplazan el element por la pantalla real.
export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            element={
              <RequiereRol>
                <Layout />
              </RequiereRol>
            }
          >
            <Route path="/caja" element={<CajaPage />} />
            <Route path="/caja/cierre" element={<CierreCaja />} />
            <Route path="/stock" element={<StockPage />} />
            <Route path="/ventas" element={<Pendiente titulo="Ventas" />} />
            <Route path="/ventas/:id" element={<Pendiente titulo="Detalle de venta" />} />
            <Route
              element={
                <RequiereRol rol="encargado">
                  <Outlet />
                </RequiereRol>
              }
            >
              {ADMIN.map((s) => (
                <Route key={s} path={`/admin/${s}`} element={<Pendiente titulo={`Admin: ${s}`} />} />
              ))}
              <Route path="/reportes" element={<Pendiente titulo="Reportes" />} />
              <Route path="/clientes" element={<Pendiente titulo="Clientes" />} />
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/caja" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}
