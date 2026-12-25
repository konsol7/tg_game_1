/**
 * Точка входа сервера tg_game.
 * Объединяет Express (HTTP API), Socket.io (WebSocket-комнаты) и Telegram-бота (polling).
 *
 * При запуске:
 * 1. Загружаются переменные окружения из .env (с приоритетом override: true).
 * 2. Создаётся Express-приложение и HTTP-сервер.
 * 3. Настраивается Socket.io для межкомнатного взаимодействия в реальном времени.
 * 4. Подключаются маршруты HTTP API и обработчики WebSocket.
 * 5. Запускается Telegram-бот (если задан BOT_TOKEN).
 * 6. Регистрируются обработчики graceful shutdown (SIGTERM, uncaughtException, unhandledRejection).
 */

import { createServer } from 'http';
import { Server as IOServer } from 'socket.io';
import express, { Application } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { createBot } from './bot';
import { setupHttp } from './http';
import { setupWs } from './ws';

// Загружаем переменные окружения. override: true гарантирует, что значения из .env
// перекрывают системные переменные (важно при работе с ngrok и локальной разработкой).
dotenv.config({ path: path.resolve(__dirname, '../../.env'), override: true });

// Конфигурация сервера из переменных окружения
const PORT = Number(process.env['PORT']) || 3001;
const HOST = process.env['HOST'] || '0.0.0.0';
const BOT_TOKEN = process.env['BOT_TOKEN'];        // Токен Telegram-бота от @BotFather
const BOT_USERNAME = process.env['BOT_USERNAME'];  // Имя бота без @
const BASE_URL = process.env['BASE_URL'] || `http://localhost:${PORT}`;

// Создаём Express-приложение и HTTP-сервер поверх него
const app: Application = express();
const httpServer = createServer(app);

// Настраиваем Socket.io для WebSocket-комнат (межкомнатный синхронизирующий сервер)
// CORS настроен на все источники в режиме разработки; в продакшене ограничить через CORS_ORIGIN.
const io = new IOServer(httpServer, {
  cors: {
    origin: process.env['CORS_ORIGIN'] ?? '*',
    methods: ['GET', 'POST'],
    credentials: true,
  },
  transports: ['websocket', 'polling'],
  pingTimeout: 20000,
  pingInterval: 5000,
});

// Промежуточные обработчики Express
app.use(cors());
app.use(express.json());

// Подключаем HTTP API (создание комнат, информация о комнате, health check)
setupHttp(app);

// Подключаем WebSocket-обработчик (комнаты, синхронизация, игровой цикл)
setupWs(io);

// Запускаем HTTP-сервер на указанном порту и хосте
httpServer.listen(PORT, HOST, () => {
  console.log(`[server] listening on http://${HOST}:${PORT}`);
});

// Telegram-бот (polling режим). Запускается только если заданы BOT_TOKEN и BOT_USERNAME.
if (BOT_TOKEN && BOT_USERNAME) {
  const bot = createBot(BOT_TOKEN, BOT_USERNAME, BASE_URL);
  bot
    .launch()
    .then(() => console.log(`[bot] launched as @${BOT_USERNAME}`))
    .catch((err) => console.error('[bot] launch error:', err));
} else {
  console.warn('[bot] BOT_TOKEN not set — bot disabled');
}

// Graceful shutdown: корректно закрываем HTTP-сервер при получении SIGTERM
process.on('SIGTERM', () => {
  console.log('[server] SIGTERM received, shutting down');
  httpServer.close(() => process.exit(0));
});

// Обработка не перехваченных исключений
process.on('uncaughtException', (err: Error) => {
  console.error('[server] uncaughtException:', err);
  process.exit(1);
});

// Обработка не обработанных промисов (unhandled promise rejections)
process.on('unhandledRejection', (err: Error) => {
  console.error('[server] unhandledRejection:', err);
});
