const { logToDb } = require('../db');
const stats = require('../utils/requestStats');

const WRITE_METHODS = ['POST', 'PUT', 'PATCH', 'DELETE'];

// Служебные запросы интерфейса (автообновление страниц) в журнал не пишем:
// они идут постоянно и забили бы таблицу request_logs.
function isService(url) {
    return url.startsWith('/events') || url.startsWith('/web/') || url === '/favicon.ico';
}

// Если страница открывалась слишком долго, показываем, куда ушло время (база данных или что-то ещё)
function warnIfSlow(req, res, store, duration) {
    if (duration < 1000) return;
    const slowest = store.slowest ? `; самый медленный запрос: ${store.slowest.ms} мс «${store.slowest.text}»` : '';
    console.warn(`🐢 Медленный ответ: ${req.method} ${req.originalUrl} → ${res.statusCode} за ${duration} мс ` +
        `(БД: ${store.queries} запр., ${store.dbMs} мс; вне БД: ${duration - store.dbMs} мс${slowest})`);
}

function requestLogger(req, res, next) {
    // у каждого запроса своя статистика обращений к БД
    stats.run(() => handle(req, res, next));
}

async function handle(req, res, next) {
    const store = stats.get();

    if (isService(req.originalUrl)) {
        if (!req.originalUrl.startsWith('/events')) {
            const started = Date.now();
            res.on('finish', () => warnIfSlow(req, res, store, Date.now() - started));
        }
        return next();
    }

    const start = Date.now();
    const isWrite = WRITE_METHODS.includes(req.method);

    // Чтение: запись в журнал идёт «в фоне», страница не ждёт базу.
    // Изменение данных: строгий режим – сначала запись в журнал, без неё действие запрещено.
    if (!isWrite) {
        logToDb(req.method, req.originalUrl, 'REQUEST', 'incoming request')
            .catch(() => console.warn('⚠️  Чтение продолжается без записи в лог (БД логов недоступна)'));
    } else {
        try {
            await logToDb(req.method, req.originalUrl, 'WRITE_REQUEST', 'incoming request');
        } catch (err) {
            console.error('❌ Нарушен процесс логирования:', err.message);

            // для API отвечаем JSON, для обычных страниц – страница "5"
            if (req.originalUrl.startsWith('/api/')) {
                return res.status(500).json({
                    error: { code: 'LOGGING_FAILURE', message: 'Сбой логирования: операция запрещена' }
                });
            }
            return res.status(500).render('5', {
                user: req.user || { name: 'Гость', role: 'guest' },
                error: err.message
            });
        }
    }

    res.on('finish', () => {
        const duration = Date.now() - start;
        const time = new Date().toLocaleTimeString('ru-RU');
        const details = `status=${res.statusCode}, duration=${duration}ms`;
        const dbInfo = store.queries ? `; БД: ${store.queries} запр., ${store.dbMs} мс` : '';
        console.log(`[${time}] ${req.method} ${req.originalUrl} -> ${res.statusCode} (${duration}ms${dbInfo})`);
        warnIfSlow(req, res, store, duration);
        logToDb(req.method, req.originalUrl, 'REQUEST_FINISH', details)
            .catch(e => console.error('❌ Ошибка finish-лога:', e.message));
    });

    next();
}

module.exports = requestLogger;
