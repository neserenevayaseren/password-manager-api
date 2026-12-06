import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef } from 'react';
import { api } from '../api.js';
import { useAuth } from '../auth/AuthContext.jsx';
import {
  favoritesReducer, initialState, hydrate, loadStart, loadSuccess, loadFailure, syncError,
  addFavorite, removeFavorite, moveFavorite, clearFavorites, resetFavorites,
} from './favoritesReducer.js';

// Контекст №2: избранное (бизнес-логика проекта) на useReducer.
// Источник правды – таблица favorites в PostgreSQL; localStorage хранит копию, чтобы список
// появлялся сразу при загрузке страницы, ещё до ответа сервера.
//
// Контекст разделён на два, чтобы не перерисовывать лишнее:
//   FavoritesStateContext   – состояние (меняется при каждом действии);
//   FavoritesActionsContext – функции и dispatch (объект создаётся один раз и не меняется).
// Компонент, которому нужны только кнопки, подписывается на второй и не перерисовывается при смене списка.
const FavoritesStateContext = createContext(null);
const FavoritesActionsContext = createContext(null);

const cacheKey = userId => `pm.favorites.${userId}`;      // отдельный ключ на каждого пользователя
function readCache(userId) {
  try {
    const list = JSON.parse(localStorage.getItem(cacheKey(userId)));
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function FavoritesProvider({ children }) {
  const { user } = useAuth();
  const userId = user ? user.id : null;

  const [state, dispatch] = useReducer(favoritesReducer, initialState);

  const stateRef = useRef(state);
  const userIdRef = useRef(userId);
  const queueRef = useRef(Promise.resolve());
  stateRef.current = state;
  userIdRef.current = userId;

  // загрузка списка с сервера
  const reload = useCallback(async () => {
    const id = userIdRef.current;
    if (!id) return;
    dispatch(loadStart());
    try {
      const data = await api('/web/favorites');
      if (userIdRef.current === id) dispatch(loadSuccess(data.favorites));
    } catch (err) {
      if (userIdRef.current === id) dispatch(loadFailure(err.message));
    }
  }, []);

  // вошёл другой пользователь → показываем его копию из localStorage и загружаем актуальный список;
  // вышел → состояние сбрасывается, чужие записи не остаются в памяти
  useEffect(() => {
    if (!userId) {
      dispatch(resetFavorites());
      return;
    }
    dispatch(hydrate(userId, readCache(userId)));
    reload();
  }, [userId, reload]);

  // сохраняем копию при каждом изменении списка (и только для владельца и после первой загрузки)
  useEffect(() => {
    if (!userId || state.owner !== userId || state.status !== 'ready') return;
    try { localStorage.setItem(cacheKey(userId), JSON.stringify(state.items)); } catch { /* хранилище недоступно */ }
  }, [userId, state.owner, state.status, state.items]);

  // Запросы к серверу выполняются по очереди (два быстрых клика не обгонят друг друга).
  // Если сервер отклонил изменение – возвращаем список к тому, что хранится в БД, и показываем ошибку.
  const enqueue = useCallback(request => {
    queueRef.current = queueRef.current.then(request).catch(async err => {
      await reload();
      dispatch(syncError(err.message));
    });
    return queueRef.current;
  }, []);

  const actions = useMemo(() => {
    const add = item => {
      dispatch(addFavorite(item));                                          // сначала экран (оптимистично)…
      return enqueue(() => api(`/web/favorites/${item.id}`, { method: 'POST', body: {} }));   // …потом БД
    };
    const remove = id => {
      dispatch(removeFavorite(id));
      return enqueue(() => api(`/web/favorites/${id}`, { method: 'DELETE', body: {} }));
    };
    const toggle = item =>
      stateRef.current.items.some(i => i.id === Number(item.id)) ? remove(Number(item.id)) : add(item);
    const move = (id, direction) => {
      // новый порядок считаем тем же редьюсером, чтобы отправить на сервер ровно то, что видно на экране
      const next = favoritesReducer(stateRef.current, moveFavorite(id, direction));
      if (next === stateRef.current) return Promise.resolve();            // крайняя позиция
      dispatch(moveFavorite(id, direction));
      const ids = next.items.map(i => i.id);
      return enqueue(() => api('/web/favorites/order', { method: 'PUT', body: { ids } }));
    };
    const clear = () => {
      dispatch(clearFavorites());
      return enqueue(() => api('/web/favorites', { method: 'DELETE', body: {} }));
    };
    return { dispatch, add, remove, toggle, move, clear };
  }, [enqueue]);

  return (
    <FavoritesStateContext.Provider value={state}>
      <FavoritesActionsContext.Provider value={actions}>{children}</FavoritesActionsContext.Provider>
    </FavoritesStateContext.Provider>
  );
}

// Состояние: { items, status, error, owner }
export function useFavorites() {
  const ctx = useContext(FavoritesStateContext);
  if (!ctx) throw new Error('useFavorites нужно вызывать внутри <FavoritesProvider>');
  return ctx;
}

// Только действия и dispatch: компонент не подписан на состояние
export function useFavoriteActions() {
  const ctx = useContext(FavoritesActionsContext);
  if (!ctx) throw new Error('useFavoriteActions нужно вызывать внутри <FavoritesProvider>');
  return ctx;
}

// «Селектор»: компонент получает готовое булево значение для одной записи
export function useIsFavorite(id) {
  const { items } = useFavorites();
  return items.some(i => i.id === Number(id));
}
