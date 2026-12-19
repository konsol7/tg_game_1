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
 * 6. Сравнить с полем `hash` константным по времени сравнением.
 *
 * Сервер является единственным источником достоверности личности пользователя.
 */

import { createHmac, timingSafeEqual } from 'crypto';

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

export function verifyInitData(
  initData: string,
  botToken: string,
): VerifiedInitData {
  const params = new URLSearchParams(initData);

  const hash = params.get('hash');
  if (!hash) {
    return { user: null as unknown as VerifiedInitData['user'], auth_date: 0, query_id: '', valid: false };
  }

  params.delete('hash');

  const dataCheckString = [...params.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}=${value}`)
    .join('\n');

  const secretKey = createHmac('sha256', 'WebAppData').update(botToken).digest();
  const calculatedHash = createHmac('sha256', secretKey)
    .update(dataCheckString)
    .digest('hex');

  const valid =
    Boolean(hash) &&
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

  // Проверка свежести данных (не старше 24 часов) — защита от replay.
  const isFresh = Date.now() / 1000 - auth_date < 86400;

  return {
    user,
    auth_date,
    query_id,
    valid: valid && isFresh && !!user,
  };
}
