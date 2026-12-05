// Проверка: подходит ли мастер-ключ сервера к ключам данных пользователей в БД.
const { pool } = require('../db');
const { unwrapDek } = require('./crypto');

async function checkKeys() {
    const { rows } = await pool.query('SELECT id, username, enc_dek FROM users WHERE enc_dek IS NOT NULL ORDER BY id');
    const ok = [];
    const broken = [];
    for (const u of rows) {
        try {
            unwrapDek(u.enc_dek, u.id);
            ok.push(u);
        } catch (err) {
            broken.push(u);
        }
    }
    return { total: rows.length, ok, broken };
}

// Сколько зашифрованных записей у пользователя
async function countEncryptedItems(userId) {
    const r = await pool.query('SELECT COUNT(*) FROM password_items WHERE user_id = $1 AND encrypted = TRUE', [userId]);
    return Number(r.rows[0].count);
}

// ОПАСНО: удаляет зашифрованные записи пользователей, чей ключ потерян (расшифровать их всё равно нельзя),
// и сбрасывает ключ: при следующем сохранении записи пользователю создастся новый.
async function resetBroken(users) {
    let deleted = 0;
    for (const u of users) {
        const r = await pool.query('DELETE FROM password_items WHERE user_id = $1 AND encrypted = TRUE', [u.id]);
        deleted += r.rowCount;
        await pool.query('UPDATE users SET enc_dek = NULL WHERE id = $1', [u.id]);
    }
    return deleted;
}

module.exports = { checkKeys, countEncryptedItems, resetBroken };
