import { Navigate, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import PrivateRoute from './components/PrivateRoute.jsx';
import Home from './pages/Home.jsx';
import About from './pages/About.jsx';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import CatalogLayout from './pages/CatalogLayout.jsx';
import CatalogList from './pages/CatalogList.jsx';
import ItemDetail from './pages/ItemDetail.jsx';
import Favorites from './pages/Favorites.jsx';
import PropDrilling from './pages/PropDrilling.jsx';
import NotFound from './pages/NotFound.jsx';

// Таблица маршрутов приложения. Все страницы вложены в Layout (меню + <Outlet />).
export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        {/* ---------- открытые страницы ---------- */}
        <Route index element={<Home />} />                 {/* /          */}
        <Route path="about" element={<About />} />         {/* /about     */}
        <Route path="demo" element={<PropDrilling />} />   {/* /demo      – prop drilling и Context */}
        <Route path="login" element={<Login />} />         {/* /login     */}

        {/* ---------- только для вошедших: PrivateRoute пускает дальше или отправляет на /login ---------- */}
        <Route element={<PrivateRoute />}>
          <Route path="dashboard" element={<Dashboard />} />   {/* /dashboard */}
          <Route path="favorites" element={<Favorites />} />   {/* /favorites – useReducer + Context */}

          {/* вложенные маршруты каталога: общий заголовок + <Outlet /> */}
          <Route path="catalog" element={<CatalogLayout />}>
            <Route index element={<CatalogList />} />           {/* /catalog     – список записей */}
            <Route path=":id" element={<ItemDetail />} />       {/* /catalog/:id – динамический сегмент */}
          </Route>
        </Route>

        {/* редирект со старого адреса на новый */}
        <Route path="profile" element={<Navigate to="/dashboard" replace />} />

        {/* ---------- 404: подходит любой адрес, которого нет выше ---------- */}
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
