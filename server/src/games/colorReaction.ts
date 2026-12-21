/**
 * Мини-игра №1: «Цветовая реакция».
 *
 * Каждому игроку назначен свой цвет. На экране по очереди появляются
 * случайные цвета. Игрок должен поторопиться нажать кнопку, когда
 * появляется ЕГО цвет. Сермер измеряет время реакции и определяет
 * победителя раунда. Клиент только отображает цвета и анимации;
 * сервер валидирует, что нажатие не было сделано до появления цвета.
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

const PLAYER_COLORS: PlayerColor[] = ['red', 'blue', 'green', 'yellow'];

// Константы игрового цикла (серверные)
const COLORS_PER_ROUND = 6;
const COLOR_DISPLAY_MS = 800; // сколько показывается один цвет
const GAP_MS = 350;           // пауза между цветами (нет цвета)
const INTERMISSION_MS = 2200; // пауза между раундами
const ROUNDS_TOTAL = 5;       // количество раундов в матче
const POINTS_FOR_ROUND_WIN = 2;

// Внутренние фазы сервера
type Phase = 'intermission' | 'showing' | 'round_over' | 'game_over';

// Расширенное состояние (серверные поля не уходят клиенту)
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

function isColor(v: unknown): v is PlayerColor {
  return PLAYER_COLORS.includes(v as PlayerColor);
}

function randomColor(): PlayerColor {
  return PLAYER_COLORS[Math.floor(Math.random() * PLAYER_COLORS.length)];
}

function randomSequence(length: number): PlayerColor[] {
  return Array.from({ length }, () => randomColor());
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

    // Клиент шлёт только факт нажатия; цвет игрока известен серверу из комнаты.
    // payload может быть { type: 'tap' } — игнорируем содержимое, проверяем только время.
    const currentColor = s.currentColor;
    const colorShownAt = s.colorShownAt;

    // Запрет на нажатие "заранее": если цвет игрока не сейчас показан — нажатие недействительно.
    const playerColor = s.playerColors[playerId];
    if (!currentColor || !colorShownAt || currentColor !== playerColor) {
      // раннее/неверное нажатие — не засчитываем, штрафа не применяем, просто игнорируем
      return { events, state: s };
    }

    // Защита от повторного нажатия того же игрока в этом раунде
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
          // пауза между цветами
          if (s.timer !== undefined && s.timer > 0) {
            s.timer = Math.max(0, s.timer - dtMs);
          }
          if (s.timer !== undefined && s.timer <= 0) {
            // все цвета показаны -> завершение раунда
            if (s.seqIndex >= s.sequence.length) {
              return this.finishRound(s, nowMs, events);
            }
            // показать следующий цвет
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
        // ничего не делаем, ждём сброса मैच
        break;
      }
    }

    return { events, state: s };
  }

  /** Начать новый раунд */
  private startRound(
    s: ColorReactionState,
    nowMs: number,
    events: ServerEvent[],
  ): { events: ServerEvent[]; state: ColorReactionState } {
    s.round += 1;
    s.phase = 'showing';
    s.seqIndex = 0;
    s.sequence = randomSequence(COLORS_PER_ROUND);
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

  /** Завершить раунд: подсчитать очки, определить победителя */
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
      // остальным — не победа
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

  /** Завершить всю игру */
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

  override serializeForClient(state: GameRoomState): GameRoomState {
    const s = state as ColorReactionState;
    // Убираем серверные поля, которые клиент не должен видеть
    const { sequence, colorShownAt, reactions, ...rest } = s;
    return {
      ...rest,
      // sequence не отправляем — это будущие цвета (защита от читов)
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
}
