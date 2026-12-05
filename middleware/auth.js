// Вход через сессию: после входа в req.session лежит id и логин пользователя.

// Кладёт в req.user данные вошедшего пользователя (или null) и сообщение flash
function attachUser(req, res, next) {
    const s = req.session;
    req.user = s && s.userId ? { id: s.userId, name: s.username, role: 'user' } : null;

    // user всегда доступен в шаблонах (для гостя – заглушка без id)
    res.locals.user = req.user || { name: 'Гость', role: 'guest' };
    res.locals.currentPath = req.path;      // для подсветки пункта меню в шапке

    // flash-сообщение показывается один раз
    res.locals.flash = null;
    if (s && s.flash) {
        res.locals.flash = s.flash;
        delete s.flash;
    }
    next();
}

// Страницы – редирект на вход, JSON-запросы – 401
function requireAuth(req, res, next) {
    if (req.user) return next();

    const url = req.originalUrl;
    if (url.startsWith('/web/') || url.startsWith('/events')) {
        return res.status(401).json({ error: 'unauthorized' });
    }
    res.redirect('/login');
}

module.exports = { attachUser, requireAuth };
