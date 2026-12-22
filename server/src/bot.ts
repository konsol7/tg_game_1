/**
 * Telegram-бот (Telegraf).
 *
 * Обрабатывает команду /start, регистрирует пользователя и отдаёт
 * deep-link на Mini App. При входе через пригласительную ссылку
 * параметр startpayload содержит ID комнаты, и пользователь попадает
 * напрямую в эту комнату.
 *
 * ⚠️ ВАЖНО: Telegram требует, чтобы Web App URL был только по HTTPS.
 * Локальный http://localhost:3001 не подойдёт. Для локальной разработки
 * используйте ngrok (https://ngrok.com) или разверните сервер на хостинге
 * с HTTPS. Если baseUrl не HTTPS, бот отправит обычную текстовую ссылку
 * без Web App кнопки.
 */

import { Telegraf, session, type Context } from 'telegraf';
import prisma from './db';

export function createBot(botToken: string, botUsername: string, baseUrl: string) {
  const bot = new Telegraf<Context>(botToken);

  const isHttps = baseUrl.startsWith('https://');

  if (!isHttps) {
    console.warn(
      `[bot] ВНИМАНИЕ: BASE_URL не HTTPS (${baseUrl}). ` +
        `Telegram не принимает Web App кнопки по HTTP. ` +
        `Для полноценной работы настройте HTTPS (ngrok или хостинг).`
    );
  }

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

    if (isHttps) {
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
    } else {
      // Локальная разработка без HTTPS — отправляем текстовую ссылку
      if (payload) {
        text =
          `Привет! Приглашение в комнату <b>${payload}</b>.\n\n` +
          `Открой Mini App по ссылке: ${miniAppUrl}?room=${payload}\n\n` +
          `⚠️ Для работы Mini App нужен HTTPS. Настройте ngrok или разверните сервер на хостинге с HTTPS.`;
      } else {
        text =
          'Привет! Я бот многопользовательской игровой платформы.\n\n' +
          'Создай комнату и пригласи друзей (от 2 до 4 человек), чтобы соревноваться в мини-играх.\n\n' +
          `Открой Mini App: ${miniAppUrl}\n\n` +
          `⚠️ Для работы Mini App нужен HTTPS. Настройте ngrok (https://ngrok.com) или разверните сервер на хостинге с HTTPS.`;
      }
      buttons = undefined;
    }

    await ctx.reply(text, {
      parse_mode: 'HTML',
      ...(buttons ? { reply_markup: buttons } : {}),
    });
  });

  // Обработка нажатия на инлайн-кнопку с Web App (для аналитики)
  bot.on('web_app_data', (ctx: Context) => {
    ctx.reply('Данные из Mini App получены.');
  });

  return bot;
}
