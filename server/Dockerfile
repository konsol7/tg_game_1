FROM node:20-alpine

WORKDIR /app

# Устанавливаем зависимости сервера (включая tsx и prisma CLI)
COPY server/package.json ./server/package.json
RUN cd server && npm install

# Генерируем Prisma Client внутри Docker
COPY server/prisma ./server/prisma
RUN cd server && npx prisma generate

# Копируем исходный код сервера и общий пакет shared
COPY server/src ./server/src
COPY shared ./shared

# Создаём симлинк для workspace-пакета @tg_game/shared (нужен для tsx в рантайме)
RUN ln -s /app/shared /app/server/node_modules/@tg_game/shared

ENV NODE_ENV=production

# Применяем схему БД (db push, так как миграций нет) и запускаем сервер через tsx
CMD ["sh", "-c", "cd server && npx prisma db push && npx tsx src/index.ts"]
