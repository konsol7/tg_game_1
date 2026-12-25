/**
 * Мини-игра №3: «Крокодил».
 *
 * Суть:
 *   На экране находится мультяшный крокодил с открытой пастью и рядом
 *   расположенными зубами. Игроки по очереди нажимают на один из зубов.
 *   Один случайный зуб является опасным — крокодил кусает игрока, который
 *   нажал на него.
 *
 * Важно: опасный зуб выбирается сервером (не клиентом) — это гарантирует
 * честность игры и невозможность подделать результат.
 *
 * Механика:
 *   - В начале раунда сервер тайно выбирает один опасный зуб из TEETH_COUNT.
 *   - Игроки по очереди нажимают на зубы (очередь определяется порядком игроков в комнате).
 *   - Если игрок нажал на безопасный зуб — ход переходит к следующему игроку.
 *   - Если игрок нажал на опасный зуб — крокодил кусает его, раунд завершается,
 *     кусающий игрок получает штрафные очки, остальные получают очки за выживание.
 *   - Матч из N раундов, затем game_over.
 *   - Сервер — авторитетный источник (клиент не знает, какой зуб опасный).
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

const PLAYER_COLORS = ['red', 'blue', 'green', 'yellow'] as const;

// Константы игрового цикла (серверные)
const TEETH_COUNT = 10;             // Количество зубов у крокодила
const ROUNDS_TOTAL = 3;             // Количество раундов в матче
const INTERMISSION_MS = 2000;       // Пауза между раундами (мс)
const POINTS_FOR_SURVIVE = 1;       // Очки за безопасный зуб (выживание)
const PENALTY_FOR_BITTEN = 5;       // Штрафные очки за укус крокодила

// Внутренние фазы сервера
type Phase = 'waiting' | 'round' | 'round_over' | 'game_over';

/**
 * Представление зуба (серверное).
 */
interface Tooth {
  index: number;            // Индекс зуба (0..TEETH_COUNT-1)
  isDangerous: boolean;     // Опасный ли зуб (скрыто от клиента)
  isPressed: boolean;       // Нажат ли зуб
  pressedBy: PlayerId | null; // Кто нажал
}

/**
 * Расширенное состояние игры (серверные поля не уходят клиенту).
 * Поля teeth, dangerousToothIndex скрыты от клиента для защиты от читов.
 */
interface CrocodileState extends GameRoomState {
  phase: Phase;
  playerIds: PlayerId[];
  currentPlayerIndex: number;
  teeth: Tooth[];
  dangerousToothIndex: number | null;
  roundBitten: PlayerId | null;
  roundSurvivors: PlayerId[];
  nextRoundAt: number | null;
}

function initialState(players: Player[]): CrocodileState {
  const base: GameRoomState = {
    gameId: crypto.randomUUID(),
    type: 'crocodile' as GameType,
    status: 'waiting',
    players: Object.fromEntries(
      players.map((p) => [p.id, { id: p.id, score: 0, isActive: false, result: 'none' }]),
    ),
    round: 0,
    scores: Object.fromEntries(players.map((p) => [p.id, 0])),
  } as unknown as CrocodileState;

  return {
    ...base,
    phase: 'waiting',
    playerIds: players.map((p) => p.id),
    currentPlayerIndex: 0,
    teeth: [],
    dangerousToothIndex: null,
    roundBitten: null,
    roundSurvivors: [],
    nextRoundAt: null,
  };
}

export class CrocodileModule extends BaseGameModule {
  readonly id: GameId = crypto.randomUUID();
  readonly type: GameType = 'crocodile';
  readonly title = 'Крокодил';
  readonly minPlayers = 2;
  readonly maxPlayers = 4;

  override createState(players: Player[]): GameRoomState {
    return initialState(players);
  }

  /**
   * Обрабатывает нажатие на зуб игроком.
   * Сервер проверяет:
   * 1. Игра идёт в фазе 'round'.
   * 2. Сейчас очередь этого игрока.
   * 3. Выбранный зуб ещё не нажат.
   * Если зуб опасный — раунд завершается, игрок получает штраф.
   * Если зуб безопасный — ход переходит к следующему игроку.
   */
  override handleInput(
    state: GameRoomState,
    playerId: PlayerId,
    payload: unknown,
    nowMs: number,
  ): { events: ServerEvent[]; state: GameRoomState } {
    const events: ServerEvent[] = [];

    // Автоматический старт первого раунда, если игра ещё в ожидании
    let currentState = state as CrocodileState;
    if (currentState.phase === 'waiting') {
      const startRes = this.startRound(currentState, events);
      currentState = startRes.state;
      events.push(...startRes.events);
    }

    if (currentState.phase !== 'round') {
      return { events, state: currentState };
    }

    // Проверка очереди
    const currentPlayerId = currentState.playerIds[currentState.currentPlayerIndex];
    if (currentPlayerId !== playerId) {
      return { events, state: currentState };
    }

    const payloadAny = payload as { toothIndex?: number } | undefined;
    const toothIndex = payloadAny?.toothIndex;
    if (toothIndex === undefined || toothIndex < 0 || toothIndex >= TEETH_COUNT) {
      return { events, state: currentState };
    }

    const tooth = currentState.teeth.find((t) => t.index === toothIndex);
    if (!tooth || tooth.isPressed) {
      return { events, state: currentState };
    }

    // Помечаем зуб нажатым
    tooth.isPressed = true;
    tooth.pressedBy = playerId;

    // Опасный зуб?
    if (tooth.index === currentState.dangerousToothIndex) {
      // Крокодил кусает игрока
      currentState.roundBitten = playerId;
      currentState.phase = 'round_over';
      currentState.status = 'round_over';
      currentState.nextRoundAt = Date.now() + INTERMISSION_MS;

      // Штраф кусающему
      currentState.scores[playerId] = (currentState.scores[playerId] ?? 0) - PENALTY_FOR_BITTEN;
      currentState.players[playerId].score = (currentState.players[playerId].score ?? 0) - PENALTY_FOR_BITTEN;
      currentState.players[playerId].result = 'lose';

      // Остальные выжили и получают очки
      for (const pid of currentState.playerIds) {
        if (pid !== playerId) {
          currentState.scores[pid] = (currentState.scores[pid] ?? 0) + POINTS_FOR_SURVIVE;
          currentState.players[pid].score = (currentState.players[pid].score ?? 0) + POINTS_FOR_SURVIVE;
          currentState.players[pid].result = 'win';
          if (!currentState.roundSurvivors.includes(pid)) currentState.roundSurvivors.push(pid);
        }
      }

      events.push({
        type: 'round_over',
        results: { ...currentState.scores },
      });
    } else {
      // Безопасный зуб — очки за выживание и следующий игрок
      currentState.scores[playerId] = (currentState.scores[playerId] ?? 0) + POINTS_FOR_SURVIVE;
      currentState.players[playerId].score = (currentState.players[playerId].score ?? 0) + POINTS_FOR_SURVIVE;
      currentState.players[playerId].result = 'win';

      currentState.currentPlayerIndex = (currentState.currentPlayerIndex + 1) % currentState.playerIds.length;

      events.push({
        type: 'game_state',
        state: this.serializeForClient(currentState),
      });
    }

    return { events, state: currentState };
  }

  /**
   * Серверный игровой цикл (tick). Вызывается каждые 50 мс.
   * Обрабатывает автоматический переход между раундами после round_over.
   */
  override tick(
    state: GameRoomState,
    nowMs: number,
    dtMs: number,
  ): { events: ServerEvent[]; state: GameRoomState } {
    const s = state as CrocodileState;
    const events: ServerEvent[] = [];

    if (s.phase === 'round_over') {
      if (s.nextRoundAt && nowMs >= s.nextRoundAt) {
        if (s.round >= ROUNDS_TOTAL) {
          return this.finishGame(s, events);
        }
        return this.startRound(s, events);
      }
      // Показываем таймер паузы между раундами
      if (s.nextRoundAt) {
        s.timer = Math.max(0, s.nextRoundAt - nowMs);
      }
    }

    return { events, state: s };
  }

  /** Начать новый раунд: выбрать опасный зуб, сбросить зусы, установить первую очередь. */
  private startRound(
    s: CrocodileState,
    events: ServerEvent[],
  ): { events: ServerEvent[]; state: CrocodileState } {
    s.round += 1;
    s.phase = 'round';
    s.status = 'round';
    s.currentPlayerIndex = 0;
    s.nextRoundAt = null;
    s.dangerousToothIndex = Math.floor(Math.random() * TEETH_COUNT);
    s.roundBitten = null;
    s.roundSurvivors = [];

    // Создаём зубы, все не нажаты, одинdangerous
    s.teeth = Array.from({ length: TEETH_COUNT }, (_, i) => ({
      index: i,
      isDangerous: i === s.dangerousToothIndex,
      isPressed: false,
      pressedBy: null,
    }));

    // Сбрасываем результаты игроков
    for (const pid of s.playerIds) {
      s.players[pid].result = 'none';
    }

    events.push({
      type: 'game_start',
      state: this.serializeForClient(s),
    });
    return { events, state: s };
  }

  /** Завершить раунд после укуса. */
  private finishRound(
    s: CrocodileState,
    events: ServerEvent[],
  ): { events: ServerEvent[]; state: CrocodileState } {
    s.phase = 'round_over';
    s.status = 'round_over';

    // Устанавливаем время следующего раунда
    s.nextRoundAt = Date.now() + INTERMISSION_MS;

    // Если это был последний раунд — завершаем игру
    if (s.round >= ROUNDS_TOTAL) {
      return this.finishGame(s, events);
    }

    events.push({ type: 'game_state', state: this.serializeForClient(s) });
    return { events, state: s };
  }

  /** Завершить всю игру после всех раундов. */
  private finishGame(
    s: CrocodileState,
    events: ServerEvent[],
  ): { events: ServerEvent[]; state: CrocodileState } {
    s.phase = 'game_over';
    s.status = 'game_over';

    const { scores, winners } = this.getResults(s);
    events.push({
      type: 'game_over',
      finalScores: scores,
      winners,
    });
    return { events, state: s };
  }

  /**
   * Сериализует состояние для отправки клиенту.
   * Убирает серверные поля: dangerousToothIndex, isDangerous у каждого зуба.
   * Клиент видит только индекс зуба, нажат ли он и кем, а также чья очередь.
   */
  override serializeForClient(state: GameRoomState): GameRoomState {
    const s = state as CrocodileState;
    const { dangerousToothIndex, ...rest } = s;
    return {
      ...rest,
      currentPlayerId: s.playerIds[s.currentPlayerIndex],
      timer: s.timer,
      teeth: s.teeth.map((t) => ({
        index: t.index,
        isPressed: t.isPressed,
        pressedBy: t.pressedBy,
        // isDangerous НЕ отправляем клиенту
      })),
    } as unknown as GameRoomState;
  }

  override isTerminal(state: GameRoomState): boolean {
    return state.status === 'game_over';
  }

  override getResults(state: GameRoomState): { scores: Record<PlayerId, number>; winners: PlayerId[] } {
    const s = state as CrocodileState;
    const maxScore = Math.max(...Object.values(s.scores));
    const winners = Object.entries(s.scores)
      .filter(([, sc]) => sc === maxScore)
      .map(([pid]) => pid as PlayerId);
    return {
      scores: { ...s.scores },
      winners,
    };
  }
}
