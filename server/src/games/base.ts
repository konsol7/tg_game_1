/**
 * Базовый класс игрового модуля.
 *
 * Реализует общую часть контракта GameModule. Конкретные мини-игры наследуются
 * от этого класса и переопределяют только специфичную логику.
 *
 * Все мини-игры должны соответствовать интерфейсу GameModule из
 * shared/src/contract.ts, чтобы ядро сервера могло работать с ними
 * через единый интерфейс без изменений при добавлении новых игр.
 */

import type {
  GameId,
  GameType,
  GameRoomState,
  Player,
  PlayerId,
  ServerEvent,
} from '@tg_game/shared';
import { GameModule } from '@tg_game/shared';

export abstract class BaseGameModule implements GameModule {
  abstract readonly id: GameId;
  abstract readonly type: GameType;
  abstract readonly title: string;
  abstract readonly minPlayers: number;
  abstract readonly maxPlayers: number;

  /**
   * Создаёт начальное состояние игры для комнаты.
   * Вызывается сервером при старте матча.
   */
  createState(players: Player[]): GameRoomState {
    return {
      gameId: this.id,
      type: this.type,
      status: 'waiting',
      players: Object.fromEntries(
        players.map((p) => [
          p.id,
          { id: p.id, score: 0, isActive: false, result: 'none' },
        ]),
      ),
      round: 0,
      scores: Object.fromEntries(players.map((p) => [p.id, 0])),
    };
  }

  /**
   * Обрабатывает действие игрока.
   * Сервер вызывает это только после валидации прав доступа и подлинности сообщения.
   * Возвращает список событий для рассылки клиентам и новое состояние.
   */
  abstract handleInput(
    state: GameRoomState,
    playerId: PlayerId,
    payload: unknown,
    nowMs: number,
  ): { events: ServerEvent[]; state: GameRoomState };

  /**
   * Один такт серверного игрового цикла (tick).
   * Вызывается сервером с фиксированной частотой (50 мс). Используется для
   * таймеров раундов, автоматического перехода состояний и т.п.
   */
  tick?(
    state: GameRoomState,
    nowMs: number,
    dtMs: number,
  ): { events: ServerEvent[]; state: GameRoomState };

  /**
   * Сериализует состояние для отправки клиенту (убирает сервисные поля,
   * которые клиент не должен видеть, например будущие цвета в "Цветовой реакции").
   */
  serializeForClient(state: GameRoomState): GameRoomState {
    return state;
  }

  /**
   * Проверяет, является ли состояние терминальным (раунд/игра окончен).
   */
  isTerminal(state: GameRoomState): boolean {
    return state.status === 'game_over';
  }

  /**
   * Возвращает итоговые очки и список победителей.
   */
  getResults(state: GameRoomState): {
    scores: Record<PlayerId, number>;
    winners: PlayerId[];
  } {
    const scores = { ...state.scores };
    const maxScore = Math.max(...Object.values(scores));
    const winners = Object.entries(scores)
      .filter(([, s]) => s === maxScore)
      .map(([pid]) => pid as PlayerId);
    return { scores, winners };
  }
}
