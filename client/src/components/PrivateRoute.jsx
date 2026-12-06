import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import { useSettings } from '../settings/SettingsContext.jsx';

// Защищённый маршрут. Используется как «layout route»: вложенные страницы показываются через <Outlet />.
//   <Route element={<PrivateRoute />}>…страницы только для вошедших…</Route>
// Необязательный параметр roles ограничивает доступ ролями: <PrivateRoute roles={['admin']} />
export default function PrivateRoute({ roles }) {
  const { isAuth, user, loading } = useAuth();
  const { t } = useSettings();
  const location = useLocation();

  // пока сервер не ответил, вошёл ли пользователь, решение принимать рано
  if (loading) return <p className="muted">{t('common.checkingSession')}</p>;

  if (!isAuth) {
    // from запоминает, куда человек шёл: после входа Login вернёт его туда
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  if (roles && !roles.includes(user.role)) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
}
