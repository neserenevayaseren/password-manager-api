// Статистика запросов к БД в рамках одного HTTP-запроса (для диагностики медленных страниц):
// сколько было запросов и сколько времени они заняли.
const { AsyncLocalStorage } = require('async_hooks');

const als = new AsyncLocalStorage();

function run(fn) {
    return als.run({ queries: 0, dbMs: 0, slowest: null }, fn);
}

function add(ms, text) {
    const s = als.getStore();
    if (!s) return;
    s.queries += 1;
    s.dbMs += ms;
    if (!s.slowest || ms > s.slowest.ms) s.slowest = { ms, text };
}

function get() {
    return als.getStore() || { queries: 0, dbMs: 0, slowest: null };
}

module.exports = { run, add, get };
