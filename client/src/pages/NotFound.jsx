import { Link, useLocation, useNavigate } from 'react-router-dom';

// Страница 404: подходит любой адрес, не совпавший с остальными маршрутами (path="*")
export default function NotFound() {
  const { pathname } = useLocation();
  const navigate = useNavigate();

  return (
    <section className="card narrow center">
      <h1 className="big">404</h1>
      <p>Страница <code>{pathname}</code> не найдена.</p>
      <div className="actions">
        <Link to="/" className="btn">На главную</Link>
        <button type="button" className="btn btn-ghost" onClick={() => navigate(-1)}>Назад</button>
      </div>
    </section>
  );
}
