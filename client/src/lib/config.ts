/**
 * Конфигурация клиента.
 *
 * Читает переменные окружения из Vite (import.meta.env).
 * Значения по умолчанию для локальной разработки.
 */

export const API_BASE = import.meta.env['VITE_BASE_URL'] || 'http://localhost:3001';
export const WS_URL = import.meta.env['VITE_WS_URL'] || 'http://localhost:3001';
export const BOT_USERNAME = import.meta.env['VITE_BOT_USERNAME'] || 'tg_game_bot';

// База для формирования пригласительных ссылок бота
export const ROOM_LINK_BASE = `https://t.me/${BOT_USERNAME}?start=`;

export function makeInviteLink(roomId: string): string {
  return `${ROOM_LINK_BASE}${roomId}`;
}
