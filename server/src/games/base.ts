/**
 * Базовый класс игрового модуля.
 * Реализует общую часть контракта GameModule; конкретные мини-игры
 * наследуются от него и переопределяют только специфичную логику.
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

  abstract handleInput(
    state: GameRoomState,
    playerId: PlayerId,
    payload: unknown,
    nowMs: number,
  ): { events: ServerEvent[]; state: GameRoomState };

  tick?(
    state: GameRoomState,
    nowMs: number,
    dtMs: number,
  ): { events: ServerEvent[]; state: GameRoomState };

  serializeForClient(state: GameRoomState): GameRoomState {
    return state;
  }

  isTerminal(state: GameRoomState): boolean {
    return state.status === 'game_over';
  }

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
