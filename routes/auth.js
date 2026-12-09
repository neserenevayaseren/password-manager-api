const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const {
    createUser, getUserByUsername, getUserByEmail, getUserByLoginOrEmail, getUserById,
    createResetCode, verifyResetCode, updateUserPasswordHash, logToDb,
} = require('../db');
const { hashResetCode } = require('../utils/crypto');
const { hashPassword, verifyPassword, CURRENT_SCHEME } = require('../utils/passwordHash');
const { limiters, formatWait } = require('../utils/throttle');
const { validateUsername, validatePassword, validateEmail } = require('../utils/accountRules');
const { destroyUserSessions } = require('../utils/sessions');
const mailer = require('../utils/mailer');

const CODE_TTL_MIN = 10;             
const VERIFIED_TTL_MS = 10 * 60 * 1000;    

 
function logSecurity(method, url, type, details) {
    logToDb(method, url, type, details).catch(err => console.warn('⚠️  Журнал недоступен:', err.message));
}

 
function validateRegistration(body) {
    const username = String((body && body.username) || '').trim();
    const password = String((body && body.password) || '');
    const emailCheck = validateEmail(body && body.email);

    const errors = [
        ...validateUsername(username),
        ...validatePassword(password),
        ...emailCheck.errors,
    ];
    return { errors, username, password, email: emailCheck.email };
}

 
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

 
const noStore = (req, res, next) => { res.set('Cache-Control', 'no-store'); next(); };

router.get('/login', noStore, (req, res) => {
    if (req.user) return res.redirect('/');
    res.render('login', { user: res.locals.user });
});

router.post('/login', async (req, res, next) => {
    try {
        const username = String((req.body && req.body.username) || '').trim();
        const password = String((req.body && req.body.password) || '');
        const fail = (message, status = 401) => res.status(status).render('login', {
            user: res.locals.user,
            errors: [message],
            values: { username }
        });

        if (username.length === 0 || password.length === 0) {
            return fail('Введите логин и пароль');
        }
        if (username.length > 100 || password.length > 200) {
            return fail('Неверный логин или пароль');
        }

 
        const pairKey = `${req.ip}|${username.toLowerCase()}`;
        const pair = limiters.loginPair.consume(pairKey);
        const ip = pair.allowed ? limiters.loginIp.consume(req.ip) : null;
        if (!pair.allowed || !ip.allowed) {
            if (pair.allowed) limiters.loginPair.refund(pairKey);
            const wait = formatWait(pair.allowed ? ip.retryAfterSec : pair.retryAfterSec);
            logSecurity('POST', '/login', 'LOGIN_LOCKED', `Блокировка входа: ip=${req.ip}, логин=${username}`);
            res.set('Retry-After', String(pair.allowed ? ip.retryAfterSec : pair.retryAfterSec));
            return fail(`Слишком много неудачных попыток входа. Повторите через ${wait}`, 429);
        }

        const found = await getUserByUsername(username);
 
        const ok = await verifyPassword(found ? found.username : username, password,
            found ? found.master_password_hash : null, found ? found.pwd_scheme : CURRENT_SCHEME);
        if (!found || !ok) {
            let message = 'Неверный логин или пароль';
            if (pair.remaining === 0) message += '. Попытки закончились: следующая неудача заблокирует вход';
            else if (pair.remaining <= 2) message += `. Осталось попыток: ${pair.remaining}`;
            return fail(message);
        }

   
        if (found.pwd_scheme !== CURRENT_SCHEME) {
            try {
                await updateUserPasswordHash(found.id, await hashPassword(found.username, password));
            } catch (err) {
                console.warn('⚠️  Не удалось обновить схему хэширования пароля:', err.message);
            }
        }

        limiters.loginPair.clear(pairKey);
        limiters.loginIp.refund(req.ip);
        await startSession(req, found);
        res.redirect('/');
    } catch (err) {
        next(err);
    }
});

 

router.get('/register', noStore, (req, res) => {
    if (req.user) return res.redirect('/');
    res.render('register', { user: res.locals.user });
});

router.post('/register', async (req, res, next) => {
    try {
        const { errors, username, password, email } = validateRegistration(req.body);

        const fail = (messages) => res.status(400).render('register', {
            user: res.locals.user,
            errors: messages,
            values: { username, email: String((req.body && req.body.email) || '').trim() }
        });

        if (errors.length > 0) return fail(errors);

        if (await getUserByUsername(username)) {
            return fail(['Пользователь с таким логином уже существует']);
        }
        if (await getUserByEmail(email)) {
            return fail(['Этот e-mail уже используется']);
        }

        const hash = await hashPassword(username, password);
        let created;
        try {
            created = await createUser(username, hash, email);
        } catch (err) {
     
            if (err.code === '23505') {
                return fail([/email/i.test(err.constraint || '')
                    ? 'Этот e-mail уже используется'
                    : 'Пользователь с таким логином уже существует']);
            }
            throw err;
        }

        await startSession(req, created);
        req.session.flash = { type: 'success', text: `Добро пожаловать, ${created.username}! Аккаунт создан.` };
        res.redirect('/');
    } catch (err) {
        next(err);
    }
});

 

function forgotStep(req) {
    const st = req.session && req.session.forgot;
    if (st && st.userId && st.verifiedUntil > Date.now()) return 3;
    if (st && st.identifier) return 2;
    return 1;
}

function renderForgot(req, res, status = 200, extra = {}) {
    const st = (req.session && req.session.forgot) || {};
    res.status(status).render('forgot', {
        user: res.locals.user,
        step: forgotStep(req),
        identifier: st.identifier || '',
        maskedEmail: st.maskedEmail || '',
        mailWarning: !mailer.isConfigured()
            ? 'На сервере не настроена почта (SMTP), поэтому письмо не отправлено: код выведен в консоль сервера.'
            : (st.delivered === false ? 'Почтовый сервер недоступен: письмо не отправлено, код выведен в консоль сервера.' : ''),
        ...extra,
    });
}

 
function maskEmail(email) {
    const [name, domain] = email.split('@');
    return `${name.slice(0, Math.min(2, name.length))}***@${domain}`;
}

 
async function sendResetCode(req, identifier) {
 
    const byIp = limiters.forgotIp.consume(req.ip);
    const byTarget = limiters.forgotTarget.consume(identifier.toLowerCase());
    if (!byIp.allowed || !byTarget.allowed) {
        return { limited: true, retryAfterSec: Math.max(byIp.retryAfterSec, byTarget.retryAfterSec) };
    }

    const found = await getUserByLoginOrEmail(identifier);
    if (!found) return { notFound: true };
    if (!found.email) return { noEmail: true };

    const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
    await createResetCode(found.id, hashResetCode(found.id, code), CODE_TTL_MIN);
    try {
        await mailer.sendMail({
            to: found.email,
            subject: `Код восстановления: ${code}`,
            text: `Здравствуйте, ${found.username}!\n\n` +
                  `Ваш код для восстановления пароля: ${code}\n\n` +
                  `Код действует ${CODE_TTL_MIN} минут. Введите его на странице восстановления.\n` +
                  'Никому не сообщайте этот код. Если вы не запрашивали восстановление, просто проигнорируйте письмо: пароль не изменится.',
            html: `<div style="font-family:Arial,sans-serif;max-width:420px;margin:0 auto;padding:24px;color:#2e2340">` +
                  `<p>Здравствуйте, <b>${escapeHtml(found.username)}</b>!</p>` +
                  `<p>Ваш код для восстановления пароля:</p>` +
                  `<p style="font-size:34px;font-weight:700;letter-spacing:8px;background:#ece4f7;border-radius:10px;padding:14px;text-align:center">${code}</p>` +
                  `<p>Код действует ${CODE_TTL_MIN} минут. Никому не сообщайте его.</p>` +
                  `<p style="color:#6b5a8c;font-size:13px">Если вы не запрашивали восстановление, просто проигнорируйте это письмо: пароль не изменится.</p></div>`,
        });
    } catch (err) {
        console.error('❌ Не удалось отправить письмо:', err.message);
 
        if (process.env.SMTP_FALLBACK !== 'console') return { failed: true };
        mailer.printToConsole({ to: found.email, subject: `Код восстановления: ${code}`, text: `Код для восстановления пароля: ${code}` },
            'почтовый сервер недоступен');
        logSecurity('POST', '/forgot', 'PASSWORD_RESET_REQUEST', `Запрошен код сброса пароля (письмо не отправлено): user=${found.id}`);
        return { ok: true, maskedEmail: maskEmail(found.email), delivered: false };
    }
    logSecurity('POST', '/forgot', 'PASSWORD_RESET_REQUEST', `Запрошен код сброса пароля: user=${found.id}`);
    return { ok: true, maskedEmail: maskEmail(found.email), delivered: true };
}

 
function sendError(sent) {
    if (sent.limited) return `Слишком много запросов. Повторите через ${formatWait(sent.retryAfterSec)}`;
    if (sent.notFound) return 'Аккаунт с таким логином или e-mail не найден';
    if (sent.noEmail) return 'К этому аккаунту не привязан e-mail, поэтому восстановить пароль нельзя';
    if (sent.failed) return 'Не удалось отправить письмо. Проверьте адрес и попробуйте позже';
    return null;
}

function sendStatus(sent) {
    if (sent.limited) return 429;
    if (sent.failed) return 502;
    return 400;
}

function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
}

router.get('/forgot', noStore, (req, res) => {
    if (req.user) return res.redirect('/');
    if (req.query.restart !== undefined) {
        if (req.session) delete req.session.forgot;
        return res.redirect('/forgot');
    }
    renderForgot(req, res);
});

 
router.post('/forgot', async (req, res, next) => {
    try {
        if (req.user) return res.redirect('/');
        const identifier = String((req.body && req.body.identifier) || '').trim().slice(0, 255);
        if (identifier.length === 0) {
            return renderForgot(req, res, 400, { step: 1, errors: ['Введите логин или e-mail'] });
        }

        const sent = await sendResetCode(req, identifier);
        const error = sendError(sent);
        if (error) {
            if (sent.limited) res.set('Retry-After', String(sent.retryAfterSec));
            return renderForgot(req, res, sendStatus(sent), { step: 1, identifier, errors: [error] });
        }

        req.session.forgot = { identifier, maskedEmail: sent.maskedEmail, delivered: sent.delivered };
        res.redirect('/forgot');
    } catch (err) {
        next(err);
    }
});

 
router.post('/forgot/resend', async (req, res, next) => {
    try {
        const st = req.session && req.session.forgot;
        if (req.user || !st || !st.identifier) return res.redirect('/forgot');

        const sent = await sendResetCode(req, st.identifier);
        const error = sendError(sent);
        if (error) {
            if (sent.limited) res.set('Retry-After', String(sent.retryAfterSec));
            return renderForgot(req, res, sendStatus(sent), { step: 2, errors: [error] });
        }
        req.session.forgot.delivered = sent.delivered;
        req.session.flash = { type: 'info', text: sent.delivered
            ? `Новый код отправлен на ${sent.maskedEmail}. Предыдущий код больше не действует.`
            : 'Новый код создан (письмо не отправлено, код в консоли сервера). Предыдущий код больше не действует.' };
        res.redirect('/forgot');
    } catch (err) {
        next(err);
    }
});

 
router.post('/forgot/verify', async (req, res, next) => {
    try {
        const st = req.session && req.session.forgot;
        if (req.user || !st || !st.identifier) return res.redirect('/forgot');

        const code = String((req.body && req.body.code) || '').replace(/\s+/g, '');
        if (!/^\d{6}$/.test(code)) {
            return renderForgot(req, res, 400, { step: 2, errors: ['Введите 6-значный код из письма'] });
        }

     
        const targetKey = st.identifier.toLowerCase();
        const byIp = limiters.codeIp.consume(req.ip);
        const byTarget = limiters.codeTarget.consume(targetKey);
        if (!byIp.allowed || !byTarget.allowed) {
            const sec = Math.max(byIp.retryAfterSec, byTarget.retryAfterSec);
            res.set('Retry-After', String(sec));
            return renderForgot(req, res, 429, { step: 2,
                errors: [`Слишком много неверных попыток. Повторите через ${formatWait(sec)}`] });
        }

        const found = await getUserByLoginOrEmail(st.identifier);
        const ok = found ? await verifyResetCode(found.id, hashResetCode(found.id, code)) : false;
        if (!ok) {
            return renderForgot(req, res, 400, { step: 2, errors: ['Неверный или просроченный код'] });
        }

        limiters.codeTarget.clear(targetKey);
        req.session.forgot = { userId: found.id, verifiedUntil: Date.now() + VERIFIED_TTL_MS };
        logSecurity('POST', '/forgot/verify', 'PASSWORD_RESET_VERIFIED', `Код подтверждён: user=${found.id}`);
        res.redirect('/forgot');
    } catch (err) {
        next(err);
    }
});

 
router.post('/forgot/reset', async (req, res, next) => {
    try {
        const st = req.session && req.session.forgot;
        if (req.user || !st || !st.userId || !(st.verifiedUntil > Date.now())) {
            if (req.session) {
                delete req.session.forgot;
                req.session.flash = { type: 'danger', text: 'Время на смену пароля истекло. Запросите код заново.' };
            }
            return res.redirect('/forgot');
        }

        const password = String((req.body && req.body.password) || '');
        const confirm = String((req.body && req.body.password_confirm) || '');
        const errors = validatePassword(password, 'Новый пароль');
        if (errors.length === 0 && password !== confirm) errors.push('Пароли не совпадают');
        if (errors.length > 0) return renderForgot(req, res, 400, { step: 3, errors });

        const account = await getUserById(st.userId);
        if (!account) {
            delete req.session.forgot;
            return res.redirect('/forgot');
        }
        await updateUserPasswordHash(st.userId, await hashPassword(account.username, password));
         
        await destroyUserSessions(req.sessionStore, st.userId);
        logSecurity('POST', '/forgot/reset', 'PASSWORD_RESET_DONE', `Пароль сброшен по коду: user=${st.userId}`);

        delete req.session.forgot;
        req.session.flash = { type: 'success', text: 'Пароль изменён. Войдите с новым паролем. Ваши записи сохранены.' };
        res.redirect('/login');
    } catch (err) {
        next(err);
    }
});

 
router.post('/logout', (req, res, next) => {
    if (!req.session) return res.redirect('/login');

    req.session.destroy(err => {
        if (err) return next(err);
        res.clearCookie('pm.sid');
        res.redirect('/login');
    });
});

module.exports = router;
