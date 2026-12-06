require('./utils/loadEnv');          // настройки из файла .env (если он есть)
const express = require('express');
const path = require('path');
const session = require('express-session');
const crypto = require('crypto');
const fs = require('fs');
const app = express();
const PORT = process.env.PORT || 3000;

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

// Независимые вкладки. Cookie привязаны к адресу сайта, поэтому все вкладки на localhost
// делили бы один вход. Чтобы у каждой вкладки был свой вход, страницы открываются на
// собственном поддомене (t1a2b3c4.localhost): браузер сам направляет *.localhost на этот
// компьютер, а cookie у каждого поддомена свои. Вход и выход в одной вкладке не влияют на другую.
// REST API остаётся на обычном адресе localhost. Отключить: TAB_ISOLATION=off
app.use((req, res, next) => {
    if (process.env.TAB_ISOLATION === 'off') return next();
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    if (req.path.startsWith('/api/v1')) return next();
    if (req.path.startsWith('/web/') || req.path.startsWith('/events')) return next();   // запросы данных, а не страницы

    const host = req.headers.host || '';
    const m = /^localhost(:\d+)?$/i.exec(host);          // только «голый» localhost
    if (!m) return next();                               // уже поддомен, 127.0.0.1 или другой адрес

    const label = 't' + crypto.randomBytes(4).toString('hex');
    res.redirect(`${req.protocol}://${label}.localhost${m[1] || ''}${req.originalUrl}`);
});

// React-клиент (ПЗ3): собранное приложение из client/dist отдаётся по адресу /app.
// Любой путь внутри /app (например, /app/catalog/5) получает index.html, а дальше маршрутизацию
// выполняет React Router в браузере. Сессия и логирование для статики не нужны, поэтому блок стоит выше.
const CLIENT_DIST = path.join(__dirname, 'client', 'dist');
app.use('/app', express.static(CLIENT_DIST, { index: false }));
app.get(/^\/app(\/.*)?$/, (req, res) => {
    const indexFile = path.join(CLIENT_DIST, 'index.html');
    if (!fs.existsSync(indexFile)) {
        return res.status(503).type('text/plain; charset=utf-8')
            .send('React-клиент не собран. Выполните: npm run client:install && npm run client:build');
    }
    res.set('Cache-Control', 'no-cache');
    res.sendFile(indexFile);
});

// Сессии: после входа браузер получает cookie, по которой сервер узнаёт пользователя.
// Хранилище по умолчанию – память сервера: при перезапуске сервера придётся войти заново.
app.use(session({
    name: 'pm.sid',
    secret: process.env.SESSION_SECRET || 'dev-session-secret-change-me',
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,       // cookie недоступна из JavaScript
        sameSite: 'lax',      // защита от отправки форм с чужих сайтов
        maxAge: 1000 * 60 * 60 * 8
    }
}));

const { attachUser } = require('./middleware/auth');
const requestLogger = require('./middleware/logger');

app.use(attachUser);
app.use(requestLogger);

// REST API (ПЗ2): отдельная авторизация по токену, сессии ему не нужны
app.use('/api/v1', require('./routes/api'));

// Веб-интерфейс
app.use('/', require('./routes/spa'));         // JSON-вход для React-клиента (/web/auth/*)
app.use('/', require('./routes/state'));       // избранное и настройки интерфейса для React-клиента (ПЗ4)
app.use('/', require('./routes/auth'));        // вход, регистрация, выход, сброс пароля
app.use('/', require('./routes/profile'));     // профиль: смена пароля и e-mail
app.use('/', require('./routes/web'));         // JSON для страниц и поток обновлений (/events)
app.use('/', require('./routes/passwords'));   // страницы записей и категорий

// 404
app.use((req, res) => {
    res.status(404).render('404', { user: res.locals.user });
});

// Общий error-handler: различает сбой логирования ("5") и прочие сбои (500)
app.use(async (err, req, res, next) => {
    console.error('💥 Ошибка приложения:', err.stack || err.message);

    // 1) Сбой логирования → отдельная страница "5"
    if (err.isLoggingError) {
        return res.status(500).render('5', {
            user: res.locals.user,
            error: err.message
        });
    }

    // 2) Любая другая ошибка → 500. Пытаемся записать ошибку в лог, но не падаем, если лог недоступен.
    try {
        await require('./db').logToDb(
            req.method,
            req.originalUrl,
            'ERROR',
            err.message
        );
    } catch (logErr) {
        console.error('❌ Не удалось записать ошибку в лог:', logErr.message);
    }

    res.status(500).render('500', { user: res.locals.user });
});

// Запуск: сначала автоматически шифруются записи, сохранённые до появления шифрования
// (безопасно запускать каждый раз: трогает только ещё не зашифрованные строки)
async function start() {
    const crypto = require('./utils/crypto');

    if (!require('./utils/mailer').isConfigured()) {
        console.warn('✉️  SMTP не настроен: коды восстановления пароля НЕ уходят на почту, а печатаются в этой консоли.\n' +
            '   Чтобы письма приходили, заполните SMTP_* в файле .env (см. .env.example) и выполните npm install.');
    }

    // соединения с БД открываем заранее, чтобы первые действия не ждали подключения
    let dbReady = true;
    try {
        await require('./db').warmUp();
    } catch (err) {
        dbReady = false;
        console.error('⚠️  Не удалось подключиться к БД:', err.message);
    }

    // Файла ключа нет, а в БД уже есть зашифрованные данные: новый ключ к ним не подойдёт,
    // поэтому молча создавать его нельзя
    if (dbReady && !crypto.hasMasterKey()) {
        try {
            const { rows } = await require('./db').pool.query('SELECT COUNT(*) FROM users WHERE enc_dek IS NOT NULL');
            if (Number(rows[0].count) > 0) {
                console.error(`❌ Не найден мастер-ключ (${crypto.KEY_FILE}), но в базе уже есть зашифрованные данные.\n` +
                    '   Положите на место прежний файл ключа (из папки, где проект запускался раньше) и запустите снова.\n' +
                    '   Если ключ утерян: npm run check:keys (покажет, что именно недоступно, и предложит сброс).');
                process.exit(1);
            }
        } catch (err) {
            console.error('⚠️  Не удалось проверить наличие зашифрованных данных:', err.message);
        }
    }

    crypto.getMasterKey();     // сразу падаем, если ключ шифрования задан неверно; при первом запуске создаёт ключ

    // подходит ли ключ к данным в БД
    if (dbReady) {
        try {
            const { broken } = await require('./utils/keyCheck').checkKeys();
            if (broken.length > 0) {
                console.error(`❌ Мастер-ключ не подходит к данным ${broken.length} польз. (${broken.map(u => u.username).join(', ')}): ` +
                    'их записи не открываются.\n   Вероятно, используется другой файл .keys/master.key. Диагностика и решение: npm run check:keys');
            }
        } catch (err) {
            /* схема ещё не применена: об этом скажет проверка ниже */
        }
    }

    try {
        const { migrateEncryption } = require('./utils/migrateEncryption');
        const { migrated, orphans } = await migrateEncryption();
        if (migrated > 0) console.log(`🔐 Зашифровано записей, сохранённых ранее: ${migrated}`);
        if (orphans > 0) {
            console.warn(`⚠️  Записей без владельца (открытым текстом): ${orphans}. ` +
                'Удалить: npm run migrate:encrypt -- --purge-orphans');
        }
    } catch (err) {
        console.error('⚠️  Не удалось проверить шифрование данных (применена ли схема db/schema.sql?):', err.message);
    }

    require('./utils/throttle').startCleanup();
    setInterval(() => require('./db').cleanupResetCodes().catch(() => {}), 60 * 60 * 1000).unref();

    app.listen(PORT, (err) => {
        if (err) {
            console.error('❌ Не удалось запустить сервер:', err.message);
            if (err.code === 'EADDRINUSE') {
                console.error(`   Порт ${PORT} уже занят: скорее всего, где-то ещё запущена другая копия сервера.\n` +
                    '   Закройте её или запустите на другом порту: $env:PORT=3001; npm run dev');
            }
            process.exit(1);
        }
        console.log(`Сервер запущен: http://localhost:${PORT}`);
    });
}

// Приложение можно подключать в тестах без запуска сервера
if (require.main === module) start();

module.exports = app;
