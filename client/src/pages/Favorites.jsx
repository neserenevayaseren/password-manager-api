import { Link } from 'react-router-dom';
import { useSettings } from '../settings/SettingsContext.jsx';
import { useFavoriteActions, useFavorites } from '../favorites/FavoritesContext.jsx';

// Избранное: страница целиком построена на состоянии из useReducer + Context.
// Кнопки только вызывают функции (dispatch редьюсера внутри них), сами списком не управляют.
export default function Favorites() {
  const { items, status, error } = useFavorites();
  const { remove, move, clear } = useFavoriteActions();
  const { t } = useSettings();

  function handleClear() {
    if (window.confirm(t('favorites.confirmClear'))) clear();
  }

  return (
    <section>
      <h1>{t('favorites.title')}</h1>
      <p className="muted">{t('favorites.hint')}</p>

      {error && status !== 'error' && <p className="error" role="alert">{t('favorites.syncError', { error })}</p>}
      {status === 'error' && <p className="error" role="alert">{error}</p>}
      {status === 'loading' && items.length === 0 && <p className="muted">{t('common.loading')}</p>}

      {items.length === 0 && status === 'ready' && <p className="card">{t('favorites.empty')}</p>}

      {items.length > 0 && (
        <>
          <div className="fav-bar">
            <span className="muted">{t('favorites.count', { n: items.length })}</span>
            <button type="button" className="btn btn-ghost btn-small" onClick={handleClear}>{t('favorites.clear')}</button>
          </div>

          <ol className="fav-list">
            {items.map((item, index) => (
              <li key={item.id} className="card fav-row">
                <span className="fav-pos">{index + 1}</span>
                <div className="fav-main">
                  <Link to={`/catalog/${item.id}`} className="item-title">{item.title}</Link>
                  <span className="muted">{item.username}</span>
                  {item.category_name && <span className="tag">{item.category_name}</span>}
                </div>
                <div className="fav-ctrl">
                  <button type="button" className="icon-btn" disabled={index === 0}
                          title={t('favorites.up')} aria-label={t('favorites.up')} onClick={() => move(item.id, 'up')}>▲</button>
                  <button type="button" className="icon-btn" disabled={index === items.length - 1}
                          title={t('favorites.down')} aria-label={t('favorites.down')} onClick={() => move(item.id, 'down')}>▼</button>
                  <button type="button" className="btn btn-ghost btn-small" onClick={() => remove(item.id)}>{t('favorites.remove')}</button>
                </div>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}
