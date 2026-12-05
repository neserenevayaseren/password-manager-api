// Клиентская логика интерфейса: счётчики, генератор и надёжность пароля,
// список записей (5 + «Загрузить ещё»), проверка категорий и автообновление вкладок.
(function () {
    'use strict';

    const $ = (sel, root) => (root || document).querySelector(sel);
    const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

    // ------------------------------------------------------------------
    // 0. Глазик в каждом поле пароля: показать/скрыть то, что вводится
    // ------------------------------------------------------------------
    const ICON_EYE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z"/><circle cx="12" cy="12" r="3"/></svg>';
    const ICON_EYE_OFF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 19c-7 0-11-7-11-7a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 7 11 7a18.5 18.5 0 0 1-2.16 3.19"/><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';

    function initPasswordToggles() {
        $$('input[type="password"]').forEach(function (input) {
            if (input.closest('.pw-wrap')) return;
            const wrap = document.createElement('div');
            wrap.className = 'pw-wrap';
            input.parentNode.insertBefore(wrap, input);
            wrap.appendChild(input);

            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'pw-toggle';
            btn.tabIndex = -1;                       // Tab переходит к следующему полю, а не на глазик
            btn.title = 'Показать пароль';
            btn.setAttribute('aria-label', 'Показать пароль');
            btn.innerHTML = ICON_EYE;
            // поле не теряет фокус при нажатии на глазик
            btn.addEventListener('mousedown', function (e) { e.preventDefault(); });
            btn.addEventListener('click', function () {
                const show = input.type === 'password';
                input.type = show ? 'text' : 'password';
                btn.innerHTML = show ? ICON_EYE_OFF : ICON_EYE;
                btn.title = show ? 'Скрыть пароль' : 'Показать пароль';
                btn.setAttribute('aria-label', btn.title);
                input.focus();
            });
            wrap.appendChild(btn);
        });
    }

    // ------------------------------------------------------------------
    // 0б. Формы входа и регистрации всегда пустые: браузер не подставляет сохранённые данные
    //     (поля закрыты от автозаполнения, пока в них не щёлкнули) и не показывает
    //     заполненную форму при возврате кнопкой «Назад» после выхода
    // ------------------------------------------------------------------
    function initFreshForms() {
        $$('input[data-fresh]').forEach(function (el) {
            el.readOnly = true;
            const unlock = function () { el.readOnly = false; };
            el.addEventListener('focus', unlock, { once: true });
            el.addEventListener('pointerdown', unlock, { once: true });
        });
        window.addEventListener('pageshow', function (e) {
            if (!e.persisted) return;
            $$('input[data-fresh]').forEach(function (el) { if (el.form) el.form.reset(); });
        });
    }

    // кнопки с data-busy: пока идёт отправка письма, показываем состояние и защищаем от двойного нажатия
    function initBusyButtons() {
        $$('form').forEach(function (form) {
            form.addEventListener('submit', function (e) {
                const btn = e.submitter || form.querySelector('button[data-busy]');
                if (!btn || !btn.dataset.busy) return;
                setTimeout(function () {
                    btn.disabled = true;
                    btn.textContent = btn.dataset.busy;
                }, 0);
            });
        });
    }

    // Кнопка «Добавить или удалить категорию» в форме записи: отправляет введённое на сервер как черновик
    // (type="button", чтобы Enter в полях по-прежнему сохранял запись, а не уводил на другую страницу)
    function initDraftButtons() {
        $$('[data-draft-submit]').forEach(function (btn) {
            btn.addEventListener('click', function () {
                const form = btn.form;
                if (!form) return;
                form.action = btn.dataset.draftSubmit;
                form.noValidate = true;
                form.submit();
            });
        });
    }

    // код из письма: только цифры, не больше шести
    function initCodeInput() {
        const code = $('#code');
        if (!code) return;
        code.addEventListener('input', function () {
            code.value = code.value.replace(/\D/g, '').slice(0, 6);
        });
    }

    // ------------------------------------------------------------------
    // 1. Счётчики символов под полями ввода
    // ------------------------------------------------------------------
    function initCounters() {
        $$('.char-counter').forEach(counter => {
            const input = document.getElementById(counter.dataset.for);
            if (!input) return;
            const max = input.maxLength;
            const update = () => {
                const len = input.value.length;
                counter.textContent = len + ' / ' + max;
                counter.classList.toggle('near-limit', len > max * 0.8);
                counter.classList.toggle('at-limit', len >= max);
            };
            input.addEventListener('input', update);
            update();
        });
    }

    // ------------------------------------------------------------------
    // 2. Надёжность пароля (только подсказка, на сохранение не влияет).
    //    Алгоритм совпадает с серверным utils/password.js → checkStrength
    // ------------------------------------------------------------------
    const STRENGTH_LABELS = ['очень слабый', 'слабый', 'средний', 'хороший', 'сильный', 'отличный'];
    const STRENGTH_WIDTH = [12, 28, 45, 62, 82, 100];

    function checkStrength(pw) {
        let score = 0;
        if (pw.length >= 8) score++;
        if (pw.length >= 12) score++;
        if (pw.length >= 16) score++;
        const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter(r => r.test(pw)).length;
        if (classes >= 3) score++;
        if (classes === 4) score++;
        if (/(.)\1{2,}/.test(pw) || /^(123|abc|qwerty|password)/i.test(pw)) score = Math.max(0, score - 2);
        return { score: score, label: STRENGTH_LABELS[score] };
    }

    function initStrength() {
        const input = $('#password');
        const box = $('#strength');
        if (!input || !box) return;
        const fill = $('#strength-fill');
        const label = $('#strength-label');

        function update() {
            const value = input.value;
            if (!value) { box.hidden = true; return; }
            const r = checkStrength(value);
            box.hidden = false;
            box.dataset.level = String(r.score);
            fill.style.width = STRENGTH_WIDTH[r.score] + '%';
            label.textContent = 'Надёжность пароля: ' + r.label;
        }
        input.addEventListener('input', update);
        update();
    }

    // ------------------------------------------------------------------
    // 3. Кнопка 🎲 – генерация пароля (с настройками) и кнопка 📋 – копирование
    // ------------------------------------------------------------------
    function initGenerator() {
        const btn = $('#generate-btn');
        const input = $('#password');
        if (!btn || !input) return;

        const lengthEl = $('#gen-length');
        const lengthOut = $('#gen-length-value');
        const sets = ['lowercase', 'uppercase', 'digits', 'symbols'].map(function (name) {
            return { name: name, el: $('#gen-' + name) };
        });
        const ambiguousEl = $('#gen-ambiguous');
        const hasOptions = !!lengthEl && sets.every(function (s) { return s.el; });

        if (hasOptions) {
            lengthEl.addEventListener('input', function () { lengthOut.textContent = lengthEl.value; });
            // нельзя снять последнюю галочку: без наборов символов пароль не из чего собирать
            sets.forEach(function (s) {
                s.el.addEventListener('change', function () {
                    if (!sets.some(function (x) { return x.el.checked; })) {
                        s.el.checked = true;
                        showBanner('Должен остаться включённым хотя бы один набор символов', 'warning');
                        setTimeout(hideBanner, 2500);
                    }
                });
            });
        }

        function buildQuery() {
            const p = new URLSearchParams();
            if (!hasOptions) { p.set('length', '16'); return p; }
            p.set('length', lengthEl.value);
            sets.forEach(function (s) { p.set(s.name, s.el.checked ? '1' : '0'); });
            p.set('ambiguous', ambiguousEl && ambiguousEl.checked ? '1' : '0');
            return p;
        }

        btn.addEventListener('click', async function () {
            btn.disabled = true;
            try {
                const res = await fetch('/api/generate?' + buildQuery().toString());
                if (res.status === 401) { location.href = '/login'; return; }
                if (!res.ok) throw new Error('HTTP ' + res.status);
                const data = await res.json();
                input.value = data.password;
                // input-событие обновляет счётчик символов и надпись о надёжности
                input.dispatchEvent(new Event('input'));
                input.focus();
                input.select();
            } catch (err) {
                showBanner('Не удалось сгенерировать пароль: ' + err.message, 'danger');
            } finally {
                btn.disabled = false;
            }
        });

        const copyBtn = $('#copy-btn');
        if (copyBtn) {
            copyBtn.addEventListener('click', async function () {
                if (!input.value) { input.focus(); return; }
                try {
                    if (navigator.clipboard && window.isSecureContext) {
                        await navigator.clipboard.writeText(input.value);
                    } else {
                        input.select();
                        document.execCommand('copy');
                    }
                    copyBtn.classList.add('copied');
                    copyBtn.textContent = '✓';
                    setTimeout(function () { copyBtn.classList.remove('copied'); copyBtn.textContent = '📋'; }, 1500);
                } catch (err) {
                    showBanner('Не удалось скопировать: выделите пароль и нажмите Ctrl+C', 'warning');
                }
            });
        }
    }

    // ------------------------------------------------------------------
    // 4. Список записей на главной: 5 штук, «Загрузить ещё» (+3), «Свернуть»,
    //    поиск по названию, фильтр по категории, сортировка
    // ------------------------------------------------------------------
    function initList() {
        const body = $('#items-body');
        if (!body) return;

        const INITIAL = 5;   // сколько записей показано сначала
        const STEP = 3;      // сколько добавляет кнопка «Загрузить ещё»

        const searchEl = $('#search');
        const categoryEl = $('#category-filter');
        const sortEl = $('#sort');
        const moreBtn = $('#load-more');
        const collapseBtn = $('#collapse');
        const countEl = $('#list-count');

        const state = { limit: INITIAL, q: '', category: '', sort: 'new' };
        let requestId = 0;

        function filtersActive() {
            return state.q !== '' || state.category !== '';
        }

        function cell(row, className, text) {
            const td = document.createElement('td');
            if (className) {
                const span = document.createElement('span');
                span.className = className;
                span.textContent = text;
                td.appendChild(span);
            } else {
                td.textContent = text;
            }
            row.appendChild(td);
            return td;
        }

        function render(data) {
            body.textContent = '';

            if (data.items.length === 0) {
                const tr = document.createElement('tr');
                const td = document.createElement('td');
                td.colSpan = 5;
                td.className = 'empty-row';
                td.textContent = filtersActive()
                    ? 'Ничего не найдено. Измените поиск или фильтр.'
                    : 'Записей пока нет. Нажмите «Добавить пароль».';
                tr.appendChild(td);
                body.appendChild(tr);
            }

            data.items.forEach(function (item, index) {
                const tr = document.createElement('tr');
                const num = document.createElement('td');
                const badge = document.createElement('span');
                badge.className = 'badge';
                badge.textContent = '#' + (index + 1);
                num.appendChild(badge);
                tr.appendChild(num);

                cell(tr, 'item-title', item.title);
                cell(tr, 'item-username', item.username);
                cell(tr, 'item-category', item.category_name || '—');

                const actionTd = document.createElement('td');
                const link = document.createElement('a');
                link.className = 'action-link';
                link.href = '/item/' + item.id;
                link.textContent = 'Открыть →';
                actionTd.appendChild(link);
                tr.appendChild(actionTd);

                body.appendChild(tr);
            });

            countEl.textContent = data.total === 0 ? '' : 'Показано ' + data.items.length + ' из ' + data.total;

            const remaining = data.total - data.items.length;
            moreBtn.hidden = remaining <= 0;
            moreBtn.textContent = 'Загрузить ещё' + (remaining > 0 ? ' (' + Math.min(STEP, remaining) + ')' : '');
            // «Свернуть» появляется сразу после первого «Загрузить ещё»
            collapseBtn.hidden = !(state.limit > INITIAL && data.total > INITIAL);
        }

        async function load() {
            const my = ++requestId;
            const params = new URLSearchParams({
                limit: String(state.limit), sort: state.sort, category: state.category, q: state.q
            });
            try {
                const res = await fetch('/web/items?' + params.toString());
                if (res.status === 401) { location.href = '/login'; return; }
                if (!res.ok) throw new Error('HTTP ' + res.status);
                const data = await res.json();
                if (my !== requestId) return;   // пришёл устаревший ответ
                render(data);
            } catch (err) {
                body.textContent = '';
                const tr = document.createElement('tr');
                const td = document.createElement('td');
                td.colSpan = 5; td.className = 'empty-row';
                td.textContent = 'Не удалось загрузить список. Обновите страницу.';
                tr.appendChild(td); body.appendChild(tr);
            }
        }

        function resetAndLoad() {
            state.limit = INITIAL;
            load();
        }

        let timer = null;
        searchEl.addEventListener('input', function () {
            clearTimeout(timer);
            timer = setTimeout(function () {
                state.q = searchEl.value.trim();
                resetAndLoad();
            }, 250);
        });
        categoryEl.addEventListener('change', function () { state.category = categoryEl.value; resetAndLoad(); });
        sortEl.addEventListener('change', function () { state.sort = sortEl.value; resetAndLoad(); });

        moreBtn.addEventListener('click', function () { state.limit += STEP; load(); });
        collapseBtn.addEventListener('click', function () {
            state.limit = INITIAL;
            load();
            window.scrollTo({ top: 0, behavior: 'smooth' });
        });

        // изменения из другой вкладки: обновляем список и фильтр категорий
        document.addEventListener('data-changed', function (e) {
            load();
            if (e.detail && e.detail.type === 'category') refreshCategoryFilter();
        });

        async function refreshCategoryFilter() {
            try {
                const res = await fetch('/web/categories');
                if (!res.ok) return;
                const data = await res.json();
                const current = categoryEl.value;
                categoryEl.textContent = '';
                categoryEl.appendChild(new Option('Все категории', ''));
                categoryEl.appendChild(new Option('Без категории', 'none'));
                data.categories.forEach(function (c) { categoryEl.appendChild(new Option(c.name, String(c.id))); });
                const exists = Array.from(categoryEl.options).some(function (o) { return o.value === current; });
                categoryEl.value = exists ? current : '';
                if (!exists && state.category !== '') { state.category = ''; resetAndLoad(); }
            } catch (err) { /* не критично */ }
        }

        load();
    }

    // ------------------------------------------------------------------
    // 5. Страница записи: обновляется, если запись изменили/удалили в другой вкладке
    // ------------------------------------------------------------------
    function initItemPage() {
        const root = $('[data-item-id]');
        if (!root) return;
        const id = root.dataset.itemId;

        function setText(sel, value) {
            const el = $(sel);
            if (el && el.textContent !== value) el.textContent = value;
        }

        document.addEventListener('data-changed', async function () {
            try {
                const res = await fetch('/web/items/' + id);
                if (res.status === 401) { location.href = '/login'; return; }
                if (res.status === 404) {
                    showBanner('Эта запись была удалена в другой вкладке. Возвращаем к списку…', 'danger');
                    setTimeout(function () { location.href = '/'; }, 2000);
                    return;
                }
                const item = (await res.json()).item;
                setText('#f-title', item.title);
                setText('#f-username', item.username);
                setText('#f-category', item.category_name || 'Без категории');
                setText('#f-password', item.password);
                setText('#f-notes', item.notes || '');
                const rowNotes = $('#row-notes');
                if (rowNotes) rowNotes.hidden = !item.notes;
                const link = $('#f-url');
                const rowUrl = $('#row-url');
                if (link && rowUrl) {
                    const safe = item.url && /^https?:\/\//i.test(item.url);
                    if (safe) link.href = item.url;
                    setText('#f-url', safe ? item.url : '');
                    rowUrl.hidden = !safe;
                }
            } catch (err) { /* не критично */ }
        });
    }

    // ------------------------------------------------------------------
    // 6. Форма редактирования: предупреждаем, если запись изменили в другой вкладке
    // ------------------------------------------------------------------
    function initEditPage() {
        const root = $('[data-edit-id]');
        if (!root) return;
        const id = root.dataset.editId;
        let warned = false;

        document.addEventListener('data-changed', async function (e) {
            if (e.detail && e.detail.type === 'category') { refreshCategorySelect(); return; }
            try {
                const res = await fetch('/web/items/' + id);
                if (res.status === 401) { location.href = '/login'; return; }
                if (res.status === 404) {
                    showBanner('Эта запись была удалена в другой вкладке. Возвращаем к списку…', 'danger');
                    setTimeout(function () { location.href = '/'; }, 2000);
                    return;
                }
                const item = (await res.json()).item;
                const updated = new Date(item.updated_at).toISOString();
                if (!warned && updated !== root.dataset.updated) {
                    warned = true;
                    showBanner('Эту запись изменили в другой вкладке. Чтобы увидеть новые данные, обновите форму.', 'warning', {
                        label: 'Обновить форму', onClick: function () { location.reload(); }
                    });
                }
            } catch (err) { /* не критично */ }
        });
    }

    // ------------------------------------------------------------------
    // 7. Список категорий в формах добавления/редактирования записи подтягивается сам
    // ------------------------------------------------------------------
    async function refreshCategorySelect() {
        const select = $('#category_id');
        if (!select) return;
        try {
            const res = await fetch('/web/categories');
            if (!res.ok) return;
            const data = await res.json();
            const current = select.value;
            select.textContent = '';
            select.appendChild(new Option('Без категории', ''));
            data.categories.forEach(function (c) { select.appendChild(new Option(c.name, String(c.id))); });
            const exists = Array.from(select.options).some(function (o) { return o.value === current; });
            select.value = exists ? current : '';
        } catch (err) { /* не критично */ }
    }

    function initCategorySelectLive() {
        if (!$('#category_id') || $('[data-edit-id]')) return;   // для edit обработка выше
        document.addEventListener('data-changed', function (e) {
            if (!e.detail || e.detail.type === 'category') refreshCategorySelect();
        });
    }

    // ------------------------------------------------------------------
    // 8. Страница категорий: мгновенная проверка дубля + автообновление списка
    // ------------------------------------------------------------------
    function initCategoriesPage() {
        const input = $('#name');
        const list = $('.cat-list');
        const msg = $('#name-duplicate');
        const submit = $('#category-submit');
        if (!input || !list || !msg || !submit) return;

        function names() {
            try {
                return JSON.parse($('#category-names').textContent)
                    .map(function (n) { return n.replace(/\s+/g, ' ').trim().toLowerCase(); });
            } catch (e) { return []; }
        }

        function check() {
            const v = input.value.replace(/\s+/g, ' ').trim().toLowerCase();
            const dup = v !== '' && names().indexOf(v) !== -1;
            msg.hidden = !dup;
            submit.disabled = dup;
        }
        input.addEventListener('input', check);
        check();

        // другая вкладка добавила/удалила категорию или запись → перерисовываем список
        document.addEventListener('data-changed', async function () {
            try {
                const res = await fetch('/categories/add');
                if (!res.ok) return;
                const doc = new DOMParser().parseFromString(await res.text(), 'text/html');
                const newList = $('.cat-list', doc);
                const newNames = $('#category-names', doc);
                if (newList) list.innerHTML = newList.innerHTML;
                if (newNames) $('#category-names').textContent = newNames.textContent;
                check();
            } catch (err) { /* не критично */ }
        });
    }

    // ------------------------------------------------------------------
    // Плашка-уведомление сверху страницы
    // ------------------------------------------------------------------
    function showBanner(text, type, action) {
        let banner = $('#live-banner');
        if (!banner) {
            banner = document.createElement('div');
            banner.id = 'live-banner';
            document.body.appendChild(banner);
        }
        banner.className = 'live-banner live-' + (type || 'info');
        banner.textContent = text;
        if (action) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.textContent = action.label;
            btn.addEventListener('click', action.onClick);
            banner.appendChild(btn);
        }
    }

    function hideBanner() {
        const banner = $('#live-banner');
        if (banner) banner.remove();
    }

    // ------------------------------------------------------------------
    // 9. Автообновление вкладок (Server-Sent Events)
    //    Сервер присылает событие при любом изменении данных этого пользователя.
    // ------------------------------------------------------------------
    function initLive() {
        if (!window.EventSource || !document.body.dataset.auth) return;

        const es = new EventSource('/events');
        let wasDisconnected = false;

        // при уходе со страницы (в том числе после отправки формы) закрываем соединение сразу:
        // оно не должно занимать одно из немногих соединений браузера с сервером
        window.addEventListener('pagehide', function () { es.close(); });
        // страница вернулась из кэша браузера по кнопке «Назад»: перезагружаем, чтобы данные и соединение были свежими
        window.addEventListener('pageshow', function (e) { if (e.persisted) location.reload(); });

        es.addEventListener('change', function (e) {
            let detail = {};
            try { detail = JSON.parse(e.data); } catch (err) { /* пусто */ }
            document.dispatchEvent(new CustomEvent('data-changed', { detail: detail }));
        });

        es.onopen = function () {
            if (wasDisconnected) {           // связь пропадала (например, перезапуск сервера) → пересинхронизация
                wasDisconnected = false;
                document.dispatchEvent(new CustomEvent('data-changed', { detail: {} }));
            }
        };
        es.onerror = function () {
            wasDisconnected = true;
            if (es.readyState === EventSource.CLOSED) location.href = '/login';   // сессия закончилась
        };
    }

    // ------------------------------------------------------------------
    document.addEventListener('DOMContentLoaded', function () {
        initPasswordToggles();
        initFreshForms();
        initCodeInput();
        initBusyButtons();
        initDraftButtons();
        initCounters();
        initStrength();
        initGenerator();
        initList();
        initItemPage();
        initEditPage();
        initCategorySelectLive();
        initCategoriesPage();
        initLive();
    });
})();
