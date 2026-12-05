// Таблица маршрутов показана прямо на странице, чтобы при защите было что открыть
const ROUTES = [
  ['/', 'Главная', 'открытая'],
  ['/catalog', 'Каталог: список записей пользователя', 'только после входа'],
  ['/catalog/:id', 'Детальная страница записи (useParams)', 'только после входа'],
  ['/dashboard', 'Личный кабинет со сводкой', 'только после входа'],
  ['/about', 'О проекте', 'открытая'],
  ['/login', 'Вход', 'открытая'],
  ['*', 'Страница 404', 'открытая'],
];

export default function About() {
  return (
    <section className="card">
      <h1>О проекте</h1>
      <p>
        Практическое занятие №3: маршрутизация в React на основе библиотеки React Router v6. Клиент работает
        с тем же сервером Express и той же базой PostgreSQL, что и прежний веб-интерфейс на EJS: вход
        выполняется по логину и паролю из таблицы <code>users</code>, а каталог показывает записи
        <code> password_items</code> вошедшего пользователя.
      </p>

      <h2>Маршруты приложения</h2>
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>Адрес</th><th>Страница</th><th>Доступ</th></tr>
          </thead>
          <tbody>
            {ROUTES.map(([path, title, access]) => (
              <tr key={path}>
                <td><code>{path}</code></td>
                <td>{title}</td>
                <td>{access}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
