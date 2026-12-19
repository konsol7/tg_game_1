/**
 * Общие типы для платформы tg_game.
 * Используются и на сервере, и на клиенте.
 */

export type PlayerId = string;
export type RoomId = string;
export type GameId = string;
export type UserId = number; // Telegram id

export interface TelegramUser {
  id: UserId;
  first_name: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
  language_code?: string;
  is_premium?: boolean;
}

export interface Player {
  id: PlayerId;          // внутренний id игрока в комнате
  userId: UserId;        // Telegram id
  name: string;
  avatar?: string;       // URL аваботки (от Telegram или сгенерированный)
  color: PlayerColor;    // индивидуальный цвет игрока
  isReady: boolean;
  isConnected: boolean;
  isAdmin: boolean; // создатель комнаты
  joinedAt: number;      // timestamp подключения
}

export type PlayerColor = 'red' | 'blue' | 'green' | 'yellow';

export const PLAYER_COLORS: PlayerColor[] = ['red', 'blue', 'green', 'yellow'];

export interface Room {
  id: RoomId;
  name: string;
  ownerId: PlayerId;     // администратор (создатель)
  players: Map<PlayerId, Player>;
  maxPlayers: number;
  status: RoomStatus;
  currentGameId: GameId | null;
  createdAt: number;
  updatedAt: number;
}

export type RoomStatus = 'waiting' | 'playing' | 'finished';

export interface RoomSummary {
  id: RoomId;
  name: string;
  ownerId: PlayerId;
  playerCount: number;
  maxPlayers: number;
  status: RoomStatus;
}

/**
 * Игровые модули (мини-игры)
 */
export type GameType = 'color_reaction' | 'feed_monster' | 'crocodile';

export interface GameModuleMeta {
  id: GameId;
  type: GameType;
  title: string;
  description: string;
  minPlayers: number;
  maxPlayers: number;
  thumbnail?: string;
}

export interface GameRoomState {
  gameId: GameId;
  type: GameType;
  status: 'waiting' | 'round' | 'round_over' | 'game_over';
  players: Record<PlayerId, PlayerGameState>;
  round: number;
  scores: Record<PlayerId, number>;
  timer?: number; // оставшееся время до события (мс)
  [key: string]: unknown; // специфичные для игры поля
}

export interface PlayerGameState {
  id: PlayerId;
  score: number;
  isActive: boolean; // ход игрока / может действовать
  result?: 'win' | 'lose' | 'none';
  [key: string]: unknown;
}

/**
 * Действия игроков (от клиента к серверу)
 */
export type GameAction =
  | { type: 'player_ready'; playerId: PlayerId }
  | { type: 'select_game'; gameType: GameType }
  | { type: 'game_input'; gameId: GameId; payload: unknown }
  | { type: 'rejoin'; playerId: PlayerId };

/**
 * События сервера (от сервера к клиенту)
 */
export type ServerEvent =
  | { type: 'room_state'; room: Room }
  | { type: 'player_joined'; player: Player }
  | { type: 'player_left'; playerId: PlayerId }
  | { type: 'player_ready_changed'; playerId: PlayerId; isReady: boolean }
  | { type: 'game_selected'; gameType: GameType; by: PlayerId }
  | { type: 'game_start'; state: GameRoomState }
  | { type: 'game_state'; state: GameRoomState }
  | { type: 'round_over'; results: Record<PlayerId, number> }
  | { type: 'game_over'; finalScores: Record<PlayerId, number>; winners: PlayerId[] }
  | { type: 'error'; code: string; message: string };

/**
 * Проверка подлинности Telegram (initData)
 */
export interface InitData {
  query_id: string;
  user: TelegramUser;
  auth_date: number;
  hash: string;
  [key: string]: unknown;
}
