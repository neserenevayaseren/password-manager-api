# Образ веб-приложения «Менеджер паролей» (Node.js)
FROM node:20-bookworm-slim

ENV NODE_ENV=production
WORKDIR /app

# Сначала зависимости: слой кэшируется, пока не меняется package.json
COPY package*.json ./
RUN npm install --omit=dev --no-audit --no-fund

COPY . .

# Папка для мастер-ключа шифрования (в docker-compose она вынесена в отдельный том)
RUN mkdir -p /app/.keys && chown -R node:node /app
USER node

EXPOSE 3000
CMD ["node", "server.js"]
