// Переключатели темы и языка в меню серверных страниц. Те же ключи localStorage, что у React-клиента
// (pm.theme, pm.lang), поэтому выбор действует на всех страницах. Переводится только меню:
// тексты самих серверных страниц остаются на русском.
(function () {
    var T = {
        ru: { 'home.title': 'Менеджер паролей', 'nav.home': 'Главная', 'nav.catalog': 'Каталог', 'nav.favorites': 'Избранное',
              'nav.dashboard': 'Кабинет', 'nav.about': 'О проекте', 'nav.login': 'Войти', 'nav.logout': 'Выйти',
              toLight: 'Включить светлую тему', toDark: 'Включить тёмную тему' },
        en: { 'home.title': 'Password Manager', 'nav.home': 'Home', 'nav.catalog': 'Catalog', 'nav.favorites': 'Favorites',
              'nav.dashboard': 'Dashboard', 'nav.about': 'About', 'nav.login': 'Log in', 'nav.logout': 'Log out',
              toLight: 'Switch to light theme', toDark: 'Switch to dark theme' },
    };
    var root = document.documentElement;
    var authed = document.body && document.body.hasAttribute('data-auth');

    function store(key, value) { try { localStorage.setItem(key, value); } catch (e) { /* хранилище недоступно */ } }
    function read(key, allowed) {
        try { var v = localStorage.getItem(key); return allowed.indexOf(v) >= 0 ? v : null; } catch (e) { return null; }
    }
    function currentLang() {
        return read('pm.lang', ['ru', 'en']) || ((navigator.language || '').toLowerCase().indexOf('en') === 0 ? 'en' : 'ru');
    }
    function save(patch) {
        if (!authed) return;
        fetch('/web/settings', {
            method: 'PUT', credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(patch),
        }).catch(function () { /* локальный выбор уже применён */ });
    }

    var toggle = document.getElementById('theme-toggle');

    function applyTheme(theme) {
        root.dataset.theme = theme;
        store('pm.theme', theme);
        if (toggle) {
            var lang = T[currentLang()];
            toggle.textContent = theme === 'dark' ? '☀️' : '🌙';
            toggle.title = toggle.ariaLabel = theme === 'dark' ? lang.toLight : lang.toDark;
        }
    }
    function applyLang(lang) {
        store('pm.lang', lang);
        root.lang = lang;
        document.querySelectorAll('[data-i18n]').forEach(function (el) { el.textContent = T[lang][el.getAttribute('data-i18n')]; });
        document.querySelectorAll('.lang-btn').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-lang') === lang); });
        applyTheme(root.dataset.theme || 'light');   // обновляет подпись кнопки темы
    }

    if (toggle) toggle.addEventListener('click', function () {
        var next = root.dataset.theme === 'dark' ? 'light' : 'dark';
        applyTheme(next);
        save({ theme: next });
    });
    document.querySelectorAll('.lang-btn').forEach(function (b) {
        b.addEventListener('click', function () { var l = b.getAttribute('data-lang'); applyLang(l); save({ language: l }); });
    });

    applyLang(currentLang());

    // вошедший пользователь: берём сохранённые в БД настройки (мог поменять на другом устройстве)
    if (authed) {
        fetch('/web/settings', { credentials: 'same-origin' })
            .then(function (r) { return r.ok ? r.json() : null; })
            .then(function (d) {
                if (!d || !d.settings) return;
                applyTheme(d.settings.theme);
                applyLang(d.settings.language);
            })
            .catch(function () {});
    }
})();
