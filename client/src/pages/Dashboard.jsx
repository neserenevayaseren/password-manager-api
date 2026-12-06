import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { useSettings } from '../settings/SettingsContext.jsx';
import { useFavorites } from '../favorites/FavoritesContext.jsx';

// Личный кабинет: защищённая страница (доступна только после входа, см. PrivateRoute в App.jsx)
export default function Dashboard() {
  const { user } = useAuth();
  const { t } = useSettings();
  const favorites = useFavorites();       // счётчик избранного обновляется сам при любом dispatch
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      api('/web/items?limit=5&sort=new'),
      api('/web/categories'),
    ])
      .then(([items, cats]) => !cancelled && setData({ recent: items.items, total: items.total, categories: cats.categories }))
      .catch(err => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, []);

  if (error) return <p className="error">{error}</p>;
  if (!data) return <p className="muted">{t('common.loading')}</p>;

  const empty = data.categories.filter(c => c.items_count === 0).length;

  return (
    <section>
      <h1>{t('dash.title')}</h1>
      <p>{t('dash.hello', { name: user.username })}</p>

      <div className="actions">
        <a className="btn" href="/add">{t('common.add')}</a>
        <a className="btn btn-ghost" href="/profile">{t('dash.profile')}</a>
      </div>

      <div className="stats">
        <div className="card stat"><b>{data.total}</b><span>{t('dash.records')}</span></div>
        <div className="card stat"><b>{data.categories.length}</b><span>{t('dash.categories')}</span></div>
        <div className="card stat"><b>{empty}</b><span>{t('dash.empty')}</span></div>
        <div className="card stat"><b>{favorites.items.length}</b><span>{t('dash.favorites')}</span></div>
      </div>

      <div className="two-col">
        <div className="card">
          <h2>{t('dash.categoriesTitle')}</h2>
          {data.categories.length === 0 ? <p className="muted">{t('dash.noCategories')}</p> : (
            <ul className="plain">
              {data.categories.map(c => (
                <li key={c.id}>
                  {/* ссылка с query-параметром: каталог откроется уже с фильтром */}
                  <Link to={`/catalog?category=${c.id}`}>{c.name}</Link>
                  <span className="muted"> — {c.items_count}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="card">
          <h2>{t('dash.recent')}</h2>
          {data.recent.length === 0 ? <p className="muted">{t('dash.noRecords')}</p> : (
            <ul className="plain">
              {data.recent.map(i => (
                <li key={i.id}>
                  <Link to={`/catalog/${i.id}`}>{i.title}</Link>
                  <span className="muted"> — {i.username}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="card">
          <h2><Link to="/favorites">{t('dash.favTitle')}</Link></h2>
          {favorites.items.length === 0 ? <p className="muted">{t('dash.noFav')}</p> : (
            <ul className="plain">
              {favorites.items.slice(0, 5).map(i => (
                <li key={i.id}>
                  <Link to={`/catalog/${i.id}`}>{i.title}</Link>
                  <span className="muted"> — {i.username}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
