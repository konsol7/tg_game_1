/**
 * Проверка подлинности данных Telegram Web App (initData).
 *
 * Алгоритм (официальный Telegram):
 * 1. Разобрать initData на пары ключ=значение.
 * 2. Удалить параметр `hash`.
 * 3. Отсортировать остальные параметры по ключу, собрать строку
 *    `ключ=значение\nключ=значение...`.
 * 4. Секретный ключ = HMAC-SHA256("WebAppData", botToken).
 * 5. Контрольная сумма = HMAC-SHA256(секрет, dataCheckString).
 * 6. Сравнить с полем `hash` константным по времени сравнением (timingSafeEqual).
 *
 * Сервер является единственным источником достоверности личности пользователя.
 * Клиент не должен доверяться — все данные проходят через серверную проверку.
 */

import { createHmac, timingSafeEqual } from 'crypto';

/**
 * Результат проверки initData.
 */
export interface VerifiedInitData {
  user: {
    id: number;
    first_name: string;
    last_name?: string;
    username?: string;
    photo_url?: string;
    language_code?: string;
    is_premium?: boolean;
  };
  auth_date: number;
  query_id: string;
  valid: boolean;
}

/**
 * Проверяет подлинность initData от Telegram Web App.
 *
 * @param initData - Сырая строка initData из Telegram Web App
 * @param botToken - Токен бота от @BotFather (используется для вычисления секретного ключа)
 * @returns Результат проверки с данными пользователя и флагом valid
 */
export function verifyInitData(
  initData: string,
  botToken: string,
): VerifiedInitData {
  const params = new URLSearchParams(initData);

  const hash = params.get('hash');
  if (!hash) {
    return { user: null as unknown as VerifiedInitData['user'], auth_date: 0, query_id: '', valid: false };
  }

  // Удаляем hash из параметров перед formation строки проверки
  params.delete('hash');

  // Собираем строку проверки: параметры отсортированы по ключу, разделены \n
  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join('\n');

  // Секретный ключ = HMAC-SHA256("WebAppData", botToken)
  const secretKey = createHmac('sha256', 'WebAppData').update(botToken).digest();
  // Вычисляем контрольную сумму
  const calculatedHash = createHmac('sha256', secretKey)
    .update(dataCheckString)
    .digest('hex');

  // Константное по времени сравнение с проверкой длины буферов (защита от timing-атак
  // и ошибки ERR_CRYPTO_TIMING_SAFE_EQUAL_LENGTH при разной длине)
  const valid =
    Boolean(hash) &&
    Buffer.from(hash).length === Buffer.from(calculatedHash).length &&
    timingSafeEqual(Buffer.from(hash), Buffer.from(calculatedHash));

  let user: VerifiedInitData['user'] = null as unknown as VerifiedInitData['user'];
  const userRaw = params.get('user');
  if (userRaw) {
    try {
      user = JSON.parse(userRaw);
    } catch {
      user = null as unknown as VerifiedInitData['user'];
    }
  }

  const auth_date = Number(params.get('auth_date')) || 0;
  const query_id = params.get('query_id') || '';

  // Проверка свежести данных (не старше 24 часов) — защита от replay-атак
  const isFresh = Date.now() / 1000 - auth_date < 86400;

  return {
    user,
    auth_date,
    query_id,
    valid: valid && isFresh && !!user,
  };
}
