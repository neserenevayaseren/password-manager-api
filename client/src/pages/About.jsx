import { Link } from 'react-router-dom';
import { useSettings } from '../settings/SettingsContext.jsx';

// [адрес, ключ перевода страницы, закрыта ли страница входом]
const ROUTES = [
  ['/', 'about.r.home', false],
  ['/catalog', 'about.r.catalog', true],
  ['/catalog/:id', 'about.r.detail', true],
  ['/favorites', 'about.r.favorites', true],
  ['/dashboard', 'about.r.dashboard', true],
  ['/about', 'about.r.about', false],
  ['/demo', 'about.r.demo', false],
  ['/login', 'about.r.login', false],
  ['*', 'about.r.nf', false],
];

export default function About() {
  const { t } = useSettings();

  return (
    <section className="card">
      <h1>{t('about.title')}</h1>
      <p>{t('about.text')}</p>
      <p><Link to="/demo">{t('about.demoLink')}</Link></p>

      <h2>{t('about.routes')}</h2>
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>{t('about.colPath')}</th><th>{t('about.colPage')}</th><th>{t('about.colAccess')}</th></tr>
          </thead>
          <tbody>
            {ROUTES.map(([path, titleKey, isPrivate]) => (
              <tr key={path}>
                <td><code>{path}</code></td>
                <td>{t(titleKey)}</td>
                <td>{isPrivate ? t('about.private') : t('about.public')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
