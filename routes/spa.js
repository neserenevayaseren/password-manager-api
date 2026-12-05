// JSON-авторизация для React-клиента (ПЗ3): тот же вход, что и у EJS-страниц,
// те же пользователи в PostgreSQL и та же сессия в cookie, но ответы в формате JSON.
//   GET  /web/auth/me      – кто сейчас вошёл (или 401)
//   POST /web/auth/login   – вход по логину и паролю
//   POST /web/auth/logout  – выход
const express = require('express');
const router = express.Router();
const { getUserByUsername, updateUserPasswordHash, logToDb } = require('../db');
const { hashCredentials, verifyCredentials } = require('../utils/credentials');
const { limiters, formatWait } = require('../utils/throttle');

const json = express.json({ limit: '10kb' });

// Новая сессия после входа (защита от подмены идентификатора сессии)
function startSession(req, user) {
    return new Promise((resolve, reject) => {
        req.session.regenerate(err => {
            if (err) return reject(err);
            req.session.userId = user.id;
            req.session.username = user.username;
            req.session.save(err2 => (err2 ? reject(err2) : resolve()));
        });
    });
}

router.get('/web/auth/me', (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (!req.user) return res.status(401).json({ error: 'unauthorized' });
    res.json({ user: { id: req.user.id, username: req.user.name, role: req.user.role } });
});

router.post('/web/auth/login', json, async (req, res, next) => {
    try {
        res.set('Cache-Control', 'no-store');
        const fail = (status, message) => res.status(status).json({ error: message });

        const username = String((req.body && req.body.username) || '').trim();
        const password = String((req.body && req.body.password) || '');
        if (!username || !password) return fail(400, 'Введите логин и пароль');
        if (username.length > 100 || password.length > 200) return fail(401, 'Неверный логин или пароль');

        // те же ограничения на перебор, что и у формы входа
        const pairKey = `${req.ip}|${username.toLowerCase()}`;
        const pair = limiters.loginPair.consume(pairKey);
        const ip = pair.allowed ? limiters.loginIp.consume(req.ip) : null;
        if (!pair.allowed || !ip.allowed) {
            if (pair.allowed) limiters.loginPair.refund(pairKey);
            const sec = pair.allowed ? ip.retryAfterSec : pair.retryAfterSec;
            res.set('Retry-After', String(sec));
            logToDb('POST', '/web/auth/login', 'LOGIN_LOCKED', `Блокировка входа (SPA): ip=${req.ip}, логин=${username}`).catch(() => {});
            return fail(429, `Слишком много неудачных попыток входа. Повторите через ${formatWait(sec)}`);
        }

        const found = await getUserByUsername(username);
        const check = await verifyCredentials(username, password, found ? found.master_password_hash : null);
        if (!found || !check.ok) {
            let message = 'Неверный логин или пароль';
            if (pair.remaining === 0) message += '. Попытки закончились: следующая неудача заблокирует вход';
            else if (pair.remaining <= 2) message += `. Осталось попыток: ${pair.remaining}`;
            return fail(401, message);
        }

        limiters.loginPair.clear(pairKey);
        limiters.loginIp.refund(req.ip);
        if (check.upgrade) await updateUserPasswordHash(found.id, await hashCredentials(found.username, password));
        await startSession(req, found);
        logToDb('POST', '/web/auth/login', 'LOGIN', `Вход через React-клиент: user=${found.id}`).catch(() => {});
        res.json({ user: { id: found.id, username: found.username, role: 'user' } });
    } catch (err) {
        next(err);
    }
});

router.post('/web/auth/logout', (req, res, next) => {
    // только запросы fetch с JSON: обычная форма с чужого сайта сессию не завершит
    if (!req.is('application/json')) return res.status(415).json({ error: 'unsupported_media_type' });
    if (!req.session) return res.json({ ok: true });
    req.session.destroy(err => {
        if (err) return next(err);
        res.clearCookie('pm.sid');
        res.json({ ok: true });
    });
});

module.exports = router;
