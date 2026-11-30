import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router'
import { AuthProvider } from './auth/AuthProvider'
import { LoginPage } from './auth/LoginPage'
import { RequiereRol } from './auth/RequiereRol'
import { CajaPage } from './features/caja/CajaPage'
import { CierreCaja } from './features/caja/CierreCaja'
import { StockPage } from './features/stock/StockPage'
import { AdminLayout } from './features/admin/AdminLayout'
import { CategoriasAdmin } from './features/admin/CategoriasAdmin'
import { CuponesAdmin } from './features/admin/CuponesAdmin'
import { ExtrasAdmin } from './features/admin/ExtrasAdmin'
import { InsumosAdmin } from './features/admin/InsumosAdmin'
import { MediosPagoAdmin } from './features/admin/MediosPagoAdmin'
import { ProductosAdmin } from './features/admin/ProductosAdmin'
import { UsuariosAdmin } from './features/admin/UsuariosAdmin'
import { ClientesPage } from './features/reportes/ClientesPage'
import { DetalleVenta } from './features/ventas/DetalleVenta'
import { ListadoVentas } from './features/ventas/ListadoVentas'
import { Layout } from './ui/Layout'
import { Pendiente } from './ui/Pendiente'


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
            <Route path="/ventas" element={<ListadoVentas />} />
            <Route path="/ventas/:id" element={<DetalleVenta />} />
            <Route
              element={
                <RequiereRol rol="encargado">
                  <Outlet />
                </RequiereRol>
              }
            >
              <Route element={<AdminLayout />}>
                <Route path="/admin" element={<Navigate to="/admin/productos" replace />} />
                <Route path="/admin/productos" element={<ProductosAdmin />} />
                <Route path="/admin/categorias" element={<CategoriasAdmin />} />
                <Route path="/admin/insumos" element={<InsumosAdmin />} />
                <Route path="/admin/extras" element={<ExtrasAdmin />} />
                <Route path="/admin/cupones" element={<CuponesAdmin />} />
                <Route path="/admin/medios-pago" element={<MediosPagoAdmin />} />
                <Route path="/admin/usuarios" element={<UsuariosAdmin />} />
              </Route>
              <Route path="/reportes" element={<Pendiente titulo="Reportes" />} />
              <Route path="/clientes" element={<ClientesPage />} />
            </Route>
          </Route>
          <Route path="*" element={<Navigate to="/caja" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  )
}
