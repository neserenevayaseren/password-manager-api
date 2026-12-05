import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { api, ApiError } from '../api.js';

const fmt = value => (value ? new Date(value).toLocaleString('ru-RU') : '—');

export default function ItemDetail() {
  // динамический сегмент :id из маршрута /catalog/:id
  const { id } = useParams();
  const navigate = useNavigate();

  const [item, setItem] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [copied, setCopied] = useState(false);

  const validId = /^\d+$/.test(id);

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
      setError('Не удалось скопировать пароль');
    }
  }

  if (error) return <p className="error">{error}</p>;
  if (!item) return <p className="muted">Загрузка…</p>;

  return (
    <article className="card">
      <p><Link to="/catalog">← К каталогу</Link></p>
      <h2>{item.title}</h2>

      <dl className="props">
        <dt>Логин</dt>
        <dd>{item.username}</dd>

        <dt>Пароль</dt>
        <dd>
          <code>{showPassword ? item.password : '••••••••••'}</code>{' '}
          <button type="button" className="btn btn-small btn-ghost" onClick={() => setShowPassword(v => !v)}>
            {showPassword ? 'Скрыть' : 'Показать'}
          </button>{' '}
          <button type="button" className="btn btn-small btn-ghost" onClick={copyPassword}>
            {copied ? 'Скопировано' : 'Копировать'}
          </button>
        </dd>

        <dt>Категория</dt>
        <dd>{item.category_name || 'без категории'}</dd>

        <dt>Ссылка</dt>
        <dd>{item.url ? <a href={item.url} target="_blank" rel="noreferrer noopener">{item.url}</a> : '—'}</dd>

        <dt>Заметки</dt>
        <dd>{item.notes || '—'}</dd>

        <dt>Создана</dt>
        <dd>{fmt(item.created_at)}</dd>

        <dt>Изменена</dt>
        <dd>{fmt(item.updated_at)}</dd>
      </dl>

      <div className="actions">
        {/* navigate(-1) – шаг назад по истории, как кнопка «Назад» в браузере */}
        <button type="button" className="btn btn-ghost" onClick={() => navigate(-1)}>Назад</button>
        {/* редактирование осталось на серверной странице, поэтому обычная ссылка с перезагрузкой */}
        <a className="btn" href={`/item/${item.id}/edit`}>Редактировать</a>
      </div>
    </article>
  );
}
