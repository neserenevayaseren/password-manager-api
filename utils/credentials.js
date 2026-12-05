// Хранимый «пароль» = bcrypt от комбинации «логин + пароль», а не от одного пароля.
// Поэтому у двух пользователей с одинаковым паролем хэши разные, а хэш одного
// пользователя не подойдёт к другому логину.
//
// Формат в БД: 'v2$' + bcrypt-хэш. Старые записи (bcrypt только от пароля, без префикса)
// по-прежнему проверяются и при первом успешном входе пересохраняются в новом формате.
const crypto = require('crypto');
const bcrypt = require('bcrypt');

const PREFIX = 'v2$';

// bcrypt учитывает только первые 72 байта, а «логин + пароль» может быть длиннее,
// поэтому комбинация сначала сжимается SHA-256 (результат – 44 символа base64).
// Логин приводится к нижнему регистру: «Dasha» и «dasha» – один и тот же логин.
// Разделитель \n не может встретиться в логине (пробелы в логине запрещены).
function combine(username, password) {
    return crypto.createHash('sha256')
        .update(`${String(username).toLowerCase()}\n${password}`)
        .digest('base64');
}

async function hashCredentials(username, password) {
    return PREFIX + await bcrypt.hash(combine(username, password), 10);
}

// Заглушка для несуществующего логина: сравнение всё равно выполняется (одинаковое время ответа)
const DUMMY_HASH = PREFIX + bcrypt.hashSync(combine('nobody', 'dummy-password-for-timing'), 10);

// storedHash – значение из БД (или null, если пользователя нет).
// Возвращает { ok, upgrade }: upgrade = true, если хэш старого формата и его нужно пересохранить.
async function verifyCredentials(username, password, storedHash) {
    if (!storedHash) {
        await bcrypt.compare(combine(username, password), DUMMY_HASH.slice(PREFIX.length));
        return { ok: false, upgrade: false };
    }
    if (storedHash.startsWith(PREFIX)) {
        const ok = await bcrypt.compare(combine(username, password), storedHash.slice(PREFIX.length));
        return { ok, upgrade: false };
    }
    const ok = await bcrypt.compare(password, storedHash);   // старый формат
    return { ok, upgrade: ok };
}

module.exports = { hashCredentials, verifyCredentials };
