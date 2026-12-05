// JSON-эндпоинты для страниц интерфейса и поток событий для автообновления вкладок.
const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const { getPasswordsPage, getPasswordById, getAllCategoriesWithCount } = require('../db');
const events = require('../events');

const SORTS = ['new', 'title_asc', 'title_desc'];

// Список записей текущего пользователя: ?limit=5&sort=new&category=&q=
router.get('/web/items', requireAuth, async (req, res, next) => {
    try {
        let limit = parseInt(req.query.limit, 10);
        if (isNaN(limit) || limit < 1) limit = 5;
        limit = Math.min(limit, 500);

        const sort = SORTS.includes(req.query.sort) ? req.query.sort : 'new';

        let category = '';
        if (req.query.category === 'none') category = 'none';
        else if (/^\d+$/.test(String(req.query.category || ''))) category = parseInt(req.query.category, 10);

        const search = String(req.query.q || '').trim().slice(0, 100);

        const { rows, total } = await getPasswordsPage(req.user.id, { search, category, sort, limit });
        res.set('Cache-Control', 'no-store');
        res.json({ items: rows, total });
    } catch (err) {
        next(err);
    }
});

// Одна запись (для автообновления страницы записи / редактирования)
router.get('/web/items/:id', requireAuth, async (req, res, next) => {
    try {
        const id = parseInt(req.params.id, 10);
        if (isNaN(id)) return res.status(404).json({ error: 'not_found' });

        const item = await getPasswordById(id, req.user.id);
        if (!item) return res.status(404).json({ error: 'not_found' });

        res.set('Cache-Control', 'no-store');
        res.json({ item });
    } catch (err) {
        next(err);
    }
});

// Категории текущего пользователя со счётчиком записей
router.get('/web/categories', requireAuth, async (req, res, next) => {
    try {
        res.set('Cache-Control', 'no-store');
        res.json({ categories: await getAllCategoriesWithCount(req.user.id) });
    } catch (err) {
        next(err);
    }
});

// Поток событий: страница держит это соединение открытым и получает уведомления
router.get('/events', requireAuth, (req, res) => {
    const userId = req.user.id;

    res.set({
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        'Connection': 'keep-alive',
        'X-Accel-Buffering': 'no',
    });
    res.flushHeaders();
    res.write('retry: 3000\n\n');

    events.subscribe(userId, res);

    // «пульс», чтобы соединение не закрывалось из-за простоя
    const heartbeat = setInterval(() => res.write(': ping\n\n'), 25000);

    req.on('close', () => {
        clearInterval(heartbeat);
        events.unsubscribe(userId, res);
    });
});

module.exports = router;
