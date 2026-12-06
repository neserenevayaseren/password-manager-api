import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api.js';
import { useAuth } from '../auth/AuthContext.jsx';
import { messages } from '../i18n/messages.js';

// Контекст №1: тема (светлая/тёмная) и язык интерфейса.
// Хранение: localStorage (мгновенно, работает и до входа) + таблица user_settings в БД (для вошедшего:
// настройки переезжают вместе с аккаунтом на другое устройство).
const THEME_KEY = 'pm.theme';
const LANG_KEY = 'pm.lang';

function readStored(key, allowed) {
  try {
    const v = localStorage.getItem(key);
    return allowed.includes(v) ? v : null;
  } catch {
    return null;
  }
}
const initialTheme = () =>
  readStored(THEME_KEY, ['light', 'dark']) ||
  (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
const initialLanguage = () =>
  readStored(LANG_KEY, ['ru', 'en']) || ((navigator.language || '').toLowerCase().startsWith('en') ? 'en' : 'ru');

const SettingsContext = createContext(null);

export function SettingsProvider({ children }) {
  const { user } = useAuth();
  const userId = user ? user.id : null;

  const [theme, setTheme] = useState(initialTheme);
  const [language, setLanguage] = useState(initialLanguage);

  // актуальные значения для обработчиков, чтобы их функции не пересоздавались
  const themeRef = useRef(theme);
  const languageRef = useRef(language);
  const userIdRef = useRef(userId);
  themeRef.current = theme;
  languageRef.current = language;
  userIdRef.current = userId;

  // применяем тему к странице (CSS читает атрибут data-theme) и запоминаем выбор
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem(THEME_KEY, theme); } catch { /* хранилище недоступно */ }
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = language;
    try { localStorage.setItem(LANG_KEY, language); } catch { /* хранилище недоступно */ }
  }, [language]);

  const saveRemote = useCallback(patch => {
    if (!userIdRef.current) return;                       // гостю сохранять некуда
    api('/web/settings', { method: 'PUT', body: patch }).catch(() => { /* локальный выбор уже применён */ });
  }, []);

  // После входа берём настройки из БД; если там их ещё нет – отправляем туда текущий выбор
  useEffect(() => {
    if (!userId) return undefined;
    let cancelled = false;
    api('/web/settings')
      .then(d => {
        if (cancelled) return;
        if (d.settings) {
          setTheme(d.settings.theme);
          setLanguage(d.settings.language);
        } else {
          saveRemote({ theme: themeRef.current, language: languageRef.current });
        }
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [userId, saveRemote]);

  const toggleTheme = useCallback(() => {
    const next = themeRef.current === 'light' ? 'dark' : 'light';
    setTheme(next);
    saveRemote({ theme: next });
  }, [saveRemote]);

  const changeLanguage = useCallback(lang => {
    setLanguage(lang);
    saveRemote({ language: lang });
  }, [saveRemote]);

  // t('ключ', { имя: значение }) – перевод с подстановкой {имя}; пересоздаётся только при смене языка
  const t = useCallback((key, vars) => {
    let text = (messages[language] && messages[language][key]) ?? messages.ru[key] ?? key;
    if (vars) for (const [k, v] of Object.entries(vars)) text = text.replaceAll(`{${k}}`, String(v));
    return text;
  }, [language]);

  // useMemo: объект value создаётся заново только при смене темы или языка,
  // иначе все потребители контекста перерисовывались бы при каждой перерисовке провайдера
  const value = useMemo(
    () => ({ theme, language, toggleTheme, setLanguage: changeLanguage, t }),
    [theme, language, toggleTheme, changeLanguage, t]
  );

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings() {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings нужно вызывать внутри <SettingsProvider>');
  return ctx;
}
