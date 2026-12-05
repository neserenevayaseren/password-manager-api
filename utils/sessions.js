// Завершение сессий пользователя (после смены или сброса пароля).
// Работает с хранилищем сессий в памяти (MemoryStore); для других хранилищ без метода all() ничего не делает.

function destroyUserSessions(store, userId, exceptSid = null) {
    return new Promise(resolve => {
        if (!store || typeof store.all !== 'function') return resolve(0);
        store.all((err, sessions) => {
            if (err || !sessions) return resolve(0);
            const entries = Array.isArray(sessions)
                ? sessions.map(s => [s.id, s])
                : Object.entries(sessions);
            const victims = entries
                .filter(([sid, s]) => s && s.userId === userId && sid !== exceptSid)
                .map(([sid]) => sid);
            if (victims.length === 0) return resolve(0);
            let left = victims.length;
            victims.forEach(sid => store.destroy(sid, () => { if (--left === 0) resolve(victims.length); }));
        });
    });
}

module.exports = { destroyUserSessions };
