/**
 * Контракт игрового модуля (мини-игры).
 *
 * Каждая мини-игра реализует этот интерфейс.
 * Сервер общается с модулем через этот контракт — клиент не знает,
 * кто именно определяет победителя. Сервер — авторитетный источник состояния.
 */

import type {
  GameId,
  GameType,
  GameRoomState,
  Player,
  PlayerId,
  ServerEvent,
} from './types';

export interface GameModule {
  /** Уникальный id модуля */
  readonly id: GameId;
  /** Тип игры */
  readonly type: GameType;
  /** Читабельное название */
  readonly title: string;
  /** Минимальное и максимальное число игроков */
  readonly minPlayers: number;
  readonly maxPlayers: number;

  /**
   * Создать начальное состояние игры для комнаты.
   * Вызывается сервером при старте матча.
   */
  createState(players: Player[]): GameRoomState;

  /**
   * Обработать действие игрока. Сервер вызывает это только после валидации
   * прав доступа и подлинности сообщения. Возвращает список событий,
   * которые нужно разослать клиентам, и/или новое состояние.
   */
  handleInput(
    state: GameRoomState,
    playerId: PlayerId,
    payload: unknown,
    nowMs: number,
  ): { events: ServerEvent[]; state: GameRoomState };

  /**
   * Один такт серверного игрового цикла (tick).
   * Вызывается сервером с фиксированной частотой. Используется для
   * таймеров раундов, автоматического перехода состояний и т.п.
   */
  tick?(
    state: GameRoomState,
    nowMs: number,
    dtMs: number,
  ): { events: ServerEvent[]; state: GameRoomState };

  /**
   * Сериализовать состояние для отправки клиенту (убрать служебные поля).
   */
  serializeForClient(state: GameRoomState): GameRoomState;

  /**
   * Проверка, что состояние терминальное (раунд/игра окончен).
   */
  isTerminal(state: GameRoomState): boolean;

  /**
   * Итоговые очки и победители.
   */
  getResults(state: GameRoomState): {
    scores: Record<PlayerId, number>;
    winners: PlayerId[];
  };
}
