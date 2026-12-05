// Диагностика шифрования: npm run check:keys
// Показывает, подходит ли мастер-ключ сервера к данным в БД.
// С ключом --reset-broken удаляет зашифрованные записи тех, чей ключ потерян (необратимо!).
require('../utils/loadEnv');
const { hasMasterKey, KEY_FILE } = require('../utils/crypto');
const { closePools } = require('../db');
const { checkKeys, countEncryptedItems, resetBroken } = require('../utils/keyCheck');

async function main() {
    if (!hasMasterKey()) {
        console.log(`Мастер-ключ не найден: нет ни ENCRYPTION_KEY, ни файла ${KEY_FILE}.`);
        console.log('Положите файл ключа на место (этот скрипт новый ключ не создаёт).');
        return;
    }
    console.log(process.env.ENCRYPTION_KEY ? 'Мастер-ключ: переменная ENCRYPTION_KEY' : `Мастер-ключ: файл ${KEY_FILE}`);

    const { total, ok, broken } = await checkKeys();
    console.log(`Пользователей с ключом данных: ${total}. Подходят: ${ok.length}. Не подходят: ${broken.length}.`);
    if (broken.length === 0) {
        console.log('Всё в порядке: ключ подходит ко всем данным.');
        return;
    }

    console.log('\nНе подходит мастер-ключ для пользователей:');
    for (const u of broken) {
        console.log(`  • ${u.username} (id ${u.id}), зашифрованных записей: ${await countEncryptedItems(u.id)}`);
    }

    if (!process.argv.includes('--reset-broken')) {
        console.log('\nЧто делать:');
        console.log('  1) Если где-то остался прежний файл .keys\\master.key (папка, откуда вы запускали проект раньше),');
        console.log('     скопируйте его в .keys\\master.key этого проекта. Данные станут доступны.');
        console.log('  2) Если прежнего ключа нет, данные расшифровать невозможно. Удалить эти записи и начать заново:');
        console.log('     npm run check:keys -- --reset-broken');
        return;
    }

    const deleted = await resetBroken(broken);
    console.log(`\nГотово: удалено нечитаемых записей: ${deleted}, ключи сброшены (новые создадутся автоматически).`);
    console.log('Перезапустите сервер.');
}

main()
    .catch(err => { console.error('Ошибка:', err.message); process.exitCode = 1; })
    .finally(() => closePools());
