import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useSettings } from '../settings/SettingsContext.jsx';

// Страница 404: подходит любой адрес, не совпавший с остальными маршрутами (path="*")
export default function NotFound() {
  const { pathname } = useLocation();
  const { t } = useSettings();
  const navigate = useNavigate();

  return (
    <section className="card narrow center">
      <h1 className="big">404</h1>
      <p>{t('nf.text', { path: pathname })}</p>
      <div className="actions">
        <Link to="/" className="btn">{t('nf.home')}</Link>
        <button type="button" className="btn btn-ghost" onClick={() => navigate(-1)}>{t('common.back')}</button>
      </div>
    </section>
  );
}
