/**
 * Telegram-бот (Telegraf).
 *
 * Обрабатывает команду /start, регистрирует пользователя и отдаёт
 * deep-link на Mini App. При входе через пригласительную ссылку
 * параметр startpayload содержит ID комнаты, и пользователь попадает
 * напрямую в эту комнату.
 */

import { Telegraf, session, type Context } from 'telegraf';
import prisma from './db';

export function createBot(botToken: string, botUsername: string, baseUrl: string) {
  const bot = new Telegraf<Context>(botToken);

  bot.use(session());

  // Регистрация/обновление пользователя при любом сообщении
  bot.use(async (ctx: Context, next) => {
    const from = ctx.from;
    if (from) {
      await prisma.user.upsert({
        where: { telegramId: String(from.id) },
        update: {
          username: from.username ?? null,
          firstName: from.first_name,
          lastName: from.last_name ?? null,
          photoUrl: null,
        },
        create: {
          telegramId: String(from.id),
          username: from.username ?? null,
          firstName: from.first_name,
          lastName: from.last_name ?? null,
          photoUrl: null,
        },
      });
    }
    return next();
  });

  bot.command('start', async (ctx: Context) => {
    const payload = (ctx as any).startPayload; // ID комнаты или undefined
    const miniAppUrl = `${baseUrl}/play`;

    let text: string;
    let buttons: any;

    if (payload) {
      text = `Привет! Приглашение в комнату <b>${payload}</b>. Нажми «Играть», чтобы присоединиться.`;
      buttons = {
        inline_keyboard: [
          [{ text: '🎮 Играть', web_app: { url: `${miniAppUrl}?room=${payload}` } }],
        ],
      };
    } else {
      text =
        'Привет! Я бот многопользовательской игровой платформы.\n\n' +
        'Создай комнату и пригласи друзей (от 2 до 4 человек), чтобы соревноваться в мини-играх на реакцию и внимательность.';
      buttons = {
        inline_keyboard: [
          [{ text: '🎮 Создать комнату', web_app: { url: miniAppUrl } }],
        ],
      };
    }

    await ctx.reply(text, {
      parse_mode: 'HTML',
      reply_markup: buttons,
    });
  });

  // Обработка нажатия на инлайн-кнопку с Web App (для аналитики)
  bot.on('web_app_data', (ctx: Context) => {
    ctx.reply('Данные из Mini App получены.');
  });

  return bot;
}
