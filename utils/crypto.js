// Шифрование секретных данных (AES-256-GCM) по схеме «конвертного» шифрования.
//
//   мастер-ключ сервера (ENCRYPTION_KEY или файл .keys/master.key)
//        └─ шифрует ключ данных пользователя (DEK, 32 случайных байта, у каждого свой)
//               └─ шифрует секретные поля записей (пароль, заметки)
//
// В базе лежат только шифртексты: утечка одной БД ничего не раскрывает.
// Ключ данных привязан к пользователю, а каждое поле – к «пользователь + имя поля»
// (AAD в GCM): шифртекст нельзя незаметно подменить записью другого пользователя
// или подставить заметки вместо пароля.
//
// Формат значения: v1.<iv>.<tag>.<шифртекст> (base64url, разделитель – точка).

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const VERSION = 'v1';
const ALGO = 'aes-256-gcm';
const IV_LEN = 12;
const TAG_LEN = 16;
const KEY_LEN = 32;

const KEY_FILE = process.env.ENCRYPTION_KEY_FILE || path.join(__dirname, '..', '.keys', 'master.key');

let masterKey = null;

function parseHexKey(hex, source) {
    const value = String(hex).trim();
    if (!/^[0-9a-fA-F]{64}$/.test(value)) {
        throw new Error(`${source}: ключ шифрования должен быть строкой из 64 hex-символов (32 байта)`);
    }
    return Buffer.from(value, 'hex');
}

// Мастер-ключ сервера: из переменной окружения, иначе из файла.
// Если файла ещё нет, он создаётся при первом запуске (удобно для разработки).
function getMasterKey() {
    if (masterKey) return masterKey;

    if (process.env.ENCRYPTION_KEY) {
        masterKey = parseHexKey(process.env.ENCRYPTION_KEY, 'ENCRYPTION_KEY');
        return masterKey;
    }

    if (fs.existsSync(KEY_FILE)) {
        masterKey = parseHexKey(fs.readFileSync(KEY_FILE, 'utf8'), KEY_FILE);
        return masterKey;
    }

    fs.mkdirSync(path.dirname(KEY_FILE), { recursive: true });
    const hex = crypto.randomBytes(KEY_LEN).toString('hex');
    fs.writeFileSync(KEY_FILE, hex + '\n', { mode: 0o600, flag: 'wx' });
    console.warn(`🔑 Создан мастер-ключ шифрования: ${KEY_FILE}\n` +
        '   Сохраните его резервную копию: без этого ключа записи расшифровать невозможно.');
    masterKey = Buffer.from(hex, 'hex');
    return masterKey;
}

// Есть ли уже мастер-ключ (без его создания)
function hasMasterKey() {
    return !!process.env.ENCRYPTION_KEY || fs.existsSync(KEY_FILE);
}

function encrypt(key, aad, plaintext) {
    const iv = crypto.randomBytes(IV_LEN);
    const cipher = crypto.createCipheriv(ALGO, key, iv, { authTagLength: TAG_LEN });
    cipher.setAAD(Buffer.from(aad, 'utf8'));
    const data = Buffer.isBuffer(plaintext) ? plaintext : Buffer.from(String(plaintext), 'utf8');
    const ct = Buffer.concat([cipher.update(data), cipher.final()]);
    return [VERSION, iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), ct.toString('base64url')].join('.');
}

function decrypt(key, aad, value) {
    const parts = String(value).split('.');
    if (parts.length !== 4 || parts[0] !== VERSION) throw new Error('Неверный формат шифртекста');
    const iv = Buffer.from(parts[1], 'base64url');
    const tag = Buffer.from(parts[2], 'base64url');
    const ct = Buffer.from(parts[3], 'base64url');
    if (iv.length !== IV_LEN || tag.length !== TAG_LEN) throw new Error('Неверный формат шифртекста');
    try {
        const decipher = crypto.createDecipheriv(ALGO, key, iv, { authTagLength: TAG_LEN });
        decipher.setAAD(Buffer.from(aad, 'utf8'));
        decipher.setAuthTag(tag);
        return Buffer.concat([decipher.update(ct), decipher.final()]);
    } catch (err) {
        // неверный ключ или данные изменены – GCM это обнаруживает
        throw new Error('Не удалось расшифровать данные: ключ неверный или данные повреждены');
    }
}

// ---- Ключ данных пользователя (DEK) ----

function generateDek() {
    return crypto.randomBytes(KEY_LEN);
}

function wrapDek(dek, userId) {
    return encrypt(getMasterKey(), `dek:${userId}`, dek);
}

function unwrapDek(wrapped, userId) {
    return decrypt(getMasterKey(), `dek:${userId}`, wrapped);
}

// ---- Поля записей ----

function encryptField(dek, userId, field, text) {
    if (text === null || text === undefined) return null;
    return encrypt(dek, `${userId}:${field}`, text);
}

function decryptField(dek, userId, field, value) {
    if (value === null || value === undefined) return null;
    return decrypt(dek, `${userId}:${field}`, value).toString('utf8');
}

function looksEncrypted(value) {
    return typeof value === 'string' && /^v1\.[\w-]+\.[\w-]+\.[\w-]*$/.test(value);
}

// Код восстановления пароля хранится в виде HMAC (ключ – мастер-ключ сервера, значение привязано
// к пользователю): по одной утечке БД коды не подобрать
function hashResetCode(userId, code) {
    return crypto.createHmac('sha256', getMasterKey()).update(`reset:${userId}:${code}`).digest('hex');
}

// только для тестов: сбросить кэш мастер-ключа
function _resetMasterKey() { masterKey = null; }

module.exports = { generateDek, wrapDek, unwrapDek, encryptField, decryptField, looksEncrypted, hashResetCode, getMasterKey, hasMasterKey, KEY_FILE, _resetMasterKey };
