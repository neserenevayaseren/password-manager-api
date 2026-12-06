import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import { useSettings } from '../settings/SettingsContext.jsx';

export default function Home() {
  const { isAuth, user } = useAuth();
  const { t } = useSettings();

  return (
    <section className="card hero">
      <h1>{t('home.title')}</h1>
      <p className="lead">{t('home.lead')}</p>

      {isAuth ? (
        <>
          <p>{t('home.signedAs', { name: user.username })}</p>
          <div className="actions">
            <Link to="/catalog" className="btn">{t('home.openCatalog')}</Link>
            <Link to="/favorites" className="btn btn-ghost">{t('home.openFavorites')}</Link>
          </div>
        </>
      ) : (
        <>
          <p>{t('home.needLogin')}</p>
          <div className="actions">
            <Link to="/login" className="btn">{t('home.login')}</Link>
            <Link to="/about" className="btn btn-ghost">{t('home.about')}</Link>
          </div>
        </>
      )}
    </section>
  );
}
