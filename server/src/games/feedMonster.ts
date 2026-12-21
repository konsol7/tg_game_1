/**
 * Мини-игра №2: «Накорми монстра» (заглушка).
 *
 * Полная реализация будет добавлена на Этапе 4.
 * Модуль соблюдает контракт GameModule, чтобы сервер мог его загрузить
 * без ошибок, пока игровая логика ещё не написана.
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

export class FeedMonsterModule extends BaseGameModule {
  readonly id: GameId = crypto.randomUUID();
  readonly type: GameType = 'feed_monster';
  readonly title = 'Накорми монстра';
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
          message: 'Мини-игра "Накорми монстра" будет доступна на следующем этапе',
        },
      ],
      state,
    };
  }

  override isTerminal(state: GameRoomState): boolean {
    return state.status === 'game_over';
  }
}
