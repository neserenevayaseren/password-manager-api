const { Pool } = require('pg');
const crypto = require('crypto');
const requestStats = require('./utils/requestStats');
const { generateDek, wrapDek, unwrapDek, encryptField, decryptField } = require('./utils/crypto');

const connection = {
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT) || 5432,
    database: process.env.DB_NAME || 'password_manager',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'root',
    keepAlive: true,
};

// Соединения с PostgreSQL открываются долго (особенно на Windows), поэтому пул их не закрывает
// при простое: иначе первый же запрос после паузы ждал бы новое соединение.
const pool = new Pool({ ...connection, max: 10, idleTimeoutMillis: 0 });

// Журнал пишется по отдельным соединениям и не ждёт сброса на диск (synchronous_commit = off):
// это убирает задержку на каждой записи в журнал. Данные записей и пользователей пишутся
// обычным, полностью надёжным способом.
const logPool = new Pool({ ...connection, max: 3, idleTimeoutMillis: 0, options: '-c synchronous_commit=off' });

for (const p of [pool, logPool]) {
    p.on('error', err => console.error('❌ Ошибка соединения с БД:', err.message));

    // предупреждаем о медленных запросах, чтобы было видно, где именно тормозит
    const query = p.query.bind(p);
    p.query = async (...args) => {
        const started = Date.now();
        try {
            return await query(...args);
        } finally {
            const ms = Date.now() - started;
            const text = String(args[0] && args[0].text ? args[0].text : args[0]).replace(/\s+/g, ' ').slice(0, 100);
            if (text !== 'SELECT 1') requestStats.add(ms, text);
            if (ms > 300 && text !== 'SELECT 1') console.warn(`🐢 Медленный запрос к БД (${ms} мс): ${text}`);
        }
    };
}

// Открыть соединения заранее, чтобы первые действия пользователя не ждали подключения
async function warmUp() {
    const started = Date.now();
    await Promise.all([
        ...Array.from({ length: 4 }, () => pool.query('SELECT 1')),
        ...Array.from({ length: 2 }, () => logPool.query('SELECT 1')),
    ]);
    console.log(`🔌 Соединения с БД открыты за ${Date.now() - started} мс (хост ${connection.host})`);
}

async function closePools() {
    await Promise.all([pool.end(), logPool.end()]);
}

async function logToDb(method, url, eventType, details = null) {
    try {
        await logPool.query(
            'INSERT INTO request_logs (method, url, event_type, details) VALUES ($1, $2, $3, $4)',
            [method, url, eventType, details]
        );
    } catch (err) {
        console.error('❌ Ошибка записи лога:', err.message);
        const e = new Error(`Сбой логирования: ${err.message}`);
        e.isLoggingError = true;
        throw e;                 // ← ОБЯЗАТЕЛЬНО throw, не просто console.error
    }
}

// Экранирование служебных символов LIKE (% _ \) в строке поиска
function escapeLike(s) {
    return s.replace(/[%_\\]/g, '\\$&');
}

// ======================= Пользователи =======================

const USER_COLS = 'id, username, email, created_at, updated_at';

// Новому пользователю сразу создаётся личный ключ данных (DEK). Он шифруется мастер-ключом
// сервера и привязывается к id пользователя, поэтому id резервируется заранее.
async function createUser(username, passwordHash, email = null) {
    const idRes = await pool.query("SELECT nextval(pg_get_serial_sequence('users', 'id')) AS id");
    const id = Number(idRes.rows[0].id);
    const encDek = wrapDek(generateDek(), id);
    const result = await pool.query(
        `INSERT INTO users (id, username, email, master_password_hash, enc_dek)
         VALUES ($1, $2, $3, $4, $5) RETURNING ${USER_COLS}`,
        [id, username, email, passwordHash, encDek]
    );
    return result.rows[0];
}

// Поиск без учёта регистра: «Dasha» и «dasha» – один и тот же логин
async function getUserByUsername(username) {
    const result = await pool.query(
        'SELECT id, username, email, master_password_hash FROM users WHERE LOWER(username) = LOWER($1)',
        [username]
    );
    return result.rows[0] || null;
}

async function getUserByEmail(email) {
    const result = await pool.query(
        'SELECT id, username, email FROM users WHERE LOWER(email) = LOWER($1)',
        [email]
    );
    return result.rows[0] || null;
}

// «Забыли пароль»: человек вводит логин или e-mail
async function getUserByLoginOrEmail(identifier) {
    return identifier.includes('@') ? getUserByEmail(identifier) : getUserByUsername(identifier);
}

async function getUserById(id) {
    const result = await pool.query(`SELECT ${USER_COLS} FROM users WHERE id = $1`, [id]);
    return result.rows[0] || null;
}

async function getUserPasswordHash(id) {
    const result = await pool.query('SELECT master_password_hash FROM users WHERE id = $1', [id]);
    return result.rows[0] ? result.rows[0].master_password_hash : null;
}

// Ключ шифрования данных от пароля не зависит, поэтому смена пароля записи не перешифровывает
async function updateUserPasswordHash(id, hash) {
    const result = await pool.query(
        'UPDATE users SET master_password_hash = $1, updated_at = NOW() WHERE id = $2',
        [hash, id]
    );
    return result.rowCount > 0;
}

async function setUserEmail(id, email) {
    const result = await pool.query(
        'UPDATE users SET email = $1, updated_at = NOW() WHERE id = $2 RETURNING email',
        [email, id]
    );
    // коды, отправленные на прежний адрес, после смены e-mail недействительны
    await pool.query('UPDATE password_reset_codes SET used_at = NOW() WHERE user_id = $1 AND used_at IS NULL', [id]);
    return result.rows[0] || null;
}

// ======================= Шифрование: ключ данных пользователя =======================

// Если мастер-ключ сервера не тот, которым шифровался ключ пользователя, объясняем причину
function unwrapUserDek(encDek, userId) {
    try {
        return unwrapDek(encDek, userId);
    } catch (err) {
        throw new Error(`Мастер-ключ сервера не подходит к данным пользователя id=${userId}: ` +
            'вероятно, используется другой файл .keys/master.key (или ENCRYPTION_KEY), чем при создании данных. ' +
            'Диагностика: npm run check:keys');
    }
}

// Расшифрованные ключи данных недолго хранятся в памяти, чтобы не читать их из БД на каждую операцию
const DEK_TTL_MS = 10 * 60 * 1000;
const DEK_CACHE_MAX = 500;
const dekCache = new Map();           // userId -> { dek, expires }

function cacheDek(userId, dek) {
    if (dekCache.size >= DEK_CACHE_MAX) dekCache.clear();
    dekCache.set(userId, { dek, expires: Date.now() + DEK_TTL_MS });
    return dek;
}

// Расшифрованный ключ данных пользователя. У пользователей, созданных до появления шифрования,
// ключ создаётся здесь при первом обращении (UPDATE ... WHERE enc_dek IS NULL защищает от гонки).
async function ensureUserDek(userId) {
    const hit = dekCache.get(userId);
    if (hit && hit.expires > Date.now()) return hit.dek;

    const { rows } = await pool.query('SELECT enc_dek FROM users WHERE id = $1', [userId]);
    if (!rows[0]) throw new Error(`Пользователь id=${userId} не найден`);
    if (rows[0].enc_dek) return cacheDek(userId, unwrapUserDek(rows[0].enc_dek, userId));

    const dek = generateDek();
    const upd = await pool.query(
        'UPDATE users SET enc_dek = $1 WHERE id = $2 AND enc_dek IS NULL RETURNING enc_dek',
        [wrapDek(dek, userId), userId]
    );
    if (upd.rows[0]) return cacheDek(userId, dek);

    // другой запрос успел раньше – берём его ключ
    const again = await pool.query('SELECT enc_dek FROM users WHERE id = $1', [userId]);
    return cacheDek(userId, unwrapUserDek(again.rows[0].enc_dek, userId));
}

async function encryptFor(userId, field, text) {
    return encryptField(await ensureUserDek(userId), userId, field, text);
}

// Расшифровывает секретные поля строки password_items (если она зашифрована)
async function decryptItemRow(row) {
    if (!row) return null;
    if (row.encrypted && row.user_id != null) {
        const dek = await ensureUserDek(row.user_id);
        row.password = decryptField(dek, row.user_id, 'password', row.password);
        row.notes = decryptField(dek, row.user_id, 'notes', row.notes);
    }
    delete row.encrypted;
    return row;
}

// ======================= Сброс пароля по коду из письма =======================

const RESET_MAX_ATTEMPTS = 5;

// Новый код аннулирует прежние неиспользованные коды пользователя
async function createResetCode(userId, codeHash, minutes = 10) {
    await pool.query('UPDATE password_reset_codes SET used_at = NOW() WHERE user_id = $1 AND used_at IS NULL', [userId]);
    await pool.query(
        `INSERT INTO password_reset_codes (user_id, code_hash, expires_at)
         VALUES ($1, $2, NOW() + make_interval(mins => $3::int))`,
        [userId, codeHash, minutes]
    );
}

// Проверка кода. Каждая проверка сначала занимает попытку (UPDATE атомарный), поэтому пачка
// одновременных запросов не даст больше RESET_MAX_ATTEMPTS попыток подбора. Верный код гасится.
async function verifyResetCode(userId, codeHash) {
    const attempt = await pool.query(
        `UPDATE password_reset_codes SET attempts = attempts + 1
         WHERE id = (SELECT id FROM password_reset_codes
                     WHERE user_id = $1 AND used_at IS NULL AND expires_at > NOW()
                     ORDER BY id DESC LIMIT 1)
           AND used_at IS NULL AND expires_at > NOW() AND attempts < $2
         RETURNING id, code_hash`,
        [userId, RESET_MAX_ATTEMPTS]
    );
    const row = attempt.rows[0];
    if (!row) return false;

    const a = Buffer.from(String(row.code_hash), 'hex');
    const b = Buffer.from(String(codeHash), 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;

    const used = await pool.query(
        'UPDATE password_reset_codes SET used_at = NOW() WHERE id = $1 AND used_at IS NULL RETURNING id',
        [row.id]
    );
    return used.rows.length > 0;
}

async function cleanupResetCodes() {
    await pool.query("DELETE FROM password_reset_codes WHERE expires_at < NOW() - INTERVAL '1 day'");
}

// ======================= Записи (у каждого пользователя свои) =======================

const SORTS = {
    new: 'p.id DESC',
    title_asc: 'LOWER(p.title) ASC, p.id ASC',
    title_desc: 'LOWER(p.title) DESC, p.id DESC',
};

// Страница списка: первые `limit` записей пользователя с учётом поиска (по началу названия),
// фильтра по категории ('' – все, 'none' – без категории, число – id категории) и сортировки.
async function getPasswordsPage(userId, { search = '', category = '', sort = 'new', limit = 5 } = {}) {
    const where = ['p.user_id = $1'];
    const params = [userId];

    if (search) {
        // поиск по первой букве/началу названия: «i» → Instagram, iCloud (но не «Mail»)
        params.push(`${escapeLike(search)}%`);
        where.push(`p.title ILIKE $${params.length}`);
    }
    if (category === 'none') {
        where.push('p.category_id IS NULL');
    } else if (category !== '' && category != null) {
        params.push(category);
        where.push(`p.category_id = $${params.length}`);
    }
    const w = 'WHERE ' + where.join(' AND ');
    const order = SORTS[sort] || SORTS.new;

    const total = Number(
        (await pool.query(`SELECT COUNT(*) FROM password_items p ${w}`, params)).rows[0].count
    );
    const { rows } = await pool.query(
        `SELECT p.id, p.title, p.username, p.category_id, c.name AS category_name, p.created_at
         FROM password_items p
         LEFT JOIN categories c ON c.id = p.category_id
         ${w}
         ORDER BY ${order}
         LIMIT $${params.length + 1}`,
        [...params, limit]
    );
    return { rows, total };
}

// Запись возвращается только владельцу (чужая запись = «не найдена»), секретные поля расшифрованы
async function getPasswordById(id, userId) {
    const result = await pool.query(
        `SELECT p.*, c.name AS category_name
         FROM password_items p
         LEFT JOIN categories c ON c.id = p.category_id
         WHERE p.id = $1 AND p.user_id = $2`,
        [id, userId]
    );
    return decryptItemRow(result.rows[0] || null);
}

async function createPassword(userId, title, username, password, categoryId = null, url = null, notes = null) {
    const dek = await ensureUserDek(userId);
    const result = await pool.query(
        `INSERT INTO password_items (user_id, title, username, password, url, notes, category_id, encrypted)
         VALUES ($1, $2, $3, $4, $5, $6, $7, TRUE)
         RETURNING id, user_id, title, username, url, category_id, created_at, updated_at`,
        [userId, title, username,
         encryptField(dek, userId, 'password', password), url,
         encryptField(dek, userId, 'notes', notes), categoryId]
    );
    return result.rows[0];
}

async function updatePassword(id, userId, title, username, password, categoryId = null, url = null, notes = null) {
    const dek = await ensureUserDek(userId);
    const result = await pool.query(
        `UPDATE password_items
         SET title = $1, username = $2, password = $3, url = $4, notes = $5, category_id = $6,
             encrypted = TRUE, updated_at = NOW()
         WHERE id = $7 AND user_id = $8
         RETURNING id, user_id, title, username, url, category_id, created_at, updated_at`,
        [title, username,
         encryptField(dek, userId, 'password', password), url,
         encryptField(dek, userId, 'notes', notes), categoryId, id, userId]
    );
    return result.rows[0] || null;
}

async function deletePassword(id, userId) {
    const result = await pool.query(
        'DELETE FROM password_items WHERE id = $1 AND user_id = $2',
        [id, userId]
    );
    return result.rowCount > 0;
}

// Дубль = такое же название И такой же логин у ТОГО ЖЕ пользователя (без учёта регистра).
// excludeId – id редактируемой записи, чтобы она не считалась дублем самой себя.
async function findDuplicatePassword(userId, title, username, excludeId = null) {
    const result = await pool.query(
        `SELECT id FROM password_items
         WHERE user_id = $1
           AND LOWER(title) = LOWER($2)
           AND LOWER(username) = LOWER($3)
           AND ($4::int IS NULL OR id <> $4::int)
         LIMIT 1`,
        [userId, title, username, excludeId]
    );
    return result.rows[0] || null;
}

// ======================= Категории (у каждого пользователя свои) =======================

async function getAllCategories(userId) {
    const result = await pool.query(
        'SELECT id, name FROM categories WHERE user_id = $1 ORDER BY name',
        [userId]
    );
    return result.rows;
}

// Категории пользователя со счётчиком его записей
async function getAllCategoriesWithCount(userId) {
    const result = await pool.query(
        `SELECT c.id, c.name, COUNT(p.id) AS items_count
         FROM categories c
         LEFT JOIN password_items p ON p.category_id = c.id
         WHERE c.user_id = $1
         GROUP BY c.id, c.name
         ORDER BY c.name`,
        [userId]
    );
    return result.rows.map(r => ({ ...r, items_count: Number(r.items_count) }));
}

async function getCategoryById(id, userId) {
    const result = await pool.query(
        'SELECT id, name FROM categories WHERE id = $1 AND user_id = $2',
        [id, userId]
    );
    return result.rows[0] || null;
}

async function getCategoryByName(name, userId) {
    const result = await pool.query(
        'SELECT id, name FROM categories WHERE user_id = $1 AND LOWER(name) = LOWER($2)',
        [userId, name]
    );
    return result.rows[0] || null;
}

async function countCategoryItems(id) {
    const result = await pool.query(
        'SELECT COUNT(*) AS n FROM password_items WHERE category_id = $1',
        [id]
    );
    return Number(result.rows[0].n);
}

async function createCategory(userId, name) {
    const result = await pool.query(
        'INSERT INTO categories (user_id, name) VALUES ($1, $2) RETURNING id, name',
        [userId, name]
    );
    return result.rows[0];
}

// Удаляется только пустая категория самого пользователя.
// Внешний ключ защищает и при одновременных запросах (проверка в конце операции).
async function deleteCategoryIfEmpty(id, userId) {
    try {
        const result = await pool.query(
            'DELETE FROM categories WHERE id = $1 AND user_id = $2',
            [id, userId]
        );
        return result.rowCount > 0 ? 'deleted' : 'not_found';
    } catch (err) {
        if (err.code === '23503') return 'in_use';
        throw err;
    }
}

module.exports = {
    pool,
    logToDb,
    createUser,
    getUserByUsername,
    getUserByEmail,
    getUserByLoginOrEmail,
    getUserById,
    getUserPasswordHash,
    updateUserPasswordHash,
    setUserEmail,
    ensureUserDek,
    encryptFor,
    createResetCode,
    verifyResetCode,
    cleanupResetCodes,
    warmUp,
    closePools,
    getPasswordsPage,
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
};
