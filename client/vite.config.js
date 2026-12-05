import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Приложение отдаётся сервером Express по адресу /app (см. server.js), поэтому base = '/app/'.
// В режиме разработки (npm run dev, порт 5173) запросы к данным проксируются на Express (порт 3000).
export default defineConfig({
  base: '/app/',
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/web': 'http://localhost:3000',
      '/api': 'http://localhost:3000',
    },
  },
  build: { outDir: 'dist' },
});
