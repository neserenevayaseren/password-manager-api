// JSON-эндпоинты состояния для React-клиента (ПЗ4): избранное и настройки интерфейса.
// Доступны только вошедшему пользователю (сессия в cookie), данные берутся по user_id из сессии.
//   GET    /web/favorites          – список в сохранённом порядке
//   POST   /web/favorites/:id      – добавить запись в избранное
//   DELETE /web/favorites/:id      – убрать запись
//   PUT    /web/favorites/order    – новый порядок { ids: [..] }
//   DELETE /web/favorites          – очистить избранное
//   GET    /web/settings           – тема и язык (settings: null, если ещё не сохранялись)
//   PUT    /web/settings           – сохранить { theme?, language? }
const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const model = require('../models/stateModel');

const parseJson = express.json({ limit: '10kb' });
// Изменяющие запросы принимаются только как JSON (fetch): обычная форма с чужого сайта их не отправит
const jsonOnly = (req, res, next) =>
    req.is('application/json') ? next() : res.status(415).json({ error: 'unsupported_media_type' });
const mutating = [requireAuth, jsonOnly, parseJson];

const THEMES = ['light', 'dark'];
const LANGUAGES = ['ru', 'en'];
const isId = v => Number.isInteger(v) && v > 0;
const noStore = res => res.set('Cache-Control', 'no-store');

async function sendList(req, res, status = 200) {
    noStore(res);
    res.status(status).json({ favorites: await model.listFavorites(req.user.id) });
}

router.get('/web/favorites', requireAuth, async (req, res, next) => {
    try { await sendList(req, res); } catch (err) { next(err); }
});

// порядок объявления важен: «order» не должен совпасть с :id
router.put('/web/favorites/order', ...mutating, async (req, res, next) => {
    try {
        const ids = req.body && req.body.ids;
        if (!Array.isArray(ids) || ids.length > 1000 || !ids.every(isId) || new Set(ids).size !== ids.length) {
            return res.status(400).json({ error: 'Некорректный список ids' });
        }
        if (!(await model.setFavoritesOrder(req.user.id, ids))) {
            return res.status(409).json({ error: 'Список избранного изменился, обновите страницу' });
        }
        await sendList(req, res);
    } catch (err) { next(err); }
});

router.post('/web/favorites/:id', ...mutating, async (req, res, next) => {
    try {
        if (!/^\d+$/.test(req.params.id)) return res.status(404).json({ error: 'not_found' });
        if (!(await model.addFavorite(req.user.id, parseInt(req.params.id, 10)))) {
            return res.status(404).json({ error: 'not_found' });
        }
        await sendList(req, res, 201);
    } catch (err) { next(err); }
});

router.delete('/web/favorites/:id', ...mutating, async (req, res, next) => {
    try {
        if (!/^\d+$/.test(req.params.id)) return res.status(404).json({ error: 'not_found' });
        await model.removeFavorite(req.user.id, parseInt(req.params.id, 10));   // повторное удаление не ошибка
        await sendList(req, res);
    } catch (err) { next(err); }
});

router.delete('/web/favorites', ...mutating, async (req, res, next) => {
    try {
        await model.clearFavorites(req.user.id);
        await sendList(req, res);
    } catch (err) { next(err); }
});

router.get('/web/settings', requireAuth, async (req, res, next) => {
    try {
        noStore(res);
        res.json({ settings: await model.getSettings(req.user.id) });
    } catch (err) { next(err); }
});

router.put('/web/settings', ...mutating, async (req, res, next) => {
    try {
        const { theme, language } = req.body || {};
        if (theme === undefined && language === undefined) {
            return res.status(400).json({ error: 'Передайте theme и/или language' });
        }
        if (theme !== undefined && !THEMES.includes(theme)) {
            return res.status(400).json({ error: `theme: одно из ${THEMES.join(', ')}` });
        }
        if (language !== undefined && !LANGUAGES.includes(language)) {
            return res.status(400).json({ error: `language: одно из ${LANGUAGES.join(', ')}` });
        }
        noStore(res);
        res.json({ settings: await model.saveSettings(req.user.id, { theme, language }) });
    } catch (err) { next(err); }
});

module.exports = router;
