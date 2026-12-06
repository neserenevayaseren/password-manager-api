// Редьюсер избранного: чистая функция (state, action) → новое состояние.
// Не зависит от React, поэтому проверяется обычным тестом: npm run test (папка client).
//
// Состояние:
//   owner  – id пользователя, чьё избранное лежит в items (защита от смешивания аккаунтов)
//   items  – записи в порядке показа: { id, title, username, category_name }
//   status – 'idle' | 'loading' | 'ready' | 'error' (состояние загрузки с сервера)
//   error  – текст последней ошибки или null

export const initialState = { owner: null, items: [], status: 'idle', error: null };

// ---------- типы действий ----------
export const HYDRATE = 'favorites/hydrate';          // восстановление из localStorage
export const LOAD_START = 'favorites/loadStart';
export const LOAD_SUCCESS = 'favorites/loadSuccess'; // список пришёл с сервера
export const LOAD_FAILURE = 'favorites/loadFailure';
export const SYNC_ERROR = 'favorites/syncError';     // сервер отклонил изменение
export const ADD = 'favorites/add';
export const REMOVE = 'favorites/remove';
export const MOVE = 'favorites/move';                // сдвиг на одну позицию вверх/вниз
export const CLEAR = 'favorites/clear';
export const RESET = 'favorites/reset';              // сброс при выходе из аккаунта

// ---------- action creators: функции, собирающие объект действия ----------
export const hydrate = (userId, items) => ({ type: HYDRATE, userId, items });
export const loadStart = () => ({ type: LOAD_START });
export const loadSuccess = items => ({ type: LOAD_SUCCESS, items });
export const loadFailure = error => ({ type: LOAD_FAILURE, error });
export const syncError = error => ({ type: SYNC_ERROR, error });
export const addFavorite = item => ({ type: ADD, item });
export const removeFavorite = id => ({ type: REMOVE, id });
export const moveFavorite = (id, direction) => ({ type: MOVE, id, direction });   // 'up' | 'down'
export const clearFavorites = () => ({ type: CLEAR });
export const resetFavorites = () => ({ type: RESET });

// В состояние попадают только нужные поля с нужными типами (данные с сервера и из localStorage не доверенные)
const normalize = it => ({
  id: Number(it.id),
  title: String(it.title ?? ''),
  username: String(it.username ?? ''),
  category_name: it.category_name ?? null,
});
const normalizeList = list => (Array.isArray(list) ? list.map(normalize).filter(i => Number.isInteger(i.id)) : []);

export function favoritesReducer(state, action) {
  switch (action.type) {
    case HYDRATE:
      return { ...state, owner: action.userId, items: normalizeList(action.items), status: 'loading', error: null };

    case LOAD_START:
      return { ...state, status: 'loading', error: null };

    case LOAD_SUCCESS:
      return { ...state, items: normalizeList(action.items), status: 'ready', error: null };

    case LOAD_FAILURE:
      return { ...state, status: 'error', error: action.error };

    case SYNC_ERROR:
      return { ...state, error: action.error };

    case ADD: {
      const item = normalize(action.item);
      // действие зависит от текущего состояния: запись, которая уже в избранном, второй раз не добавляется
      if (state.items.some(i => i.id === item.id)) return state;
      return { ...state, items: [...state.items, item] };      // новый массив, старый не меняется
    }

    case REMOVE: {
      const items = state.items.filter(i => i.id !== action.id);
      return items.length === state.items.length ? state : { ...state, items };
    }

    case MOVE: {
      const from = state.items.findIndex(i => i.id === action.id);
      const to = from + (action.direction === 'up' ? -1 : 1);
      if (from < 0 || to < 0 || to >= state.items.length) return state;   // крайняя позиция: ничего не меняется
      const items = [...state.items];
      [items[from], items[to]] = [items[to], items[from]];
      return { ...state, items };
    }

    case CLEAR:
      return state.items.length === 0 ? state : { ...state, items: [] };

    case RESET:
      return initialState;

    default:
      return state;     // неизвестное действие: то же самое состояние (тот же объект)
  }
}
