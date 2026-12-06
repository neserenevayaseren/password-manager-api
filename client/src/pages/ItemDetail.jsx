import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { api, ApiError } from '../api.js';
import { useSettings } from '../settings/SettingsContext.jsx';
import FavoriteButton from '../components/FavoriteButton.jsx';

export default function ItemDetail() {
  // динамический сегмент :id из маршрута /catalog/:id
  const { id } = useParams();
  const { t, language } = useSettings();
  const navigate = useNavigate();

  const [item, setItem] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [copied, setCopied] = useState(false);

  const validId = /^\d+$/.test(id);
  const fmt = value => (value ? new Date(value).toLocaleString(language === 'ru' ? 'ru-RU' : 'en-GB') : '—');

  useEffect(() => {
    if (!validId) return undefined;
    let cancelled = false;
    setItem(null);
    setNotFound(false);
    setError('');
    setShowPassword(false);

    api(`/web/items/${id}`)
      .then(d => !cancelled && setItem(d.item))
      .catch(err => {
        if (cancelled) return;
        // записи нет (или она чужая) – покажем 404, остальные ошибки выводим на странице
        if (err instanceof ApiError && err.status === 404) setNotFound(true);
        else setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [id, validId]);

  // параметр не число или запись не найдена: редирект на адрес, который ловит маршрут path="*"
  if (!validId || notFound) return <Navigate to="/not-found" replace />;

  async function copyPassword() {
    try {
      await navigator.clipboard.writeText(item.password);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setError(t('item.copyFailed'));
    }
  }

  if (error) return <p className="error">{error}</p>;
  if (!item) return <p className="muted">{t('common.loading')}</p>;

  return (
    <article className="card">
      <p><Link to="/catalog">{t('item.backToCatalog')}</Link></p>
      <div className="item-head">
        <h2>{item.title}</h2>
        {/* избранное: состояние и действие берутся из FavoritesContext */}
        <FavoriteButton item={item} withLabel />
      </div>

      <dl className="props">
        <dt>{t('item.username')}</dt>
        <dd>{item.username}</dd>

        <dt>{t('item.password')}</dt>
        <dd>
          <code>{showPassword ? item.password : '••••••••••'}</code>{' '}
          <button type="button" className="btn btn-small btn-ghost" onClick={() => setShowPassword(v => !v)}>
            {showPassword ? t('item.hide') : t('item.show')}
          </button>{' '}
          <button type="button" className="btn btn-small btn-ghost" onClick={copyPassword}>
            {copied ? t('item.copied') : t('item.copy')}
          </button>
        </dd>

        <dt>{t('item.category')}</dt>
        <dd>{item.category_name || t('item.noCategory')}</dd>

        <dt>{t('item.url')}</dt>
        <dd>{item.url ? <a href={item.url} target="_blank" rel="noreferrer noopener">{item.url}</a> : '—'}</dd>

        <dt>{t('item.notes')}</dt>
        <dd>{item.notes || '—'}</dd>

        <dt>{t('item.created')}</dt>
        <dd>{fmt(item.created_at)}</dd>

        <dt>{t('item.changed')}</dt>
        <dd>{fmt(item.updated_at)}</dd>
      </dl>

      <div className="actions">
        {/* navigate(-1) – шаг назад по истории, как кнопка «Назад» в браузере */}
        <button type="button" className="btn btn-ghost" onClick={() => navigate(-1)}>{t('common.back')}</button>
        {/* редактирование осталось на серверной странице, поэтому обычная ссылка с перезагрузкой */}
        <a className="btn" href={`/item/${item.id}/edit`}>{t('common.edit')}</a>
      </div>
    </article>
  );
}
