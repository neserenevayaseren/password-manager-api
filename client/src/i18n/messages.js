// Словарь интерфейса: ключ → текст на каждом языке. Нехватка перевода не ломает страницу:
// t() берёт русский текст, а если нет и его – сам ключ.
export const messages = {
  ru: {
    'nav.home': 'Главная', 'nav.catalog': 'Каталог', 'nav.favorites': 'Избранное', 'nav.dashboard': 'Кабинет',
    'nav.about': 'О проекте', 'nav.login': 'Войти', 'nav.logout': 'Выйти',
    'nav.themeToLight': 'Включить светлую тему', 'nav.themeToDark': 'Включить тёмную тему',
    'common.loading': 'Загрузка…', 'common.checkingSession': 'Проверка сессии…', 'common.back': 'Назад',
    'common.add': '+ Добавить запись', 'common.edit': 'Редактировать',

    'home.title': 'Менеджер паролей',
    'home.lead': 'Хранилище учётных записей с генератором паролей. Данные лежат в PostgreSQL в зашифрованном виде, а этот интерфейс — одностраничное приложение на React: маршрутизация на React Router, глобальное состояние на Context API и useReducer.',
    'home.signedAs': 'Вы вошли как {name}.', 'home.openCatalog': 'Открыть каталог', 'home.openFavorites': 'Избранное',
    'home.needLogin': 'Каталог, избранное и личный кабинет доступны после входа.', 'home.login': 'Войти', 'home.about': 'О проекте',

    'about.title': 'О проекте',
    'about.text': 'Практические занятия №3 и №4: маршрутизация (React Router v6) и управление состоянием (Context API + useReducer). Клиент работает с тем же сервером Express и той же базой PostgreSQL, что и веб-интерфейс на EJS: вход по логину и паролю из таблицы users, каталог — записи password_items, избранное и настройки интерфейса — таблицы favorites и user_settings.',
    'about.routes': 'Маршруты приложения', 'about.colPath': 'Адрес', 'about.colPage': 'Страница', 'about.colAccess': 'Доступ',
    'about.public': 'открытая', 'about.private': 'только после входа',
    'about.r.home': 'Главная', 'about.r.catalog': 'Каталог: список записей пользователя', 'about.r.detail': 'Детальная страница записи (useParams)',
    'about.r.favorites': 'Избранное: useReducer + Context', 'about.r.dashboard': 'Личный кабинет со сводкой', 'about.r.about': 'О проекте',
    'about.r.demo': 'Prop drilling и его решение через Context', 'about.r.login': 'Вход', 'about.r.nf': 'Страница 404',
    'about.demoLink': 'Открыть демонстрацию prop drilling',

    'login.title': 'Вход', 'login.notice': 'Эта страница доступна только после входа.', 'login.username': 'Логин', 'login.password': 'Пароль',
    'login.submit': 'Войти', 'login.submitting': 'Вход…', 'login.noAccount': 'Нет аккаунта?', 'login.register': 'Зарегистрироваться',

    'nf.text': 'Страница {path} не найдена.', 'nf.home': 'На главную',

    'catalog.title': 'Каталог записей', 'catalog.search': 'Поиск по началу названия', 'catalog.allCategories': 'Все категории',
    'catalog.noCategory': 'Без категории', 'catalog.sortNew': 'Сначала новые', 'catalog.sortAsc': 'Название А–Я', 'catalog.sortDesc': 'Название Я–А',
    'catalog.found': 'Найдено записей: {n}', 'catalog.empty': 'Записей нет. Добавить запись можно в профиле.',

    'item.backToCatalog': '← К каталогу', 'item.username': 'Логин', 'item.password': 'Пароль', 'item.show': 'Показать', 'item.hide': 'Скрыть',
    'item.copy': 'Копировать', 'item.copied': 'Скопировано', 'item.copyFailed': 'Не удалось скопировать пароль', 'item.category': 'Категория',
    'item.noCategory': 'без категории', 'item.url': 'Ссылка', 'item.notes': 'Заметки', 'item.created': 'Создана', 'item.changed': 'Изменена',

    'fav.add': 'В избранное', 'fav.remove': 'Убрать из избранного', 'fav.inFav': 'В избранном',
    'favorites.title': 'Избранное', 'favorites.hint': 'Порядок задаётся стрелками и сохраняется в базе данных.',
    'favorites.empty': 'В избранном пока ничего нет. Нажмите ☆ у записи в каталоге.', 'favorites.up': 'Выше', 'favorites.down': 'Ниже',
    'favorites.remove': 'Убрать', 'favorites.clear': 'Очистить всё', 'favorites.confirmClear': 'Убрать все записи из избранного?',
    'favorites.count': 'Записей в избранном: {n}', 'favorites.syncError': 'Изменение не сохранилось на сервере: {error}. Список обновлён.',

    'dash.title': 'Личный кабинет', 'dash.hello': 'Здравствуйте, {name}!', 'dash.profile': 'Профиль и пароль', 'dash.records': 'записей',
    'dash.categories': 'категорий', 'dash.empty': 'пустых категорий', 'dash.favorites': 'в избранном', 'dash.categoriesTitle': 'Категории',
    'dash.recent': 'Последние записи', 'dash.noCategories': 'Категорий пока нет.', 'dash.noRecords': 'Записей пока нет.',
    'dash.favTitle': 'Избранное', 'dash.noFav': 'Избранное пусто.',

    'demo.title': 'Prop drilling и его решение',
    'demo.intro': 'Компонент UserAvatar в самом низу дерева показывает имя пользователя. Слева имя передаётся через props, и каждый промежуточный компонент вынужден принимать и пересылать его, хотя сам не использует. Справа то же самое через Context: промежуточные компоненты ничего не знают об имени.',
    'demo.nameLabel': 'Имя пользователя (userName)', 'demo.withProps': 'Через props (prop drilling)', 'demo.withContext': 'Через Context API',
    'demo.passes': 'не использует userName, только передаёт дальше', 'demo.uses': 'использует userName', 'demo.noProps': 'props не принимает',
    'demo.reads': 'читает имя из контекста через useContext', 'demo.propsCount': 'Компонентов, через которые прошёл userName: {n}, из них не использующих его: {m}.',
    'demo.ctxCount': 'Компонентов с пропом userName: 0. Имя читает только тот, кому оно нужно.', 'demo.problems': 'Проблемы prop drilling: лишний код в каждом компоненте цепочки, сложный рефакторинг (переименование пропа, добавление нового значения), промежуточные компоненты зависят от данных, которые им не нужны.',
  },
  en: {
    'nav.home': 'Home', 'nav.catalog': 'Catalog', 'nav.favorites': 'Favorites', 'nav.dashboard': 'Dashboard',
    'nav.about': 'About', 'nav.login': 'Log in', 'nav.logout': 'Log out',
    'nav.themeToLight': 'Switch to light theme', 'nav.themeToDark': 'Switch to dark theme',
    'common.loading': 'Loading…', 'common.checkingSession': 'Checking session…', 'common.back': 'Back',
    'common.add': '+ Add record', 'common.edit': 'Edit',

    'home.title': 'Password Manager',
    'home.lead': 'A credentials vault with a password generator. Data is stored encrypted in PostgreSQL, and this interface is a single-page React app: React Router for routing, Context API and useReducer for global state.',
    'home.signedAs': 'Signed in as {name}.', 'home.openCatalog': 'Open catalog', 'home.openFavorites': 'Favorites',
    'home.needLogin': 'The catalog, favorites and dashboard are available after logging in.', 'home.login': 'Log in', 'home.about': 'About',

    'about.title': 'About the project',
    'about.text': 'Practical assignments 3 and 4: routing (React Router v6) and state management (Context API + useReducer). The client uses the same Express server and PostgreSQL database as the EJS interface: login with the username and password from the users table, the catalog shows password_items records, favorites and interface settings live in the favorites and user_settings tables.',
    'about.routes': 'Application routes', 'about.colPath': 'Path', 'about.colPage': 'Page', 'about.colAccess': 'Access',
    'about.public': 'public', 'about.private': 'after login only',
    'about.r.home': 'Home', 'about.r.catalog': 'Catalog: the user’s records', 'about.r.detail': 'Record details page (useParams)',
    'about.r.favorites': 'Favorites: useReducer + Context', 'about.r.dashboard': 'Dashboard with a summary', 'about.r.about': 'About',
    'about.r.demo': 'Prop drilling and its Context solution', 'about.r.login': 'Login', 'about.r.nf': '404 page',
    'about.demoLink': 'Open the prop drilling demo',

    'login.title': 'Log in', 'login.notice': 'This page is available after logging in.', 'login.username': 'Username', 'login.password': 'Password',
    'login.submit': 'Log in', 'login.submitting': 'Signing in…', 'login.noAccount': 'No account?', 'login.register': 'Register',

    'nf.text': 'Page {path} was not found.', 'nf.home': 'Go home',

    'catalog.title': 'Records catalog', 'catalog.search': 'Search by title prefix', 'catalog.allCategories': 'All categories',
    'catalog.noCategory': 'No category', 'catalog.sortNew': 'Newest first', 'catalog.sortAsc': 'Title A–Z', 'catalog.sortDesc': 'Title Z–A',
    'catalog.found': 'Records found: {n}', 'catalog.empty': 'No records. You can add one in your profile.',

    'item.backToCatalog': '← Back to catalog', 'item.username': 'Username', 'item.password': 'Password', 'item.show': 'Show', 'item.hide': 'Hide',
    'item.copy': 'Copy', 'item.copied': 'Copied', 'item.copyFailed': 'Could not copy the password', 'item.category': 'Category',
    'item.noCategory': 'no category', 'item.url': 'Link', 'item.notes': 'Notes', 'item.created': 'Created', 'item.changed': 'Changed',

    'fav.add': 'Add to favorites', 'fav.remove': 'Remove from favorites', 'fav.inFav': 'In favorites',
    'favorites.title': 'Favorites', 'favorites.hint': 'Use the arrows to reorder; the order is saved in the database.',
    'favorites.empty': 'Nothing in favorites yet. Click ☆ on a record in the catalog.', 'favorites.up': 'Up', 'favorites.down': 'Down',
    'favorites.remove': 'Remove', 'favorites.clear': 'Clear all', 'favorites.confirmClear': 'Remove all records from favorites?',
    'favorites.count': 'Records in favorites: {n}', 'favorites.syncError': 'The change was not saved on the server: {error}. The list was refreshed.',

    'dash.title': 'Dashboard', 'dash.hello': 'Hello, {name}!', 'dash.profile': 'Profile and password', 'dash.records': 'records',
    'dash.categories': 'categories', 'dash.empty': 'empty categories', 'dash.favorites': 'in favorites', 'dash.categoriesTitle': 'Categories',
    'dash.recent': 'Recent records', 'dash.noCategories': 'No categories yet.', 'dash.noRecords': 'No records yet.',
    'dash.favTitle': 'Favorites', 'dash.noFav': 'Favorites are empty.',

    'demo.title': 'Prop drilling and its solution',
    'demo.intro': 'The UserAvatar component at the bottom of the tree shows the user name. On the left the name is passed via props, so every intermediate component has to accept and forward it without using it. On the right the same thing is done with Context: intermediate components know nothing about the name.',
    'demo.nameLabel': 'User name (userName)', 'demo.withProps': 'Via props (prop drilling)', 'demo.withContext': 'Via Context API',
    'demo.passes': 'does not use userName, only passes it down', 'demo.uses': 'uses userName', 'demo.noProps': 'accepts no props',
    'demo.reads': 'reads the name from context with useContext', 'demo.propsCount': 'Components userName passed through: {n}, of which do not use it: {m}.',
    'demo.ctxCount': 'Components with a userName prop: 0. Only the component that needs the name reads it.', 'demo.problems': 'Problems of prop drilling: extra code in every component of the chain, hard refactoring (renaming a prop, adding a new value), intermediate components depend on data they do not need.',
  },
};
