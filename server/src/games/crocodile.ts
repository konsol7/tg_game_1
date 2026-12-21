/**
 * Мини-игра №3: «Крокодил» (заглушка).
 *
 * Полная реализация будет добавлена на Этапе 5.
 * Опасный зуб выбирается сервером (не клиентом) — это гарантирует
 * честность игры и невозможность подделать результат.
 */

import { BaseGameModule } from './base';
import type {
  GameId,
  GameType,
  GameRoomState,
  Player,
  PlayerId,
  ServerEvent,
} from '@tg_game/shared';

export class CrocodileModule extends BaseGameModule {
  readonly id: GameId = crypto.randomUUID();
  readonly type: GameType = 'crocodile';
  readonly title = 'Крокодил';
  readonly minPlayers = 2;
  readonly maxPlayers = 4;

  override handleInput(
    state: GameRoomState,
    playerId: PlayerId,
    payload: unknown,
    nowMs: number,
  ): { events: ServerEvent[]; state: GameRoomState } {
    return {
      events: [
        {
          type: 'error',
          code: 'game_not_implemented',
          message: 'Мини-игра "Крокодил" будет доступна на следующем этапе',
        },
      ],
      state,
    };
  }

  override isTerminal(state: GameRoomState): boolean {
    return state.status === 'game_over';
  }
}
