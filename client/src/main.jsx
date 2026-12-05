import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { AuthProvider } from './auth/AuthContext.jsx';
import './styles.css';

// Приложение размещено не в корне сервера, а по адресу /app, поэтому BrowserRouter получает basename.
// BASE_URL берётся из vite.config.js (base: '/app/'), завершающий слеш убираем.
const basename = import.meta.env.BASE_URL.replace(/\/$/, '');

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter basename={basename}>
      {/* AuthProvider внутри BrowserRouter: он хранит, вошёл ли пользователь */}
      <AuthProvider>
        <App />
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);
