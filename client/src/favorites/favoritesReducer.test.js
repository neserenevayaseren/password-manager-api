// Тесты редьюсера без React: node --test (npm run test в папке client)
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  favoritesReducer as reduce, initialState, hydrate, loadSuccess, loadFailure, syncError,
  addFavorite, removeFavorite, moveFavorite, clearFavorites, resetFavorites,
} from './favoritesReducer.js';

const item = id => ({ id, title: `Сайт ${id}`, username: `user${id}`, category_name: null });
const withItems = (...ids) => ids.reduce((s, id) => reduce(s, addFavorite(item(id))), initialState);
const ids = s => s.items.map(i => i.id);

// замороженное состояние: любая мутация в редьюсере выбросит TypeError (strict mode в ESM)
const freeze = s => Object.freeze({ ...s, items: Object.freeze(s.items.map(Object.freeze)) });

test('ADD добавляет запись в конец', () => {
  assert.deepEqual(ids(withItems(1, 2, 3)), [1, 2, 3]);
});

test('ADD не дублирует запись, которая уже в избранном', () => {
  const s = withItems(1, 2);
  assert.equal(reduce(s, addFavorite(item(2))), s);              // тот же объект – перерисовки не будет
});

test('ADD приводит id и поля к нужным типам', () => {
  const s = reduce(initialState, addFavorite({ id: '5', title: 'X' }));
  assert.deepEqual(s.items[0], { id: 5, title: 'X', username: '', category_name: null });
});

test('REMOVE удаляет запись, а для отсутствующей возвращает прежнее состояние', () => {
  const s = withItems(1, 2, 3);
  assert.deepEqual(ids(reduce(s, removeFavorite(2))), [1, 3]);
  assert.equal(reduce(s, removeFavorite(99)), s);
});

test('MOVE меняет порядок и не выходит за границы списка', () => {
  const s = withItems(1, 2, 3);
  assert.deepEqual(ids(reduce(s, moveFavorite(2, 'up'))), [2, 1, 3]);
  assert.deepEqual(ids(reduce(s, moveFavorite(2, 'down'))), [1, 3, 2]);
  assert.equal(reduce(s, moveFavorite(1, 'up')), s);
  assert.equal(reduce(s, moveFavorite(3, 'down')), s);
  assert.equal(reduce(s, moveFavorite(99, 'up')), s);
});

test('CLEAR очищает список, пустой список не меняется', () => {
  assert.deepEqual(reduce(withItems(1, 2), clearFavorites()).items, []);
  assert.equal(reduce(initialState, clearFavorites()), initialState);
});

test('RESET возвращает начальное состояние', () => {
  assert.equal(reduce(withItems(1, 2), resetFavorites()), initialState);
});

test('редьюсер не мутирует состояние', () => {
  const s = freeze(withItems(1, 2, 3));
  assert.doesNotThrow(() => {
    reduce(s, addFavorite(item(4)));
    reduce(s, removeFavorite(1));
    reduce(s, moveFavorite(2, 'down'));
    reduce(s, clearFavorites());
  });
  assert.deepEqual(ids(s), [1, 2, 3]);
});

test('HYDRATE и LOAD_SUCCESS: порядок как в источнике, мусор отбрасывается', () => {
  const h = reduce(initialState, hydrate(7, [item(3), item(1), { id: 'abc' }, null].filter(Boolean)));
  assert.equal(h.owner, 7);
  assert.equal(h.status, 'loading');
  assert.deepEqual(ids(h), [3, 1]);
  const l = reduce(h, loadSuccess([item(2), item(3)]));
  assert.deepEqual(ids(l), [2, 3]);
  assert.equal(l.status, 'ready');
  assert.deepEqual(ids(reduce(h, loadSuccess('не массив'))), []);
});

test('LOAD_FAILURE и SYNC_ERROR сохраняют список и записывают ошибку', () => {
  const s = withItems(1);
  const f = reduce(s, loadFailure('нет сети'));
  assert.equal(f.status, 'error');
  assert.equal(f.error, 'нет сети');
  assert.deepEqual(ids(f), [1]);
  assert.equal(reduce(s, syncError('отклонено')).error, 'отклонено');
});

test('неизвестное действие возвращает то же состояние', () => {
  const s = withItems(1);
  assert.equal(reduce(s, { type: 'что-то' }), s);
});
