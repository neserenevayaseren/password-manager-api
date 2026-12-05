import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';

const SORTS = [
  ['new', 'Сначала новые'],
  ['title_asc', 'Название А–Я'],
  ['title_desc', 'Название Я–А'],
];

export default function CatalogList() {
  // фильтры живут в адресной строке: /catalog?q=git&category=2&sort=title_asc
  const [params, setParams] = useSearchParams();
  const q = params.get('q') || '';
  const category = params.get('category') || '';
  const sort = params.get('sort') || 'new';

  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // категории для фильтра загружаются один раз
  useEffect(() => {
    api('/web/categories').then(d => setCategories(d.categories)).catch(() => {});
  }, []);

  // список перезагружается при каждом изменении параметров адреса
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const query = new URLSearchParams({ limit: '500', sort });
    if (q) query.set('q', q);
    if (category) query.set('category', category);

    api(`/web/items?${query}`)
      .then(d => {
        if (cancelled) return;
        setItems(d.items);
        setTotal(d.total);
        setError('');
      })
      .catch(err => !cancelled && setError(err.message))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [q, category, sort]);

  // меняем один параметр, остальные сохраняем; пустое значение убираем из адреса
  function setParam(name, value) {
    const next = new URLSearchParams(params);
    if (value) next.set(name, value);
    else next.delete(name);
    setParams(next, { replace: true });
  }

  return (
    <>

      <div className="filters">
        <input type="search" placeholder="Поиск по началу названия" value={q}
               onChange={e => setParam('q', e.target.value)} />
        <select value={category} onChange={e => setParam('category', e.target.value)}>
          <option value="">Все категории</option>
          <option value="none">Без категории</option>
          {categories.map(c => (
            <option key={c.id} value={c.id}>{c.name} ({c.items_count})</option>
          ))}
        </select>
        <select value={sort} onChange={e => setParam('sort', e.target.value)}>
          {SORTS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>

      {error && <p className="error">{error}</p>}
      {loading && <p className="muted">Загрузка…</p>}

      {!loading && !error && (
        <>
          <p className="muted">Найдено записей: {total}</p>
          {items.length === 0 ? (
            <p className="card">Записей нет. Добавить запись можно в <a href="/add">основном интерфейсе</a>.</p>
          ) : (
            <ul className="grid">
              {items.map(item => (
                <li key={item.id} className="card item">
                  {/* ссылка на динамический маршрут /catalog/:id */}
                  <Link to={`/catalog/${item.id}`} className="item-title">{item.title}</Link>
                  <span className="muted">{item.username}</span>
                  {item.category_name && <span className="tag">{item.category_name}</span>}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </>
  );
}
