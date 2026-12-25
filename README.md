# tg_game

Многопользовательская игровая платформа в Telegram (Mini App).

Коллекция соревновательных мини-игр для компании друзей (2–4 игрока в комнате).

## Технологический стек

- **Бэкенд:** Node.js, TypeScript, Express, Socket.io, Telegraf, Prisma, PostgreSQL
- **Фронтенд:** React 18, Vite, Tailwind CSS, Framer Motion, Telegram Web App SDK
- **Бот:** Telegram Bot API (Telegraf)
- **DevOps:** Docker, Docker Compose, Nginx, Certbot (Let's Encrypt)

## Структура

```
tg_game/
├── shared/          # Общие типы, валидация, контракт игровых модулей
├── server/          # Бэкенд: HTTP API, бот, WebSocket-комнаты, игровая логика
├── client/          # Telegram Mini App (React + Vite)
├── nginx/           # Nginx конфигурация (reverse proxy + SSL)
├── docs/            # Документация
├── docker-compose.yml           # Локальная разработка (postgres + server + client)
├── docker-compose.prod.yml      # Продакшен (VPS + HTTPS + Nginx)
├── deploy.sh                    # Скрипт развёртывания на VPS
├── .env.example                 # Шаблон переменных окружения
├── .gitignore
├── README.md
└── PROJECT_STATUS.md            # Статус разработки
```

## Быстрый старт

### 1. Клонирование и переменные окружения

```bash
cp .env.example .env
# Отредактируйте .env: укажите BOT_TOKEN, BOT_USERNAME, BASE_URL, DOMAIN
```

### 2. Запуск через Docker Compose (локальная разработка)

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

### 4. Развёртывание на VPS (продакшен, HTTPS)

Требуется: VPS с Ubuntu 24.04, домен с A-записью на IP сервера, Docker.

```bash
# Скопируйте проект на VPS, затем:
cp .env.example .env
nano .env          # укажите DOMAIN, BOT_TOKEN, BASE_URL и другие переменные

chmod +x deploy.sh
bash deploy.sh
```

Скрипт `deploy.sh`:
1. Получит SSL-сертификат Let's Encrypt (если ещё нет)
2. Последовательно запустит PostgreSQL, сервер, клиент, Nginx
3. Настроит автозапуск Docker после перезагрузки VPS

После развёртывания настройте **Web App URL** в [@BotFather](https://t.me/BotFather):
- `/mybots` → `@ваш_бот` → **Bot Settings** → **Web App URL**
- Укажите: `https://ваш-домен.ru`

### 5. Настройка Telegram-бота

1. Создайте бота через [@BotFather](https://t.me/BotFather).
2. Получите `BOT_TOKEN`.
3. В настройках бота укажите Web App URL (HTTPS), ведущий на ваш Mini App.
4. Укажите `BOT_USERNAME` в `.env`.

## Этапы разработки

- **Этап 1:** Анализ окружения, архитектура, общие типы — ✅ Завершён
- **Этап 2:** Базовая платформа (бот, Mini App, комнаты, WS-синхронизация) — ✅ Завершён
- **Этап 3:** Мини-игра №1 «Цветовая реакция» — ✅ Завершён (серверная логика проверена)
- **Этап 4:** Мини-игра №2 «Накорми монстра» — ⏳ Осталось
- **Этап 5:** Мини-игра №3 «Крокодил» — ⏳ Осталось
- **Этап 6:** Финальное тестирование и развёртывание — ⏳ Осталось

Подробности см. в `PROJECT_STATUS.md`.

## Безопасность

- Файл `.env` не попадает в репозиторий (добавлен в `.gitignore`)
- Все секреты (BOT_TOKEN, пароли БД) хранятся только в `.env`
- Проверка подлинности Telegram через HMAC-SHA256 (initData)
- Сервер является авторитетным источником игрового состояния

## Лицензия

MIT