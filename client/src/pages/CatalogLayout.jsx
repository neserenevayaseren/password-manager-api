import { Outlet } from 'react-router-dom';
import { useSettings } from '../settings/SettingsContext.jsx';

// Родительский маршрут /catalog: общий заголовок, а список или детали подставляются в <Outlet />
export default function CatalogLayout() {
  const { t } = useSettings();
  return (
    <section>
      <header className="page-head">
        <h1>{t('catalog.title')}</h1>
      </header>
      <Outlet />
    </section>
  );
}
