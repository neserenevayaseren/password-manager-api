import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import { useSettings } from '../settings/SettingsContext.jsx';

// Динамический className: NavLink сам передаёт функции признак isActive
const linkClass = ({ isActive }) => (isActive ? 'nav-link active' : 'nav-link');

// Общий каркас всех страниц: меню сверху, содержимое текущего маршрута в <Outlet />.
// Разметка и стили меню совпадают с меню серверных страниц (views/partials/header.ejs).
export default function Layout() {
  const { user, isAuth, logout } = useAuth();
  const { theme, toggleTheme, language, setLanguage, t } = useSettings();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate('/', { replace: true });
  }

  return (
    <>
      <nav className="navbar">
        <Link to="/" className="brand">🔐 {t('home.title')}</Link>

        {/* end нужен для «/»: иначе эта ссылка была бы активной на всех страницах */}
        <NavLink to="/" end className={linkClass}>{t('nav.home')}</NavLink>
        <NavLink to="/catalog" className={linkClass}>{t('nav.catalog')}</NavLink>
        <NavLink to="/favorites" className={linkClass}>{t('nav.favorites')}</NavLink>
        <NavLink to="/dashboard" className={linkClass}>{t('nav.dashboard')}</NavLink>
        <NavLink to="/about" className={linkClass}>{t('nav.about')}</NavLink>

        <span className="spacer" />

        {/* тема и язык: читаются и меняются через SettingsContext из любого компонента */}
        <button type="button" className="icon-btn" onClick={toggleTheme}
                title={theme === 'dark' ? t('nav.themeToLight') : t('nav.themeToDark')}
                aria-label={theme === 'dark' ? t('nav.themeToLight') : t('nav.themeToDark')}>
          {theme === 'dark' ? '☀️' : '🌙'}
        </button>
        <div className="lang-switch" role="group" aria-label="Language">
          {['ru', 'en'].map(code => (
            <button key={code} type="button" className={language === code ? 'lang-btn active' : 'lang-btn'}
                    aria-pressed={language === code} onClick={() => setLanguage(code)}>
              {code.toUpperCase()}
            </button>
          ))}
        </div>

        {isAuth ? (
          <>
            <span className="user-badge">{user.username}</span>
            <button type="button" className="btn btn-ghost" onClick={handleLogout}>{t('nav.logout')}</button>
          </>
        ) : (
          <NavLink to="/login" className={linkClass}>{t('nav.login')}</NavLink>
        )}
      </nav>

      <main className="container">
        <Outlet />
      </main>
    </>
  );
}
