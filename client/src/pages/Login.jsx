import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import { useSettings } from '../settings/SettingsContext.jsx';

export default function Login() {
  const { login, isAuth } = useAuth();
  const { t } = useSettings();
  const navigate = useNavigate();
  const location = useLocation();

  // PrivateRoute передаёт в state страницу, на которую человек шёл; по умолчанию – кабинет
  const from = location.state?.from?.pathname
    ? location.state.from.pathname + (location.state.from.search || '')
    : '/dashboard';

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // уже вошёл – форма не нужна
  if (isAuth && !submitting) return <Navigate to={from} replace />;

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(username.trim(), password);   // реальная проверка по БД на сервере
      // программная навигация после успешного входа; replace – чтобы «Назад» не вёл на форму входа
      navigate(from, { replace: true });
    } catch (err) {
      setError(err.message);
      setSubmitting(false);
    }
  }

  return (
    <section className="card narrow">
      <h1>{t('login.title')}</h1>
      {location.state?.from && <p className="notice">{t('login.notice')}</p>}

      <form onSubmit={handleSubmit} noValidate>
        <label>
          {t('login.username')}
          <input value={username} onChange={e => setUsername(e.target.value)}
                 autoComplete="username" autoFocus required />
        </label>
        <label>
          {t('login.password')}
          <input type="password" value={password} onChange={e => setPassword(e.target.value)}
                 autoComplete="current-password" required />
        </label>

        {error && <p className="error" role="alert">{error}</p>}

        <button type="submit" className="btn" disabled={submitting}>
          {submitting ? t('login.submitting') : t('login.submit')}
        </button>
      </form>

      {/* регистрация осталась на серверной странице: после неё сессия общая, и клиент увидит вход */}
      <p className="muted">
        {t('login.noAccount')} <a href="/register">{t('login.register')}</a>
      </p>
    </section>
  );
}
