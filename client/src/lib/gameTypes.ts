/**
 * Клиентские типы и конфигурация мини-игр.
 * Дублируют типы из shared для удобства импорта без лишних зависимостей.
 */

export type PlayerColor = 'red' | 'blue' | 'green' | 'yellow';

export interface Player {
  id: string;
  userId: number;
  name: string;
  avatar?: string;
  color: PlayerColor;
  isReady: boolean;
  isConnected: boolean;
  isAdmin: boolean;
}

export interface Room {
  id: string;
  name: string;
  ownerId: string;
  players: Player[];
  maxPlayers: number;
  status: 'waiting' | 'playing' | 'finished';
  currentGameId: string | null;
}

export type GameType = 'color_reaction' | 'feed_monster' | 'crocodile';

export interface GameModuleMeta {
  id: string;
  type: GameType;
  title: string;
  description: string;
  minPlayers: number;
  maxPlayers: number;
}

/**
 * Список доступных мини-игр.
 * Новая игра добавляется здесь и на сервере (server/src/games).
 */
export const GAMES: GameModuleMeta[] = [
  {
    id: 'color_reaction',
    type: 'color_reaction',
    title: 'Цветовая реакция',
    description: 'Дождитесь своего цвета и нажимайте быстрее всех.',
    minPlayers: 2,
    maxPlayers: 4,
  },
  {
    id: 'feed_monster',
    type: 'feed_monster',
    title: 'Накорми монстра',
    description: 'Вовремя нажмите кнопку, чтобы монстр съел шарик.',
    minPlayers: 2,
    maxPlayers: 4,
  },
  {
    id: 'crocodile',
    type: 'crocodile',
    title: 'Крокодил',
    description: 'Нажимайте на зубы — но не на опасный.',
    minPlayers: 2,
    maxPlayers: 4,
  },
];

/**
 * Цвета игроков в HEX-формате для отрисовки в интерфейсе.
 */
export const COLOR_HEX: Record<PlayerColor, string> = {
  red: '#ef4444',
  blue: '#3b82f6',
  green: '#22c55e',
  yellow: '#eab308',
};

/**
 * Русские названия цветов для отображения в интерфейсе.
 */
export const COLOR_NAME_RU: Record<PlayerColor, string> = {
  red: 'Красный',
  blue: 'Синий',
  green: 'Зелёный',
  yellow: 'Жёлтый',
};
