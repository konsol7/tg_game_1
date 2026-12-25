/**
 * Мини-игра №1: «Цветовая реакция».
 *
 * Суть:
 *   Каждому игроку назначен свой цвет (красный, синий, зелёный, жёлтый).
 *   На экране по очереди появляются случайные цвета.
 *   Игрок должен нажать кнопку, когда появляется ЕГО цвет.
 *
 * Сервер измеряет время реакции и определяет победителя раунда.
 * Клиент только отображает цвета и анимации — сервер валидирует,
 * что нажатие не было сделано до появления цвета (защита от читов).
 *
 * Механика:
 *   - Случайная задержка перед началом раунда (intermission).
 *   - Случайная последовательность цветов.
 *   - Появление целевого цвета с измерением времени реакции.
 *   - Определение победителя раунда (минимальное время).
 *   - Начисление очков (2 очка за победу в раунде).
 *   - Таблица результатов после 5 раундов.
 */

import { BaseGameModule } from './base';
import type {
  GameId,
  GameType,
  GameRoomState,
  Player,
  PlayerId,
  PlayerColor,
  ServerEvent,
} from '@tg_game/shared';

// Доступные цвета игроков
const PLAYER_COLORS: PlayerColor[] = ['red', 'blue', 'green', 'yellow'];

// Константы игрового цикла (серверные)
const COLORS_PER_ROUND = 6;          // Количество цветов за раунд
const COLOR_DISPLAY_MS = 800;        // Сколько показывается один цвет (мс)
const GAP_MS = 350;                  // Пауза между цветами (нет цвета) (мс)
const INTERMISSION_MS = 2200;        // Пауза между раундами (мс)
const ROUNDS_TOTAL = 5;              // Количество раундов в матче
const POINTS_FOR_ROUND_WIN = 2;      // Очки за победу в раунде

// Внутренние фазы сервера
type Phase = 'intermission' | 'showing' | 'round_over' | 'game_over';

/**
 * Расширенное состояние игры (серверные поля не уходят клиенту).
 * Поля sequence, colorShownAt, reactions скрыты от клиента для защиты от читов.
 */
interface ColorReactionState extends GameRoomState {
  phase: Phase;
  sequence: PlayerColor[];
  seqIndex: number;
  currentColor: PlayerColor | null;
  colorShownAt: number | null;
  reactions: Record<PlayerId, { timeMs: number | null; valid: boolean }>;
  roundWinner: PlayerId | null;
  roundWinnerReaction: number | null;
  nextRoundAt: number | null;
  /** Отображение id игрока → его цвет (нужно для валидации нажатий) */
  playerColors: Record<PlayerId, PlayerColor>;
}

function initialState(players: Player[]): ColorReactionState {
  const base: GameRoomState = {
    gameId: crypto.randomUUID(),
    type: 'color_reaction' as GameType,
    status: 'waiting',
    players: Object.fromEntries(
      players.map((p) => [p.id, { id: p.id, score: 0, isActive: false, result: 'none' }]),
    ),
    round: 0,
    scores: Object.fromEntries(players.map((p) => [p.id, 0])),
  } as unknown as ColorReactionState;

  return {
    ...base,
    phase: 'intermission',
    sequence: [],
    seqIndex: 0,
    currentColor: null,
    colorShownAt: null,
    reactions: Object.fromEntries(players.map((p) => [p.id, { timeMs: null, valid: false }])),
    roundWinner: null,
    roundWinnerReaction: null,
    nextRoundAt: null,
    playerColors: Object.fromEntries(players.map((p) => [p.id, p.color])),
  };
}

export class ColorReactionModule extends BaseGameModule {
  readonly id: GameId = crypto.randomUUID();
  readonly type: GameType = 'color_reaction';
  readonly title = 'Цветовая реакция';
  readonly minPlayers = 2;
  readonly maxPlayers = 4;

  override createState(players: Player[]): GameRoomState {
    return initialState(players);
  }

  /**
   * Обрабатывает нажатие кнопки игроком.
   * Сервер проверяет:
   * 1. Игра идёт в фазе 'showing'.
   * 2. Показан сейчас цвет этого игрока.
   * 3. Игрок ещё не нажимал в этом показе цвета.
   * Если нажатие валидно — записывает время реакции.
   */
  override handleInput(
    state: GameRoomState,
    playerId: PlayerId,
    payload: unknown,
    nowMs: number,
  ): { events: ServerEvent[]; state: GameRoomState } {
    const s = state as ColorReactionState;
    const events: ServerEvent[] = [];

    // Игровые действия принимаем только во время показа цветов
    if (s.phase !== 'showing') {
      return { events, state: s };
    }

    const player = s.players[playerId];
    if (!player) return { events, state: s };

    const currentColor = s.currentColor;
    const colorShownAt = s.colorShownAt;
    const playerColor = s.playerColors[playerId];

    // Запрет на нажатие "заранее": если цвет игрока не сейчас показан — нажатие недействительно
    if (!currentColor || !colorShownAt || currentColor !== playerColor) {
      return { events, state: s };
    }

    // Защита от повторного нажатия того же игрока в этом показе цвета
    if (s.reactions[playerId] && s.reactions[playerId].timeMs !== null) {
      return { events, state: s };
    }

    const reactionTime = nowMs - colorShownAt;
    s.reactions[playerId] = { timeMs: reactionTime, valid: true };

    events.push({
      type: 'game_state',
      state: this.serializeForClient(s),
    });

    return { events, state: s };
  }

  /**
   * Серверный игровой цикл (tick). Вызывается каждые 50 мс.
   * Управляет автоматическим переходом между фазами:
   *   intermission -> showing -> round_over -> intermission -> ... -> game_over
   */
  override tick(
    state: GameRoomState,
    nowMs: number,
    dtMs: number,
  ): { events: ServerEvent[]; state: GameRoomState } {
    const s = state as ColorReactionState;
    const events: ServerEvent[] = [];

    // Инициализация первого раунда
    if (s.round === 0 && s.phase === 'intermission') {
      return this.startRound(s, nowMs, events);
    }

    switch (s.phase) {
      case 'intermission': {
        // Пауза между раундами
        if (s.nextRoundAt && nowMs >= s.nextRoundAt) {
          return this.startRound(s, nowMs, events);
        }
        if (s.nextRoundAt) {
          s.timer = Math.max(0, s.nextRoundAt - nowMs);
        }
        break;
      }

      case 'showing': {
        // Если цвет кончился — переходим к паузе или следующему цвету
        if (s.currentColor !== null && s.colorShownAt !== null) {
          const elapsed = nowMs - s.colorShownAt;
          if (elapsed >= COLOR_DISPLAY_MS) {
            s.currentColor = null;
            s.colorShownAt = null;
            s.seqIndex += 1;
            s.timer = GAP_MS;
            events.push({ type: 'game_state', state: this.serializeForClient(s) });
          } else {
            s.timer = Math.max(0, COLOR_DISPLAY_MS - elapsed);
          }
        } else if (s.currentColor === null) {
          // Пауза между цветами
          if (s.timer !== undefined && s.timer > 0) {
            s.timer = Math.max(0, s.timer - dtMs);
          }
          if (s.timer !== undefined && s.timer <= 0) {
            // Все цвета показаны -> завершение раунда
            if (s.seqIndex >= s.sequence.length) {
              return this.finishRound(s, nowMs, events);
            }
            // Показать следующий цвет
            const color = s.sequence[s.seqIndex];
            s.currentColor = color;
            s.colorShownAt = nowMs;
            s.timer = COLOR_DISPLAY_MS;
            events.push({ type: 'game_state', state: this.serializeForClient(s) });
          }
        }
        break;
      }

      case 'round_over': {
        // Пауза после раунда перед следующим
        if (s.nextRoundAt && nowMs >= s.nextRoundAt) {
          if (s.round >= ROUNDS_TOTAL) {
            return this.finishGame(s, nowMs, events);
          }
          return this.startRound(s, nowMs, events);
        }
        if (s.nextRoundAt) {
          s.timer = Math.max(0, s.nextRoundAt - nowMs);
        }
        break;
      }

      case 'game_over': {
        // Игра окончена, ничего не делаем
        break;
      }
    }

    return { events, state: s };
  }

  /** Начать новый раунд: сгенерировать последовательность цветов, показать первый. */
  private startRound(
    s: ColorReactionState,
    nowMs: number,
    events: ServerEvent[],
  ): { events: ServerEvent[]; state: ColorReactionState } {
    s.round += 1;
    s.phase = 'showing';
    s.seqIndex = 0;
    s.sequence = this.randomSequence(COLORS_PER_ROUND);
    s.currentColor = null;
    s.colorShownAt = null;
    s.reactions = Object.fromEntries(
      Object.keys(s.players).map((pid) => [pid, { timeMs: null, valid: false }]),
    );
    s.roundWinner = null;
    s.roundWinnerReaction = null;
    s.status = 'round';
    s.nextRoundAt = null;

    // Показываем первый цвет сразу
    const first = s.sequence[0];
    s.currentColor = first;
    s.colorShownAt = nowMs;
    s.timer = COLOR_DISPLAY_MS;

    events.push({ type: 'game_state', state: this.serializeForClient(s) });
    return { events, state: s };
  }

  /** Завершить раунд: подсчитать очки, определить победителя (минимальное время реакции). */
  private finishRound(
    s: ColorReactionState,
    nowMs: number,
    events: ServerEvent[],
  ): { events: ServerEvent[]; state: ColorReactionState } {
    s.phase = 'round_over';
    s.currentColor = null;
    s.colorShownAt = null;
    s.timer = INTERMISSION_MS;
    s.nextRoundAt = nowMs + INTERMISSION_MS;

    // Найти игрока с минимальным валидным временем реакции
    let best: PlayerId | null = null;
    let bestTime: number | null = null;
    for (const [pid, r] of Object.entries(s.reactions)) {
      if (r.valid && r.timeMs !== null) {
        if (bestTime === null || r.timeMs < bestTime) {
          bestTime = r.timeMs;
          best = pid as PlayerId;
        }
      }
    }

    s.roundWinner = best;
    s.roundWinnerReaction = bestTime;

    if (best) {
      s.scores[best] = (s.scores[best] ?? 0) + POINTS_FOR_ROUND_WIN;
      s.players[best].result = 'win';
      // Остальным — не победа
      for (const pid of Object.keys(s.players)) {
        if (pid !== best) s.players[pid].result = 'none';
      }
    }

    events.push({
      type: 'round_over',
      results: { ...s.scores },
    });
    events.push({ type: 'game_state', state: this.serializeForClient(s) });
    return { events, state: s };
  }

  /** Завершить всю игру после всех раундов. */
  private finishGame(
    s: ColorReactionState,
    nowMs: number,
    events: ServerEvent[],
  ): { events: ServerEvent[]; state: ColorReactionState } {
    s.phase = 'game_over';
    s.status = 'game_over';
    s.currentColor = null;
    s.colorShownAt = null;
    s.timer = undefined;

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
   * Убирает серверные поля: sequence (будущие цвета), colorShownAt, reactions.
   * Клиент не должен видеть будущие цвета — защита от читов.
   */
  override serializeForClient(state: GameRoomState): GameRoomState {
    const s = state as ColorReactionState;
    const { sequence, colorShownAt, reactions, ...rest } = s;
    return {
      ...rest,
      currentColor: s.currentColor,
    } as unknown as GameRoomState;
  }

  override isTerminal(state: GameRoomState): boolean {
    return state.status === 'game_over';
  }

  override getResults(state: GameRoomState): { scores: Record<PlayerId, number>; winners: PlayerId[] } {
    const s = state as ColorReactionState;
    return {
      scores: { ...s.scores },
      winners: s.roundWinner ? [s.roundWinner] : [],
    };
  }

  /** Генерирует случайную последовательность цветов заданной длины. */
  private randomSequence(length: number): PlayerColor[] {
    return Array.from({ length }, () => this.randomColor());
  }

  /** Возвращает случайный цвет из доступных. */
  private randomColor(): PlayerColor {
    return PLAYER_COLORS[Math.floor(Math.random() * PLAYER_COLORS.length)];
  }
}
