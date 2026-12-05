// Защита от перебора: ограничение числа попыток с временной блокировкой.
//
// Попытка засчитывается ДО проверки пароля (consume), а при успехе возвращается (refund/clear).
// Поэтому пачка одновременных запросов не обходит лимит: каждый запрос занимает «слот»
// до того, как начнётся дорогая проверка bcrypt. Счётчики хранятся в памяти сервера
// (как и сессии) и обновляются синхронно, без гонок между запросами.
//
// После max неудачных попыток следующая попытка блокируется на baseLockMs, при повторных
// блокировках время удваивается (15 мин → 30 мин → 1 ч … до maxLockMs).

const HOUR = 60 * 60 * 1000;
const MINUTE = 60 * 1000;

class Limiter {
    constructor({ max, windowMs, baseLockMs, maxLockMs = 24 * HOUR, memoryMs = 24 * HOUR, maxEntries = 50000, now = Date.now }) {
        Object.assign(this, { max, windowMs, baseLockMs, maxLockMs, memoryMs, maxEntries, now });
        this.map = new Map();
    }

    // Занять попытку. { allowed, remaining, retryAfterSec }
    consume(key) {
        const t = this.now();
        let e = this.map.get(key);
        if (!e) {
            if (this.map.size >= this.maxEntries) this._makeRoom(t);
            e = { fails: 0, windowStart: t, lockCount: 0, lockedUntil: 0, updated: t };
            this.map.set(key, e);
        }

        if (e.lockedUntil > t) {
            return { allowed: false, remaining: 0, retryAfterSec: Math.ceil((e.lockedUntil - t) / 1000) };
        }
        if (t - e.windowStart > this.windowMs) { e.fails = 0; e.windowStart = t; }
        if (t - e.updated > this.memoryMs) e.lockCount = 0;
        e.updated = t;

        if (e.fails >= this.max) {
            e.lockCount += 1;
            const lockMs = Math.min(this.baseLockMs * 2 ** (e.lockCount - 1), this.maxLockMs);
            e.lockedUntil = t + lockMs;
            e.fails = 0;
            e.windowStart = t;
            return { allowed: false, remaining: 0, retryAfterSec: Math.ceil(lockMs / 1000) };
        }

        e.fails += 1;
        return { allowed: true, remaining: this.max - e.fails, retryAfterSec: 0 };
    }

    // Вернуть одну попытку (успешный вход не должен «копить» счётчик общего лимита)
    refund(key) {
        const e = this.map.get(key);
        if (e && e.fails > 0) e.fails -= 1;
    }

    // Полный сброс (успешный вход сбрасывает счётчик этого логина)
    clear(key) {
        this.map.delete(key);
    }

    cleanup() {
        const t = this.now();
        const ttl = Math.max(this.windowMs, this.memoryMs);
        for (const [key, e] of this.map) {
            if (e.lockedUntil <= t && t - e.updated > ttl) this.map.delete(key);
        }
    }

    _makeRoom(t) {
        this.cleanup();
        // защита памяти: если всё ещё переполнено, удаляем самые старые записи
        for (const key of this.map.keys()) {
            if (this.map.size < this.maxEntries) break;
            const e = this.map.get(key);
            if (e.lockedUntil <= t) this.map.delete(key);
        }
    }
}

const limiters = {
    // вход: 5 попыток на пару «адрес + логин» и 30 неудач с одного адреса (перебор разных логинов)
    loginPair:     new Limiter({ max: 5,  windowMs: 15 * MINUTE, baseLockMs: 15 * MINUTE }),
    loginIp:       new Limiter({ max: 30, windowMs: 15 * MINUTE, baseLockMs: 15 * MINUTE }),
    // «забыли пароль»: чтобы нельзя было заспамить чужую почту (отправка кода)
    forgotIp:      new Limiter({ max: 20, windowMs: HOUR, baseLockMs: HOUR }),
    forgotTarget:  new Limiter({ max: 3,  windowMs: HOUR, baseLockMs: HOUR }),
    // ввод кода из письма: подбор 6-значного кода
    codeIp:        new Limiter({ max: 15, windowMs: 15 * MINUTE, baseLockMs: 15 * MINUTE }),
    codeTarget:    new Limiter({ max: 5,  windowMs: 15 * MINUTE, baseLockMs: 15 * MINUTE }),
    // действия в профиле, где нужен текущий пароль (смена пароля и e-mail)
    sensitive:     new Limiter({ max: 5,  windowMs: 15 * MINUTE, baseLockMs: 15 * MINUTE }),
};

function formatWait(sec) {
    if (sec < 60) return `${sec} сек.`;
    if (sec < 3600) return `${Math.ceil(sec / 60)} мин.`;
    return `${Math.ceil(sec / 3600)} ч.`;
}

// Периодическая очистка устаревших счётчиков
function startCleanup() {
    const timer = setInterval(() => Object.values(limiters).forEach(l => l.cleanup()), 10 * MINUTE);
    timer.unref();
}

module.exports = { Limiter, limiters, formatWait, startCleanup };
