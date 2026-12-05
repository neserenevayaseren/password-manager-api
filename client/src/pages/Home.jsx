import { Link } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';

export default function Home() {
  const { isAuth, user } = useAuth();

  return (
    <section className="card hero">
      <h1>Менеджер паролей</h1>
      <p className="lead">
        Хранилище учётных записей с генератором паролей. Данные лежат в PostgreSQL в зашифрованном виде,
        а этот интерфейс — одностраничное приложение на React Router v6.
      </p>

      {isAuth ? (
        <>
          <p>Вы вошли как <b>{user.username}</b>.</p>
          <div className="actions">
            <Link to="/catalog" className="btn">Открыть каталог</Link>
            <Link to="/dashboard" className="btn btn-ghost">Личный кабинет</Link>
          </div>
        </>
      ) : (
        <>
          <p>Каталог и личный кабинет доступны после входа.</p>
          <div className="actions">
            <Link to="/login" className="btn">Войти</Link>
            <Link to="/about" className="btn btn-ghost">О проекте</Link>
          </div>
        </>
      )}
    </section>
  );
}
