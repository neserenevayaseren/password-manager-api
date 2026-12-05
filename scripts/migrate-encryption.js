// Ручной запуск миграции: npm run migrate:encrypt [-- --purge-orphans]
require('../utils/loadEnv');
const { migrateEncryption } = require('../utils/migrateEncryption');
const { closePools } = require('../db');

migrateEncryption({ purgeOrphans: process.argv.includes('--purge-orphans') })
    .then(({ migrated, orphans }) => {
        console.log(`Зашифровано записей: ${migrated}`);
        if (orphans > 0) {
            console.log(`Записей без владельца (остались открытым текстом): ${orphans}.`);
            console.log('Удалить их: npm run migrate:encrypt -- --purge-orphans');
        }
    })
    .catch(err => { console.error('Ошибка миграции:', err.message); process.exitCode = 1; })
    .finally(() => closePools());
