# tg_game

Многопользовательская игровая платформа в Telegram (Mini App).

Коллекция 소ревновательных мини-игр для компании друзей (2–4 игрока в комнате).

## Технологический стек

- **Бэкенд:** Node.js, TypeScript, Express, Socket.io, Telegraf, Prisma, PostgreSQL
- **Фронтенд:** React 18, Vite, Tailwind CSS, Framer Motion, Telegram Web App SDK
- **Бот:** Telegram Bot API (Telegraf)
- **DevOps:** Docker, Docker Compose

## Структура

```
tg_game/
├── shared/          # Общие типы, валидация, контракт игровых модулей
├── server/          # Бэкенд: HTTP API, бот, WebSocket-комнаты, игровая логика
├── client/          # Telegram Mini App (React + Vite)
├── docs/            # Документация (ARCHITECTURE.md)
├── docker-compose.yml
└── README.md
```

## Быстрый старт

### 1. Клонирование и переменные окружения

```bash
cp .env.example .env
# Отредактируйте .env: укажите BOT_TOKEN, BOT_USERNAME, BASE_URL
```

### 2. Запуск через Docker Compose (рекомендуется)

```bash
docker compose up --build
```

- Сервер: `http://localhost:3001`
- Mini App: `http://localhost:80`
- База данных: `localhost:5432`

### 3. Локальная разработка (без Docker)

```bash
# Установить зависимости
npm install

# База данных
cd server
npx prisma generate
npx prisma db push
cd ..

# Запуск сервера
npm run dev:server

# Запуск клиента (в другом терминале)
npm run dev:client
```

### 4. Настройка Telegram-бота

1. Создайте бота через [@BotFather](https://t.me/BotFather).
2. Получите `BOT_TOKEN`.
3. В настройках бота укажите Web App URL, ведущий на ваш Mini App.
4. Укажите `BOT_USERNAME` в `.env`.

## Этапы разработки

См. `docs/ARCHITECTURE.md` и раздел «План реализации» в этом файле.

## Лицензия

MIT