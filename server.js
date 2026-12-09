require('./utils/loadEnv');          // настройки из файла .env (если он есть)
const express = require('express');
const path = require('path');
const session = require('express-session');
const crypto = require('crypto');
const app = express();
const PORT = process.env.PORT || 3000;

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));


app.use((req, res, next) => {
    if (process.env.TAB_ISOLATION === 'off') return next();
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    if (req.path.startsWith('/api/v1')) return next();

    const host = req.headers.host || '';
    const m = /^localhost(:\d+)?$/i.exec(host);          
    if (!m) return next();                              

    const label = 't' + crypto.randomBytes(4).toString('hex');
    res.redirect(`${req.protocol}://${label}.localhost${m[1] || ''}${req.originalUrl}`);
});


app.use(session({
    name: 'pm.sid',
    secret: process.env.SESSION_SECRET || 'dev-session-secret-change-me',
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,      
        sameSite: 'lax',      
        maxAge: 1000 * 60 * 60 * 8
    }
}));

const { attachUser } = require('./middleware/auth');
const requestLogger = require('./middleware/logger');

app.use(attachUser);
app.use(requestLogger);


app.use('/api/v1', require('./routes/api'));


app.use('/', require('./routes/auth'));        
app.use('/', require('./routes/profile'));     
app.use('/', require('./routes/web'));         
app.use('/', require('./routes/passwords'));  

app.use((req, res) => {
    res.status(404).render('404', { user: res.locals.user });
});


app.use(async (err, req, res, next) => {
    console.error('💥 Ошибка приложения:', err.stack || err.message);


    if (err.isLoggingError) {
        return res.status(500).render('5', {
            user: res.locals.user,
            error: err.message
        });
    }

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


async function start() {
    const crypto = require('./utils/crypto');

    if (!require('./utils/mailer').isConfigured()) {
        console.warn('✉️  SMTP не настроен: коды восстановления пароля НЕ уходят на почту, а печатаются в этой консоли.\n' +
            '   Чтобы письма приходили, заполните SMTP_* в файле .env (см. .env.example) и выполните npm install.');
    }


    let dbReady = true;
    try {
        await require('./db').warmUp();
    } catch (err) {
        dbReady = false;
        console.error('⚠️  Не удалось подключиться к БД:', err.message);
    }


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

    crypto.getMasterKey();     


    if (dbReady) {
        try {
            const { broken } = await require('./utils/keyCheck').checkKeys();
            if (broken.length > 0) {
                console.error(`❌ Мастер-ключ не подходит к данным ${broken.length} польз. (${broken.map(u => u.username).join(', ')}): ` +
                    'их записи не открываются.\n   Вероятно, используется другой файл .keys/master.key. Диагностика и решение: npm run check:keys');
            }
        } catch (err) {
           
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
        console.log(`Менеджер паролей v${require('./package.json').version}: сервер запущен http://localhost:${PORT}`);
    });
}


if (require.main === module) start();

module.exports = app;
