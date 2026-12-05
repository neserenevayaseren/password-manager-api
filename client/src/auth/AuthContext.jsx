import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, ApiError } from '../api.js';

const AuthContext = createContext(null);

// Состояние входа хранится на сервере (сессия в cookie, пользователи – в PostgreSQL).
// В React лежит только копия: user (или null) и признак loading, пока идёт проверка сессии.
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  // при запуске приложения спрашиваем сервер, есть ли активная сессия
  useEffect(() => {
    let cancelled = false;
    api('/web/auth/me')
      .then(data => !cancelled && setUser(data.user))
      .catch(err => {
        if (!(err instanceof ApiError && err.status === 401)) console.error(err);
        if (!cancelled) setUser(null);
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  const login = useCallback(async (username, password) => {
    const data = await api('/web/auth/login', { method: 'POST', body: { username, password } });
    setUser(data.user);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api('/web/auth/logout', { method: 'POST', body: {} });
    } finally {
      setUser(null);
    }
  }, []);

  const value = useMemo(
    () => ({ user, isAuth: Boolean(user), loading, login, logout }),
    [user, loading, login, logout]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// Пользовательский хук: компоненты получают состояние входа одной строкой
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth нужно вызывать внутри <AuthProvider>');
  return ctx;
}
