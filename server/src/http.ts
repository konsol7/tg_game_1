/**
 * HTTP API (Express).
 *
 * Маршруты:
 *   POST /api/rooms          — создать комнату (требует initData)
 *   GET  /api/rooms/:id      — информация о комнате (требует initData)
 *   GET  /api/health         — проверка работоспособности
 *   POST /api/bot/webhook    — вебхук Telegram-бота (опционально, вместо polling)
 */

import express, { type Application } from 'express';
import { z } from 'zod';
import prisma from './db';
import { verifyInitData } from './auth';
import { CreateRoomSchema } from '@tg_game/shared';

export function setupHttp(app: Application) {
  app.use(express.json());

  // Middleware проверки initData для защищённых маршрутов
  function requireInitData(
    req: any,
    res: any,
    next: any,
  ) {
    const initData = req.headers['x-telegram-init-data'] as string | undefined;
    const botToken = process.env.BOT_TOKEN;
    if (!initData || !botToken) {
      return res.status(401).json({ error: 'missing init data' });
    }
    const result = verifyInitData(initData, botToken);
    if (!result.valid || !result.user) {
      return res.status(401).json({ error: 'invalid init data' });
    }
    (req as any).telegramUser = result.user;
    next();
  }

  const express = require('express');
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', time: Date.now() });
  });

  app.post('/api/rooms', requireInitData, async (req: any, res: any) => {
    const parse = CreateRoomSchema.safeParse(req.body);
    if (!parse.success) {
      return res.status(400).json({ error: 'invalid body', issues: parse.error.flatten() });
    }

    const user = req.telegramUser;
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
