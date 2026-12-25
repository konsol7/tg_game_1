/**
 * Telegram-бот (Telegraf).
 *
 * Обрабатывает команду /start, регистрирует пользователя в базе данных и отдаёт
 * deep-link на Mini App. При входе через пригласительную ссылку
 * параметр startPayload содержит ID комнаты, и пользователь попадает напрямую в эту комнату.
 *
 * ⚠️ ВАЖНО: Telegram требует, чтобы Web App URL был только по HTTPS.
 * Локальный http://localhost:3001 не подойдёт. Для локальной разработки
 * используйте ngrok (https://ngrok.com) или разверните сервер на хостинге
 * с HTTPS. Если baseUrl не HTTPS, бот отправит обычную текстовую ссылку
 * без Web App кнопки.
 */

import { Telegraf, session, type Context } from 'telegraf';
import prisma from './db';

/**
 * Создаёт и настраивает экземпляр бота Telegraf.
 *
 * @param botToken - Токен бота, полученный от @BotFather
 * @param botUsername - Имя бота без символа @
 * @param baseUrl - Базовый URL Mini App (должен быть HTTPS для работы Web App кнопок)
 * @returns Настроенный экземпляр Telegraf бота
 */
export function createBot(botToken: string, botUsername: string, baseUrl: string) {
  const bot = new Telegraf<Context>(botToken);

  // Проверяем, поддерживает ли URL HTTPS (необходимо для Web App кнопок в Telegram)
  const isHttps = baseUrl.startsWith('https://');

  if (!isHttps) {
    console.warn(
      `[bot] ВНИМАНИЕ: BASE_URL не HTTPS (${baseUrl}). ` +
        `Telegram не принимает Web App кнопки по HTTP. ` +
        `Для полноценной работы настройте HTTPS (ngrok или хостинг).`
    );
  }

  // Промежуточный обработчик: регистрируем/обновляем пользователя в БД при любом входящем сообщении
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

  // Обработчик команды /start — точка входа для пользователя
  bot.command('start', async (ctx: Context) => {
    // startPayload содержит ID комнаты, если пользователь перешёл по пригласительной ссылке
    const payload = (ctx as any).startPayload;
    const miniAppUrl = `${baseUrl}/play`;

    let text: string;
    let buttons: any;

    if (isHttps) {
      // При наличии HTTPS создаём кнопку Web App для открытия Mini App внутри Telegram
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
      // Без HTTPS отправляем обычную текстовую ссылку (Web App кнопки Telegram не принимает)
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

  // Обработчик данных, отправленных из Mini App (web_app_data)
  bot.on('web_app_data', (ctx: Context) => {
    ctx.reply('Данные из Mini App получены.');
  });

  return bot;
}
