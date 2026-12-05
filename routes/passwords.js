const express = require('express');
const router = express.Router();
const { generatePassword, generatePasswordAdvanced, checkStrength } = require('../utils/password');
const { requireAuth } = require('../middleware/auth');
const events = require('../events');
const {
    logToDb,
    getPasswordById,
    createPassword,
    updatePassword,
    deletePassword,
    findDuplicatePassword,
    getAllCategories,
    getAllCategoriesWithCount,
    getCategoryById,
    getCategoryByName,
    countCategoryItems,
    createCategory,
    deleteCategoryIfEmpty,
} = require('../db');

// Все страницы ниже – только для вошедших пользователей
router.use(requireAuth);

// ---- Хелперы ----

// Строгое логирование: при сбое бросаем ошибку с флагом isLoggingError
// (уйдёт в error-handler server.js → страница "5")
async function logStrict(method, url, eventType, details) {
    try {
        await logToDb(method, url, eventType, details);
    } catch (err) {
        console.error('❌ Нарушен процесс логирования (запись запрещена):', err.message);
        throw err;
    }
}

// Мягкое логирование: запись идёт в фоне (страница не ждёт базу), при сбое только предупреждаем
function logSoft(method, url, eventType, details) {
    logToDb(method, url, eventType, details)
        .catch(err => console.warn('⚠️  Логирование недоступно, продолжаем без записи в лог:', err.message));
}

// Сообщение, которое покажется один раз на следующей странице
function flash(req, type, text) {
    req.session.flash = { type, text };
}

// Уведомить остальные вкладки этого пользователя об изменении его записей
function notifyItems(req, id) {
    events.notifyUser(req.user.id, { type: 'item', id });
}

// ...и об изменении его категорий
function notifyCategories(req) {
    events.notifyUser(req.user.id, { type: 'category' });
}

// ---- Валидация записи (и для добавления, и для редактирования) ----

const TITLE_MAX = 100;
const USERNAME_MAX = 100;
const PASSWORD_MAX = 128;
const URL_MAX = 255;
const NOTES_MAX = 1000;

async function validateItem(userId, body, categories, excludeId = null) {
    const { title, username, password, category_id } = body || {};
    const errors = [];
    const t = String(title || '').trim();
    const u = String(username || '').trim();

    if (t.length === 0) {
        errors.push('Поле «название» не может быть пустым');
    } else if (t.length > TITLE_MAX) {
        errors.push(`Поле «название» не должно превышать ${TITLE_MAX} символов`);
    }

    if (u.length === 0) {
        errors.push('Поле «логин» не может быть пустым');
    } else if (u.length > USERNAME_MAX) {
        errors.push(`Поле «логин» не должно превышать ${USERNAME_MAX} символов`);
    }

    if (password && String(password).length > PASSWORD_MAX) {
        errors.push(`Поле «пароль» не должно превышать ${PASSWORD_MAX} символов`);
    }

    // ссылка необязательна: только http/https
    let url = String((body && body.url) || '').trim();
    if (url === '') {
        url = null;
    } else if (url.length > URL_MAX) {
        errors.push(`Поле «ссылка» не должно превышать ${URL_MAX} символов`);
    } else {
        let parsed = null;
        try { parsed = new URL(url); } catch (e) { /* ниже ошибка */ }
        if (!parsed || !['http:', 'https:'].includes(parsed.protocol)) {
            errors.push('Ссылка должна начинаться с http:// или https://');
        }
    }

    // заметки необязательны, хранятся зашифрованными
    let notes = String((body && body.notes) || '').trim();
    if (notes.length > NOTES_MAX) {
        errors.push(`Поле «заметки» не должно превышать ${NOTES_MAX} символов`);
    }
    if (notes === '') notes = null;

    // категория необязательна, но если выбрана, она должна существовать
    let categoryId = null;
    if (category_id && category_id !== '') {
        categoryId = parseInt(category_id, 10);
        if (isNaN(categoryId) || !categories.some(c => c.id === categoryId)) {
            errors.push('Выбрана несуществующая категория');
        }
    }

    // одинаковое название + одинаковый логин у этого же пользователя → дубль
    if (errors.length === 0 && await findDuplicatePassword(userId, t, u, excludeId)) {
        errors.push('Запись с таким названием и логином уже существует');
    }

    return { errors, title: t, username: u, categoryId, url, notes };
}

// ---- Главная и генератор ----

router.get('/', async (req, res, next) => {
    try {
        await logSoft('GET', '/', 'VIEW_LIST', `Просмотр списка паролей (user=${req.user.id})`);
        const categories = await getAllCategories(req.user.id);
        res.render('index', { user: req.user, categories });
    } catch (err) {
        next(err);
    }
});

// Параметры генератора из строки запроса: 1/0 (или true/false); не указан – значение по умолчанию
function flag(value, def) {
    if (value === undefined) return def;
    return !['0', 'false', 'off'].includes(String(value).toLowerCase());
}

router.get('/api/generate', async (req, res, next) => {
    try {
        const length = Math.min(Math.max(parseInt(req.query.length, 10) || 16, 8), 128);
        const opts = {
            length,
            lowercase: flag(req.query.lowercase, true),
            uppercase: flag(req.query.uppercase, true),
            digits: flag(req.query.digits, true),
            symbols: flag(req.query.symbols, true),
            excludeAmbiguous: flag(req.query.ambiguous, false),
        };
        if (!(opts.lowercase || opts.uppercase || opts.digits || opts.symbols)) {
            return res.status(400).json({ error: 'Выберите хотя бы один набор символов' });
        }
        const password = generatePasswordAdvanced(opts);
        await logSoft('GET', '/api/generate', 'GENERATE', `Сгенерирован пароль длиной ${length}`);
        res.set('Cache-Control', 'no-store');
        res.json({ password, length, strength: checkStrength(password) });
    } catch (err) {
        next(err);
    }
});

// ---- Добавление ----

router.get('/add', async (req, res, next) => {
    try {
        logSoft('GET', '/add', 'VIEW_ADD_FORM', 'Открытие формы добавления');
        const categories = await getAllCategories(req.user.id);

        // Черновик: если человек ушёл на страницу категорий и вернулся (?draft=1), введённые данные восстанавливаются.
        // Обычный переход на /add (например, из меню) начинает с чистой формы.
        let values;
        if (req.query.draft !== undefined && req.session.addDraft) {
            values = req.session.addDraft;
        } else {
            delete req.session.addDraft;
        }
        res.render('add', { user: req.user, categories, ...(values ? { values } : {}) });
    } catch (err) {
        next(err);
    }
});

// Переход к управлению категориями из формы добавления: введённое сохраняется на сервере (в сессии),
// а не в браузере, поэтому пароль не остаётся в хранилище браузера
router.post('/add/draft', (req, res) => {
    const b = req.body || {};
    const cut = (value, max) => String(value || '').slice(0, max);
    req.session.addDraft = {
        title: cut(b.title, 200),
        username: cut(b.username, 200),
        password: cut(b.password, 300),
        category_id: cut(b.category_id, 20),
        url: cut(b.url, 400),
        notes: cut(b.notes, 1100),
    };
    res.redirect('/categories/add');
});

router.post('/add', async (req, res, next) => {
    try {
        const categories = await getAllCategories(req.user.id);
        const { errors, title, username, categoryId, url, notes } = await validateItem(req.user.id, req.body, categories);

        if (errors.length > 0) {
            return res.status(400).render('add', {
                user: req.user,
                errors,
                categories,
                values: {
                    title: req.body.title,
                    username: req.body.username,
                    password: req.body.password,
                    category_id: req.body.category_id,
                    url: req.body.url,
                    notes: req.body.notes,
                }
            });
        }

        // Сначала строгая проверка логирования – до создания записи.
        await logStrict('POST', '/add', 'CREATE', `Добавление пароля: ${title}`);

        const raw = req.body.password;
        const generated = !(raw && String(raw).trim() !== '');
        const finalPassword = generated ? generatePassword() : raw;

        await createPassword(req.user.id, title, username, finalPassword, categoryId, url, notes);
        delete req.session.addDraft;

        // Надёжность пароля – только информация, на сохранение она не влияет
        const strength = checkStrength(finalPassword);
        flash(req, 'success',
            `Запись «${title}» добавлена. ${generated ? 'Пароль сгенерирован. ' : ''}Надёжность пароля: ${strength.label}.`);
        notifyItems(req);
        res.redirect('/');
    } catch (err) {
        next(err);
    }
});

// ---- Просмотр, редактирование, удаление ----

router.get('/item/:id', async (req, res, next) => {
    try {
        const id = parseInt(req.params.id, 10);
        if (isNaN(id)) return next();

        const item = await getPasswordById(id, req.user.id);
        if (!item) return next();

        await logSoft('GET', `/item/${id}`, 'VIEW_ITEM', `Просмотр пароля id=${id}`);
        res.render('item', { item, user: req.user });
    } catch (err) {
        next(err);
    }
});

router.get('/item/:id/edit', async (req, res, next) => {
    try {
        const id = parseInt(req.params.id, 10);
        if (isNaN(id)) return next();

        const item = await getPasswordById(id, req.user.id);
        if (!item) return next();

        await logSoft('GET', `/item/${id}/edit`, 'VIEW_EDIT_FORM', `Открытие формы редактирования id=${id}`);

        const categories = await getAllCategories(req.user.id);
        res.render('edit', {
            user: req.user,
            item,
            categories,
            values: {
                title: item.title,
                username: item.username,
                password: item.password,
                category_id: item.category_id,
                url: item.url,
                notes: item.notes,
            }
        });
    } catch (err) {
        next(err);
    }
});

// Менять можно любые поля в любых сочетаниях: название, логин, пароль, категорию
router.post('/item/:id/edit', async (req, res, next) => {
    try {
        const id = parseInt(req.params.id, 10);
        if (isNaN(id)) return next();

        const item = await getPasswordById(id, req.user.id);
        if (!item) return next();

        const categories = await getAllCategories(req.user.id);
        const { errors, title, username, categoryId, url, notes } =
            await validateItem(req.user.id, req.body, categories, id);

        const password = String(req.body.password || '');
        if (password.trim() === '') {
            errors.push('Пароль не может быть пустым (нажмите 🎲, чтобы сгенерировать)');
        }

        if (errors.length > 0) {
            return res.status(400).render('edit', {
                user: req.user,
                item,
                errors,
                categories,
                values: {
                    title: req.body.title,
                    username: req.body.username,
                    password: req.body.password,
                    category_id: req.body.category_id,
                    url: req.body.url,
                    notes: req.body.notes,
                }
            });
        }

        const passwordChanged = password !== item.password;
        const changed = title !== item.title
            || username !== item.username
            || passwordChanged
            || categoryId !== item.category_id
            || url !== (item.url || null)
            || notes !== (item.notes || null);

        if (!changed) {
            flash(req, 'info', 'Изменений нет – запись осталась прежней.');
            return res.redirect(`/item/${id}`);
        }

        await logStrict('POST', `/item/${id}/edit`, 'UPDATE', `Изменение пароля id=${id}: ${title}`);
        await updatePassword(id, req.user.id, title, username, password, categoryId, url, notes);

        let text = 'Изменения сохранены.';
        if (passwordChanged) text += ` Надёжность пароля: ${checkStrength(password).label}.`;
        flash(req, 'success', text);
        notifyItems(req, id);
        res.redirect(`/item/${id}`);
    } catch (err) {
        next(err);
    }
});

router.post('/item/:id/delete', async (req, res, next) => {
    try {
        const id = parseInt(req.params.id, 10);
        if (isNaN(id)) return next();

        const item = await getPasswordById(id, req.user.id);
        if (!item) return next();

        await logStrict('POST', `/item/${id}/delete`, 'DELETE', `Удаление пароля id=${id}: ${item.title}`);
        await deletePassword(id, req.user.id);

        flash(req, 'success', `Запись «${item.title}» удалена.`);
        notifyItems(req, id);
        res.redirect('/');
    } catch (err) {
        next(err);
    }
});

// ---- Категории (у каждого пользователя свои) ----

const CATEGORY_NAME_MAX = 50;

// лишние пробелы внутри и по краям убираем: «  Соц   сети » → «Соц сети»
function normalizeCategoryName(value) {
    return String(value || '').replace(/\s+/g, ' ').trim();
}

router.get('/categories/add', async (req, res, next) => {
    try {
        await logSoft('GET', '/categories/add', 'VIEW_ADD_CATEGORY_FORM', 'Открытие страницы категорий');
        const categories = await getAllCategoriesWithCount(req.user.id);
        res.render('add-category', { user: req.user, categories });
    } catch (err) {
        next(err);
    }
});

router.post('/categories/add', async (req, res, next) => {
    try {
        const name = normalizeCategoryName(req.body.name);
        const errors = [];

        if (name.length === 0) {
            errors.push('Название категории не может быть пустым');
        } else if (name.length > CATEGORY_NAME_MAX) {
            errors.push(`Название категории не должно превышать ${CATEGORY_NAME_MAX} символов`);
        } else if (await getCategoryByName(name, req.user.id)) {
            errors.push('Категория с таким названием уже существует');
        }

        const renderError = async (messages) => res.status(400).render('add-category', {
            user: req.user,
            errors: messages,
            categories: await getAllCategoriesWithCount(req.user.id),
            values: { name }
        });

        if (errors.length > 0) return await renderError(errors);

        await logStrict('POST', '/categories/add', 'CREATE_CATEGORY', `Добавление категории: ${name}`);

        try {
            const created = await createCategory(req.user.id, name);
            if (req.session.addDraft) req.session.addDraft.category_id = String(created.id);
        } catch (err) {
            // на случай одновременного добавления одинаковой категории (нарушение UNIQUE)
            if (err.code === '23505') {
                return await renderError(['Категория с таким названием уже существует']);
            }
            throw err;
        }

        flash(req, 'success', `Категория «${name}» добавлена.`);
        notifyCategories(req);
        res.redirect('/categories/add');
    } catch (err) {
        next(err);
    }
});

// Удалить можно только категорию, в которой нет записей
router.post('/categories/:id/delete', async (req, res, next) => {
    try {
        const id = parseInt(req.params.id, 10);
        if (isNaN(id)) return next();

        const category = await getCategoryById(id, req.user.id);
        if (!category) return next();

        const refuse = async (count) => res.status(409).render('add-category', {
            user: req.user,
            errors: [`Нельзя удалить категорию «${category.name}»: в ней есть записи` +
                (count ? ` (${count})` : '') + '. Удалять можно только пустые категории.'],
            categories: await getAllCategoriesWithCount(req.user.id)
        });

        const count = await countCategoryItems(id);
        if (count > 0) return await refuse(count);

        await logStrict('POST', `/categories/${id}/delete`, 'DELETE_CATEGORY', `Удаление категории id=${id}: ${category.name}`);

        const result = await deleteCategoryIfEmpty(id, req.user.id);
        if (result === 'in_use') return await refuse(0);
        if (result === 'not_found') return next();

        flash(req, 'success', `Категория «${category.name}» удалена.`);
        notifyCategories(req);
        res.redirect('/categories/add');
    } catch (err) {
        next(err);
    }
});

module.exports = router;
