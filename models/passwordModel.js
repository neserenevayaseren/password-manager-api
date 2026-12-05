const { pool, encryptFor } = require('../db');
const ApiError = require('../utils/ApiError');

// Через API секретные поля (password, notes) недоступны ни на чтение, ни на запись:
// в ответы попадают только эти колонки.
const SORT = { id: 'id', title: 'title', username: 'username', created_at: 'created_at' };
const COLS = 'id, title, username, url, category_id, user_id, created_at, updated_at';
const UPDATABLE = ['title', 'username', 'url', 'category_id'];

async function list({ page, limit, sort, order, search, category_id, user_id }) {
    const where = [];
    const params = [];
    if (search) {
        params.push(`%${search.replace(/[%_\\]/g, '\\$&')}%`);
        where.push(`(title ILIKE $${params.length} OR username ILIKE $${params.length})`);
    }
    if (category_id) { params.push(category_id); where.push(`category_id = $${params.length}`); }
    if (user_id)     { params.push(user_id);     where.push(`user_id = $${params.length}`); }
    const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const dir = order === 'asc' ? 'ASC' : 'DESC';

    const total = Number((await pool.query(`SELECT COUNT(*) FROM password_items ${w}`, params)).rows[0].count);
    const { rows } = await pool.query(
        `SELECT ${COLS} FROM password_items ${w}
         ORDER BY ${SORT[sort]} ${dir}, id ${dir}
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, limit, (page - 1) * limit]
    );
    return { rows, total };
}

async function getById(id) {
    const { rows } = await pool.query(`SELECT ${COLS} FROM password_items WHERE id = $1`, [id]);
    return rows[0] || null;
}

// d.password – пароль, сгенерированный сервером; в базу он попадает только зашифрованным
async function create(d) {
    const password = await encryptFor(d.user_id, 'password', d.password);
    const { rows } = await pool.query(
        `INSERT INTO password_items (title, username, password, url, category_id, user_id, encrypted)
         VALUES ($1, $2, $3, $4, $5, $6, TRUE) RETURNING ${COLS}`,
        [d.title, d.username, password, d.url ?? null, d.category_id ?? null, d.user_id]
    );
    return rows[0];
}

// fields: title, username, url, category_id и (только изнутри сервера) password – новый пароль.
// Владельца записи менять нельзя: секреты зашифрованы ключом владельца.
async function update(id, fields) {
    const data = { ...fields };
    if (data.password !== undefined) {
        const owner = await pool.query('SELECT user_id FROM password_items WHERE id = $1', [id]);
        if (!owner.rows[0]) return null;
        if (owner.rows[0].user_id == null) {
            throw ApiError.badRequest('У записи нет владельца: пароль зашифровать нельзя');
        }
        data.password = await encryptFor(owner.rows[0].user_id, 'password', data.password);
        data.encrypted = true;
    }
    const keys = Object.keys(data).filter(k => [...UPDATABLE, 'password', 'encrypted'].includes(k));
    if (keys.length === 0) return getById(id);
    const sets = keys.map((k, i) => `${k} = $${i + 1}`);
    const { rows } = await pool.query(
        `UPDATE password_items SET ${sets.join(', ')}, updated_at = NOW()
         WHERE id = $${keys.length + 1} RETURNING ${COLS}`,
        [...keys.map(k => data[k]), id]
    );
    return rows[0] || null;
}

async function remove(id) {
    const r = await pool.query('DELETE FROM password_items WHERE id = $1', [id]);
    return r.rowCount > 0;
}

module.exports = { list, getById, create, update, remove };
