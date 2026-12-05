// Миграция старых данных: зашифровывает записи, сохранённые до появления шифрования.
// Безопасна для повторного запуска: трогает только строки с encrypted = FALSE.
// Запускается автоматически при старте сервера, а вручную: npm run migrate:encrypt
// (с ключом --purge-orphans удаляются записи без владельца: зашифровать их нельзя).

const { pool, ensureUserDek } = require('../db');
const { encryptField } = require('./crypto');

async function migrateEncryption({ purgeOrphans = false } = {}) {
    if (purgeOrphans) {
        await pool.query('DELETE FROM password_items WHERE user_id IS NULL AND encrypted = FALSE');
    }

    const deks = new Map();
    let migrated = 0;

    for (;;) {
        const { rows } = await pool.query(
            `SELECT id, user_id, password, notes FROM password_items
             WHERE encrypted = FALSE AND user_id IS NOT NULL ORDER BY id LIMIT 200`
        );
        if (rows.length === 0) break;

        for (const row of rows) {
            if (!deks.has(row.user_id)) deks.set(row.user_id, await ensureUserDek(row.user_id));
            const dek = deks.get(row.user_id);
            const r = await pool.query(
                `UPDATE password_items SET password = $1, notes = $2, encrypted = TRUE
                 WHERE id = $3 AND encrypted = FALSE`,
                [encryptField(dek, row.user_id, 'password', row.password),
                 encryptField(dek, row.user_id, 'notes', row.notes), row.id]
            );
            migrated += r.rowCount;
        }
    }

    const orphans = Number(
        (await pool.query('SELECT COUNT(*) FROM password_items WHERE encrypted = FALSE')).rows[0].count
    );
    return { migrated, orphans };
}

module.exports = { migrateEncryption };
