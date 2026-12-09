
const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const {
    getUserById, getUserByEmail, getUserCredentials, updateUserPasswordHash, setUserEmail, deleteUser, logToDb,
} = require('../db');
const { limiters, formatWait } = require('../utils/throttle');
const { validatePassword, validateEmail } = require('../utils/accountRules');
const { destroyUserSessions } = require('../utils/sessions');
const { hashPassword, verifyPassword } = require('../utils/passwordHash');

router.use(requireAuth);

function logSecurity(method, url, type, details) {
    logToDb(method, url, type, details).catch(err => console.warn('⚠️  Журнал недоступен:', err.message));
}

async function renderProfile(req, res, status, extra = {}) {
    const profile = await getUserById(req.user.id);
    res.status(status).render('profile', { user: req.user, profile, section: '', ...extra });
}


async function checkCurrentPassword(req, res) {
    const key = `user:${req.user.id}`;
    const attempt = limiters.sensitive.consume(key);
    if (!attempt.allowed) {
        res.set('Retry-After', String(attempt.retryAfterSec));
        return { status: 429, error: `Слишком много неверных попыток. Повторите через ${formatWait(attempt.retryAfterSec)}` };
    }
    const current = String((req.body && req.body.current_password) || '');
    const cred = await getUserCredentials(req.user.id);
    if (!current || !cred || !(await verifyPassword(cred.username, current, cred.master_password_hash, cred.pwd_scheme))) {
        return { status: 400, error: 'Неверный текущий пароль' };
    }
    limiters.sensitive.clear(key);
    req.credentialsLogin = cred.username;      
    return null;
}

router.get('/profile', async (req, res, next) => {
    try {
        await renderProfile(req, res, 200);
    } catch (err) {
        next(err);
    }
});

router.post('/profile/email', async (req, res, next) => {
    try {
        const show = (status, errors) => renderProfile(req, res, status, {
            errors, section: 'email', emailValue: String((req.body && req.body.email) || '').trim()
        });

        const { errors, email } = validateEmail(req.body && req.body.email);
        if (errors.length > 0) return await show(400, errors);

        const other = await getUserByEmail(email);
        if (other && other.id !== req.user.id) {
            return await show(400, ['Этот e-mail уже используется']);
        }

        try {
            await setUserEmail(req.user.id, email);
        } catch (err) {
            if (err.code === '23505') return await show(400, ['Этот e-mail уже используется']);
            throw err;
        }

        logSecurity('POST', '/profile/email', 'EMAIL_CHANGED', `Изменён e-mail: user=${req.user.id}`);
        req.session.flash = { type: 'success', text: 'E-mail сохранён. Теперь пароль можно восстановить по коду из письма.' };
        res.redirect('/profile');
    } catch (err) {
        next(err);
    }
});

router.post('/profile/password', async (req, res, next) => {
    try {
        const show = (status, errors) => renderProfile(req, res, status, { errors, section: 'password' });

        const denied = await checkCurrentPassword(req, res);
        if (denied) return await show(denied.status, [denied.error]);

        const current = String(req.body.current_password || '');
        const next1 = String(req.body.new_password || '');
        const next2 = String(req.body.new_password_confirm || '');

        const errors = validatePassword(next1, 'Новый пароль');
        if (errors.length === 0 && next1 !== next2) errors.push('Пароли не совпадают');
        if (errors.length === 0 && next1 === current) errors.push('Новый пароль должен отличаться от текущего');
        if (errors.length > 0) return await show(400, errors);


        await updateUserPasswordHash(req.user.id, await hashPassword(req.credentialsLogin, next1));

        await destroyUserSessions(req.sessionStore, req.user.id, req.sessionID);
        logSecurity('POST', '/profile/password', 'PASSWORD_CHANGED', `Изменён пароль: user=${req.user.id}`);

        req.session.flash = { type: 'success', text: 'Пароль изменён. На других вкладках и устройствах выполнен выход.' };
        res.redirect('/profile');
    } catch (err) {
        next(err);
    }
});


router.post('/profile/delete', async (req, res, next) => {
    try {
        const show = (status, errors) => renderProfile(req, res, status, { errors, section: 'delete' });

        const denied = await checkCurrentPassword(req, res);
        if (denied) return await show(denied.status, [denied.error]);

        const userId = req.user.id;
        const username = req.user.name;
        await deleteUser(userId);
    
        await destroyUserSessions(req.sessionStore, userId);
        logSecurity('POST', '/profile/delete', 'ACCOUNT_DELETED', `Аккаунт удалён: user=${userId} (${username})`);

        req.session.regenerate(err => {
            if (err) return next(err);
            req.session.flash = { type: 'success', text: 'Аккаунт и все его данные удалены.' };
            res.redirect('/register');
        });
    } catch (err) {
        next(err);
    }
});

module.exports = router;
