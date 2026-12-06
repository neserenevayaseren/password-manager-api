import { createContext, useContext, useState } from 'react';
import { useSettings } from '../settings/SettingsContext.jsx';

// Демонстрация prop drilling и его решения. Иерархия: App → Header → Navigation → UserMenu → UserAvatar.
// Имя нужно только UserAvatar, но в первом варианте его вынуждены пересылать все четыре уровня.

const LEVELS = ['App', 'Header', 'Navigation', 'UserMenu', 'UserAvatar'];

// Одинаковая «рамка» уровня, чтобы вложенность была видна на странице
function Box({ name, note, strong, children }) {
  return (
    <div className={strong ? 'level level-use' : 'level'}>
      <div className="level-name"><code>{name}</code> <span className="muted">— {note}</span></div>
      {children}
    </div>
  );
}

// ---------- Вариант 1: через props ----------
// Каждый компонент принимает userName и передаёт ниже, хотя использует его только UserAvatar.
function AvatarP({ userName }) {
  const { t } = useSettings();
  return (
    <Box name="UserAvatar" note={t('demo.uses')} strong>
      <span className="avatar">{userName.trim().charAt(0).toUpperCase() || '?'}</span> <b>{userName}</b>
    </Box>
  );
}
function UserMenuP({ userName }) {
  const { t } = useSettings();
  return <Box name="UserMenu" note={t('demo.passes')}><AvatarP userName={userName} /></Box>;
}
function NavigationP({ userName }) {
  const { t } = useSettings();
  return <Box name="Navigation" note={t('demo.passes')}><UserMenuP userName={userName} /></Box>;
}
function HeaderP({ userName }) {
  const { t } = useSettings();
  return <Box name="Header" note={t('demo.passes')}><NavigationP userName={userName} /></Box>;
}
function AppP({ userName }) {
  const { t } = useSettings();
  return <Box name="App" note={t('demo.passes')}><HeaderP userName={userName} /></Box>;
}

// ---------- Вариант 2: через Context ----------
// Промежуточные компоненты не принимают ничего. UserAvatar сам берёт имя из контекста.
const UserNameContext = createContext('');

function AvatarC() {
  const userName = useContext(UserNameContext);
  const { t } = useSettings();
  return (
    <Box name="UserAvatar" note={t('demo.reads')} strong>
      <span className="avatar">{userName.trim().charAt(0).toUpperCase() || '?'}</span> <b>{userName}</b>
    </Box>
  );
}
function UserMenuC() {
  const { t } = useSettings();
  return <Box name="UserMenu" note={t('demo.noProps')}><AvatarC /></Box>;
}
function NavigationC() {
  const { t } = useSettings();
  return <Box name="Navigation" note={t('demo.noProps')}><UserMenuC /></Box>;
}
function HeaderC() {
  const { t } = useSettings();
  return <Box name="Header" note={t('demo.noProps')}><NavigationC /></Box>;
}
function AppC() {
  const { t } = useSettings();
  return <Box name="App" note={t('demo.noProps')}><HeaderC /></Box>;
}

export default function PropDrilling() {
  const { t } = useSettings();
  const [userName, setUserName] = useState('Dasha');

  return (
    <section>
      <h1>{t('demo.title')}</h1>
      <p>{t('demo.intro')}</p>

      <label className="card demo-input">
        {t('demo.nameLabel')}
        <input value={userName} maxLength={30} onChange={e => setUserName(e.target.value)} />
      </label>

      <div className="two-col demo-cols">
        <div className="card">
          <h2>{t('demo.withProps')}</h2>
          <AppP userName={userName} />
          <p className="muted">{t('demo.propsCount', { n: LEVELS.length, m: LEVELS.length - 1 })}</p>
        </div>

        <div className="card">
          <h2>{t('demo.withContext')}</h2>
          <UserNameContext.Provider value={userName}>
            <AppC />
          </UserNameContext.Provider>
          <p className="muted">{t('demo.ctxCount')}</p>
        </div>
      </div>

      <p className="notice">{t('demo.problems')}</p>
    </section>
  );
}
