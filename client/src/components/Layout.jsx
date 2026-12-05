import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';

// Динамический className: NavLink сам передаёт функции признак isActive
const linkClass = ({ isActive }) => (isActive ? 'nav-link active' : 'nav-link');

// Общий каркас всех страниц: меню сверху, содержимое текущего маршрута в <Outlet />
export default function Layout() {
  const { user, isAuth, logout } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate('/', { replace: true });
  }

  return (
    <>
      <nav className="navbar">
        <Link to="/" className="brand">🔐 Менеджер паролей</Link>

        {/* end нужен для «/»: иначе эта ссылка была бы активной на всех страницах */}
        <NavLink to="/" end className={linkClass}>Главная</NavLink>
        <NavLink to="/catalog" className={linkClass}>Каталог</NavLink>
        <NavLink to="/dashboard" className={linkClass}>Кабинет</NavLink>
        <NavLink to="/about" className={linkClass}>О проекте</NavLink>

        <span className="spacer" />

        {isAuth ? (
          <>
            <span className="user-badge">{user.username}</span>
            <button type="button" className="btn btn-ghost" onClick={handleLogout}>Выйти</button>
          </>
        ) : (
          <NavLink to="/login" className={linkClass}>Войти</NavLink>
        )}
      </nav>

      <main className="container">
        <Outlet />
      </main>
    </>
  );
}
