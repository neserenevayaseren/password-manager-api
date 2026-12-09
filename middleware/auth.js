
function attachUser(req, res, next) {
    const s = req.session;
    req.user = s && s.userId ? { id: s.userId, name: s.username, role: 'user' } : null;

    res.locals.user = req.user || { name: 'Гость', role: 'guest' };
    res.locals.currentPath = req.path;

    res.locals.flash = null;
    if (s && s.flash) {
        res.locals.flash = s.flash;
        delete s.flash;
    }
    next();
}

function requireAuth(req, res, next) {
    if (req.user) return next();

    const url = req.originalUrl;
    if (url.startsWith('/web/') || url.startsWith('/events')) {
        return res.status(401).json({ error: 'unauthorized' });
    }
    res.redirect('/login');
}

module.exports = { attachUser, requireAuth };
