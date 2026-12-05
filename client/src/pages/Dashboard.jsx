import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from '../auth/AuthContext.jsx';

// Личный кабинет: защищённая страница (доступна только после входа, см. PrivateRoute в App.jsx)
export default function Dashboard() {
  const { user } = useAuth();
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
  if (!data) return <p className="muted">Загрузка…</p>;

  const empty = data.categories.filter(c => c.items_count === 0).length;

  return (
    <section>
      <h1>Личный кабинет</h1>
      <p>Здравствуйте, <b>{user.username}</b>!</p>

      <div className="actions">
        <a className="btn" href="/add">+ Добавить запись</a>
        <a className="btn btn-ghost" href="/profile">Профиль и пароль</a>
      </div>

      <div className="stats">
        <div className="card stat"><b>{data.total}</b><span>записей</span></div>
        <div className="card stat"><b>{data.categories.length}</b><span>категорий</span></div>
        <div className="card stat"><b>{empty}</b><span>пустых категорий</span></div>
      </div>

      <div className="two-col">
        <div className="card">
          <h2>Категории</h2>
          {data.categories.length === 0 ? <p className="muted">Категорий пока нет.</p> : (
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
          <h2>Последние записи</h2>
          {data.recent.length === 0 ? <p className="muted">Записей пока нет.</p> : (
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
      </div>
    </section>
  );
}
