/**
 * Точка входа сервера tg_game.
 * Объединяет Express (HTTP API + вебхук бота) и Socket.io (WebSocket-комнаты).
 */

import { createServer } from 'http';
import { Server as IOServer } from 'socket.io';
import express, { Application } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { createBot } from './bot';
import { setupHttp } from './http';
import { setupWs } from './ws';

dotenv.config({ path: require('path').resolve(__dirname, '../../.env') });

const PORT = Number(process.env['PORT']) || 3001;
const HOST = process.env['HOST'] || '0.0.0.0';
const BOT_TOKEN = process.env['BOT_TOKEN'];
const BOT_USERNAME = process.env['BOT_USERNAME'];
const BASE_URL = process.env['BASE_URL'] || `http://localhost:${PORT}`;

const app: Application = express();
const httpServer = createServer(app);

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

app.use(cors());
app.use(express.json());

// HTTP API
setupHttp(app);

// WebSocket (комнаты, синхронизация, игровой цикл)
setupWs(io);

httpServer.listen(PORT, HOST, () => {
  console.log(`[server] listening on http://${HOST}:${PORT}`);
});

// Telegram-бот (polling)
if (BOT_TOKEN && BOT_USERNAME) {
  const bot = createBot(BOT_TOKEN, BOT_USERNAME, BASE_URL);
  bot
    .launch()
    .then(() => console.log(`[bot] launched as @${BOT_USERNAME}`))
    .catch((err) => console.error('[bot] launch error:', err));
} else {
  console.warn('[bot] BOT_TOKEN not set — bot disabled');
}

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('[server] SIGTERM received, shutting down');
  httpServer.close(() => process.exit(0));
});

process.on('uncaughtException', (err: Error) => {
  console.error('[server] uncaughtException:', err);
  process.exit(1);
});

process.on('unhandledRejection', (err: Error) => {
  console.error('[server] unhandledRejection:', err);
});
