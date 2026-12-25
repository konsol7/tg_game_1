/**
 * HTTP API (Express).
 *
 * Маршруты:
 *   GET  /api/health         — проверка работоспособности сервера
 *   POST /api/rooms          — создать комнату (требует валидный initData от Telegram)
 *   GET  /api/rooms/:roomId  — информация о комнате (требует валидный initData)
 *   POST /api/bot/webhook    — вебхук Telegram-бота (опционально, вместо polling)
 *
 * Все защищённые маршруты требуют заголовка X-Telegram-Init-Data с подписанными
 данными Telegram Web App. Подпись проверяется через HMAC-SHA256 (см. src/auth.ts).
 */

import express, { type Application } from 'express';
import prisma from './db';
import { verifyInitData } from './auth';
import { CreateRoomSchema } from '@tg_game/shared';

/**
 * Настраивает HTTP-маршруты на переданном Express-приложении.
 *
 * @param app - Экземпляр Express-приложения
 */
export function setupHttp(app: Application) {
  // Парсинг JSON-тела запросов
  app.use(express.json());

  /**
   * Middleware проверки подлинности Telegram Web App initData.
   * Проверяет HMAC-подпись и свежесть данных (не старше 24 часов).
   */
  function requireInitData(
    req: any,
    res: any,
    next: any,
  ) {
    const initData = req.headers['x-telegram-init-data'] as string | undefined;
    const botToken = process.env['BOT_TOKEN'];

    if (!initData || !botToken) {
      return res.status(401).json({ error: 'missing init data' });
    }

    const result = verifyInitData(initData, botToken);
    if (!result.valid || !result.user) {
      return res.status(401).json({ error: 'invalid init data' });
    }

    // Сохраняем данные пользователя Telegram в объекте запроса для downstream-обработчиков
    (req as any).telegramUser = result.user;
    next();
  }

  // Проверка работоспособности сервера
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', time: Date.now() });
  });

  // Создание новой игровой комнаты
  app.post('/api/rooms', requireInitData, async (req: any, res: any) => {
    const parse = CreateRoomSchema.safeParse(req.body);
    if (!parse.success) {
      return res.status(400).json({ error: 'invalid body', issues: parse.error.flatten() });
    }

    const user = req.telegramUser;

    // Ищем или создаём пользователя в базе данных
    let dbUser = await prisma.user.findUnique({
      where: { telegramId: String(user.id) },
    });
    if (!dbUser) {
      dbUser = await prisma.user.create({
        data: {
          telegramId: String(user.id),
          username: user.username ?? null,
          firstName: user.first_name,
          lastName: user.lastName ?? null,
          photoUrl: user.photo_url ?? null,
        },
      });
    }

    // Создаём комнату с владельцем = текущим пользователем
    const room = await prisma.room.create({
      data: {
        name: parse.data.name,
        ownerId: dbUser.id,
        maxPlayers: 4,
        status: 'waiting',
      },
      include: { players: true },
    });

    return res.json({ roomId: room.id, name: room.name });
  });

  // Получение информации о комнате по ID
  app.get('/api/rooms/:roomId', requireInitData, async (req: any, res: any) => {
    const { roomId } = req.params;
    const room = await prisma.room.findUnique({
      where: { id: roomId },
      include: { players: { include: { user: true } }, owner: true },
    });
    if (!room) {
      return res.status(404).json({ error: 'room not found' });
    }
    return res.json({ room });
  });
}
