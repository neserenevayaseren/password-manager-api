// Избранное и настройки интерфейса пользователя (ПЗ4). Все запросы параметризованы
// и всегда ограничены user_id владельца: чужие записи в избранное добавить нельзя.
const { pool } = require('../db');

// Избранное в заданном пользователем порядке (название и логин в БД не шифруются)
async function listFavorites(userId) {
    const { rows } = await pool.query(
        `SELECT p.id, p.title, p.username, p.category_id, c.name AS category_name, f.position
         FROM favorites f
         JOIN password_items p ON p.id = f.item_id AND p.user_id = f.user_id
         LEFT JOIN categories c ON c.id = p.category_id
         WHERE f.user_id = $1
         ORDER BY f.position, p.id`,
        [userId]
    );
    return rows;
}

// false – записи нет или она чужая; повторное добавление безвредно (идемпотентно)
async function addFavorite(userId, itemId) {
    const own = await pool.query('SELECT 1 FROM password_items WHERE id = $1 AND user_id = $2', [itemId, userId]);
    if (own.rowCount === 0) return false;
    await pool.query(
        `INSERT INTO favorites (user_id, item_id, position)
         VALUES ($1, $2, COALESCE((SELECT MAX(position) + 1 FROM favorites WHERE user_id = $1), 0))
         ON CONFLICT (user_id, item_id) DO NOTHING`,
        [userId, itemId]
    );
    return true;
}

async function removeFavorite(userId, itemId) {
    const r = await pool.query('DELETE FROM favorites WHERE user_id = $1 AND item_id = $2', [userId, itemId]);
    return r.rowCount > 0;
}

async function clearFavorites(userId) {
    await pool.query('DELETE FROM favorites WHERE user_id = $1', [userId]);
}

// Новый порядок: ids должны состоять ровно из тех записей, что сейчас в избранном.
// false – состав не совпал (список на клиенте устарел).
async function setFavoritesOrder(userId, ids) {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const cur = await client.query('SELECT item_id FROM favorites WHERE user_id = $1 FOR UPDATE', [userId]);
        const have = new Set(cur.rows.map(r => r.item_id));
        if (have.size !== ids.length || ids.some(id => !have.has(id))) {
            await client.query('ROLLBACK');
            return false;
        }
        await client.query(
            `UPDATE favorites f SET position = t.ord - 1
             FROM unnest($2::int[]) WITH ORDINALITY AS t(id, ord)
             WHERE f.user_id = $1 AND f.item_id = t.id`,
            [userId, ids]
        );
        await client.query('COMMIT');
        return true;
    } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
    } finally {
        client.release();
    }
}

// null – настройки ещё не сохранялись
async function getSettings(userId) {
    const { rows } = await pool.query('SELECT theme, language FROM user_settings WHERE user_id = $1', [userId]);
    return rows[0] || null;
}

// Передавать можно одно поле: второе сохранит прежнее значение (или значение по умолчанию)
async function saveSettings(userId, { theme = null, language = null }) {
    const { rows } = await pool.query(
        `INSERT INTO user_settings (user_id, theme, language)
         VALUES ($1, COALESCE($2, 'light'), COALESCE($3, 'ru'))
         ON CONFLICT (user_id) DO UPDATE
            SET theme = COALESCE($2, user_settings.theme),
                language = COALESCE($3, user_settings.language),
                updated_at = NOW()
         RETURNING theme, language`,
        [userId, theme, language]
    );
    return rows[0];
}

module.exports = {
    listFavorites, addFavorite, removeFavorite, clearFavorites, setFavoritesOrder, getSettings, saveSettings,
};
