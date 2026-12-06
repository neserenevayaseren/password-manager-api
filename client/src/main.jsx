import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { AuthProvider } from './auth/AuthContext.jsx';
import { SettingsProvider } from './settings/SettingsContext.jsx';
import { FavoritesProvider } from './favorites/FavoritesContext.jsx';
import './styles.css';

// Приложение размещено не в корне сервера, а по адресу /app, поэтому BrowserRouter получает basename.
// BASE_URL берётся из vite.config.js (base: '/app/'), завершающий слеш убираем.
const basename = import.meta.env.BASE_URL.replace(/\/$/, '');

// Три независимых контекста. Порядок важен: настройки и избранное зависят от того, кто вошёл (AuthProvider).
ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter basename={basename}>
      <AuthProvider>
        <SettingsProvider>
          <FavoritesProvider>
            <App />
          </FavoritesProvider>
        </SettingsProvider>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);
