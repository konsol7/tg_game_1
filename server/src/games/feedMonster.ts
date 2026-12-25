/**
 * Мини-игра №2: «Накорми монстра».
 *
 * Суть:
 *   Перед монстром с открытой пастью по дорожке по очереди пролетают
 *   разноцветные шарики. Цвет шарика соответствует цвету одного из игроков.
 *   Когда шарик достигает рта монстра, игрок своего цвета должен как можно
 *   быстрее нажать кнопку — монстр съедает шарик и игрок получает очки.
 *
 * Сервер измеряет время реакции от момента прибытия шарика до рта монстра
 * до нажатия кнопки. Нажатие засчитывается только в ограниченном окне
 * времени после прибытия шарика (защита от нажатий «заранее» и читов).
 *
 * Механика:
 *   - Пауза между раундами (intermission).
 *   - Последовательность шариков (цвет + владелец) генерируется сервером.
 *   - Шарик летит к рту монстра фиксированное время (BALL_TRAVEL_MS).
 *   - Игрок должен нажать в окне BALL_WINDOW_MS после прибытия шарика.
 *   - Начисление очков за каждый успешно пойманный шарик.
 *   - Матч из N раундов, затем game_over.
 *   - Сервер — авторитетный источник (клиент не может подделать результат).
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
const BALLS_PER_ROUND = 6;          // Количество шариков за раунд
const BALL_TRAVEL_MS = 1500;        // Время полета шарика до рта монстра (мс)
const BALL_WINDOW_MS = 500;         // Окно для успешного нажатия после прибытия (мс)
const GAP_MS = 700;                 // Пауза между шариками (нет шарика у рта) (мс)
const INTERMISSION_MS = 2000;       // Пауза между раундами (мс)
const ROUNDS_TOTAL = 5;             // Количество раундов в матче
const POINTS_FOR_CATCH = 2;         // Очки за успешный лов шарика

// Внутренние фазы сервера
type Phase = 'intermission' | 'showing' | 'round_over' | 'game_over';

/**
 * Расширенное состояние игры (серверные поля не уходят клиенту).
 * Поля sequence, ballArrivedAt, reactions скрыты от клиента для защиты от читов.
 */
interface FeedMonsterState extends GameRoomState {
  phase: Phase;
  playerIds: PlayerId[];
  sequence: Array<{ color: PlayerColor; playerId: PlayerId }>;
  seqIndex: number;
  currentBall: { color: PlayerColor; playerId: PlayerId } | null;
  ballArrivedAt: number | null;
  reactions: Record<PlayerId, { timeMs: number | null; valid: boolean }>;
  roundScores: Record<PlayerId, number>;
  nextRoundAt: number | null;
}

function initialState(players: Player[]): FeedMonsterState {
  const base: GameRoomState = {
    gameId: crypto.randomUUID(),
    type: 'feed_monster' as GameType,
    status: 'waiting',
    players: Object.fromEntries(
      players.map((p) => [p.id, { id: p.id, score: 0, isActive: false, result: 'none' }]),
    ),
    round: 0,
    scores: Object.fromEntries(players.map((p) => [p.id, 0])),
  } as unknown as FeedMonsterState;

  return {
    ...base,
    phase: 'intermission',
    playerIds: players.map((p) => p.id),
    sequence: [],
    seqIndex: 0,
    currentBall: null,
    ballArrivedAt: null,
    reactions: Object.fromEntries(players.map((p) => [p.id, { timeMs: null, valid: false }])),
    roundScores: Object.fromEntries(players.map((p) => [p.id, 0])),
    nextRoundAt: null,
  };
}

export class FeedMonsterModule extends BaseGameModule {
  readonly id: GameId = crypto.randomUUID();
  readonly type: GameType = 'feed_monster';
  readonly title = 'Накорми монстра';
  readonly minPlayers = 2;
  readonly maxPlayers = 4;

  override createState(players: Player[]): GameRoomState {
    return initialState(players);
  }

  /**
   * Обрабатывает нажатие кнопки игроком.
   * Сервер проверяет:
   * 1. Игра идёт в фазе 'showing' и шарик сейчас у рта монстра.
   * 2. Шарик belongs к этому игроку (цвет совпадает).
   * 3. Нажатие сделано в окне BALL_WINDOW_MS после прибытия шарика.
   * 4. Игрок ещё не нажимал для этого шарика.
   * Если нажатие валидно — записывает время реакции и начисляе очки.
   */
  override handleInput(
    state: GameRoomState,
    playerId: PlayerId,
    payload: unknown,
    nowMs: number,
  ): { events: ServerEvent[]; state: GameRoomState } {
    const s = state as FeedMonsterState;
    const events: ServerEvent[] = [];

    // Игровые действия принимаем только во время полета/прибытия шарика
    if (s.phase !== 'showing') {
      return { events, state: s };
    }

    const currentBall = s.currentBall;
    const ballArrivedAt = s.ballArrivedAt;

    // Шарик должен быть у рта монстра
    if (!currentBall || !ballArrivedAt) {
      return { events, state: s };
    }

    // Шарик относится к этому игроку
    if (currentBall.playerId !== playerId) {
      return { events, state: s };
    }

    // Защита от нажатий "заранее": шарик ещё не прибыл к рту
    const elapsedSinceArrival = nowMs - ballArrivedAt;
    if (elapsedSinceArrival < 0) {
      return { events, state: s };
    }

    // Нажатие должно быть в окне времени после прибытия шарика
    if (elapsedSinceArrival > BALL_WINDOW_MS) {
      return { events, state: s };
    }

    // Защита от повторного нажатия того же игрока для этого шарика
    if (s.reactions[playerId] && s.reactions[playerId].timeMs !== null) {
      return { events, state: s };
    }

    const reactionTime = elapsedSinceArrival;
    s.reactions[playerId] = { timeMs: reactionTime, valid: true };
    s.roundScores[playerId] = (s.roundScores[playerId] ?? 0) + POINTS_FOR_CATCH;
    s.players[playerId].score = (s.players[playerId].score ?? 0) + POINTS_FOR_CATCH;
    s.players[playerId].result = 'win';

    events.push({
      type: 'game_state',
      state: this.serializeForClient(s),
    });

    return { events, state: s };
  }

  /**
   * Серверный игровой цикл (tick). Вызывается каждые 50 мс.
   * Управляет автоматическим переходом между фазами:
   *   intermission -> showing (шарик летит) -> showing (шарик у рта) -> showing (следующий шарик)
   *   -> round_over -> intermission -> ... -> game_over
   */
  override tick(
    state: GameRoomState,
    nowMs: number,
    dtMs: number,
  ): { events: ServerEvent[]; state: GameRoomState } {
    const s = state as FeedMonsterState;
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
        // s.nextRoundAt не установлен в этом состоянии, timer не показываем
        break;
      }

      case 'showing': {
        // Шарик в полете к рту монстра (currentBall !== null, ballArrivedAt === null)
        if (s.currentBall !== null && s.ballArrivedAt === null) {
          if (s.timer !== undefined && s.timer > 0) {
            s.timer = Math.max(0, s.timer - dtMs);
          }
          if (s.timer !== undefined && s.timer <= 0) {
            // Шарик прибыл к рту монстра — открываем окно для нажатия
            s.ballArrivedAt = nowMs;
            s.timer = BALL_WINDOW_MS;
            events.push({ type: 'game_state', state: this.serializeForClient(s) });
          }
        }
        // Шарик у рта монстра (currentBall !== null, ballArrivedAt !== null)
        else if (s.currentBall !== null && s.ballArrivedAt !== null) {
          const elapsedSinceArrival = nowMs - s.ballArrivedAt;
          if (elapsedSinceArrival > BALL_WINDOW_MS) {
            // Окно нажатия истекло — шарик ушёл мимо рта, переходим к следующему
            s.currentBall = null;
            s.ballArrivedAt = null;
            s.seqIndex += 1;
            s.timer = GAP_MS;
            events.push({ type: 'game_state', state: this.serializeForClient(s) });
          } else {
            s.timer = Math.max(0, BALL_WINDOW_MS - elapsedSinceArrival);
          }
        }
        // Нет шарика — пауза между шариками (после того как предыдущий ушёл мимо)
        else if (s.currentBall === null) {
          if (s.timer !== undefined && s.timer > 0) {
            s.timer = Math.max(0, s.timer - dtMs);
          }
          if (s.timer !== undefined && s.timer <= 0) {
            // Все шарики показаны -> завершение раунда
            if (s.seqIndex >= s.sequence.length) {
              return this.finishRound(s, nowMs, events);
            }
            // Запускаем следующий шарик в полет
            const ball = s.sequence[s.seqIndex];
            s.currentBall = ball;
            s.ballArrivedAt = null;
            s.timer = BALL_TRAVEL_MS;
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
        // nextRoundAt устанавливается в finishRound
        break;
      }

      case 'game_over': {
        // Игра окончена, ничего не делаем
        break;
      }
    }

    return { events, state: s };
  }

  /** Начать новый раунд: сгенерировать последовательность шариков, запустить первый в полет. */
  private startRound(
    s: FeedMonsterState,
    nowMs: number,
    events: ServerEvent[],
  ): { events: ServerEvent[]; state: FeedMonsterState } {
    s.round += 1;
    s.phase = 'showing';
    s.seqIndex = 0;
    s.sequence = this.randomSequence(BALLS_PER_ROUND, s.playerIds);
    s.currentBall = null;
    s.ballArrivedAt = null;
    s.reactions = Object.fromEntries(
      Object.keys(s.players).map((pid) => [pid, { timeMs: null, valid: false }]),
    );
    s.roundScores = Object.fromEntries(
      Object.keys(s.players).map((pid) => [pid, 0]),
    );
    s.status = 'round';

    // Сбрасываем результаты игроков для нового раунда
    for (const pid of Object.keys(s.players)) {
      s.players[pid].result = 'none';
    }

    // Запускаем первый шарик в полет
    const first = s.sequence[0];
    s.currentBall = first;
    s.ballArrivedAt = null;
    s.timer = BALL_TRAVEL_MS;

    events.push({ type: 'game_state', state: this.serializeForClient(s) });
    return { events, state: s };
  }

  /** Завершить раунд: подсчитать очки за пойманные шарики. */
  private finishRound(
    s: FeedMonsterState,
    nowMs: number,
    events: ServerEvent[],
  ): { events: ServerEvent[]; state: FeedMonsterState } {
    s.phase = 'round_over';
    s.currentBall = null;
    s.ballArrivedAt = null;
    s.timer = undefined;

    // Устанавливаем время следующего раунда
    s.nextRoundAt = nowMs + INTERMISSION_MS;

    // Суммируем очки раунда в общий счёт
    for (const [pid, points] of Object.entries(s.roundScores)) {
      s.scores[pid] = (s.scores[pid] ?? 0) + points;
    }

    // Определяем лучшего игрока раунда (максимум пойманных шариков)
    let best: PlayerId | null = null;
    let bestPoints = -1;
    for (const [pid, points] of Object.entries(s.roundScores)) {
      if (points > bestPoints) {
        bestPoints = points;
        best = pid as PlayerId;
      }
    }

    if (best && bestPoints > 0) {
      s.players[best].result = 'win';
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
    s: FeedMonsterState,
    nowMs: number,
    events: ServerEvent[],
  ): { events: ServerEvent[]; state: FeedMonsterState } {
    s.phase = 'game_over';
    s.status = 'game_over';
    s.currentBall = null;
    s.ballArrivedAt = null;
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
   * Убирает серверные поля: sequence, ballArrivedAt, reactions.
   * Клиент не должен видеть будущие шарики — защита от читов.
   * Отправляет только текущий шарик и флаг, летит ли он или у рта.
   */
  override serializeForClient(state: GameRoomState): GameRoomState {
    const s = state as FeedMonsterState;
    const { sequence, ballArrivedAt, reactions, nextRoundAt, ...rest } = s;
    return {
      ...rest,
      currentBall: s.currentBall,
      ballTraveling: s.currentBall !== null && s.ballArrivedAt === null,
      ballAtMouth: s.currentBall !== null && s.ballArrivedAt !== null,
    } as unknown as GameRoomState;
  }

  override isTerminal(state: GameRoomState): boolean {
    return state.status === 'game_over';
  }

  override getResults(state: GameRoomState): { scores: Record<PlayerId, number>; winners: PlayerId[] } {
    const s = state as FeedMonsterState;
    const maxScore = Math.max(...Object.values(s.scores));
    const winners = Object.entries(s.scores)
      .filter(([, sc]) => sc === maxScore)
      .map(([pid]) => pid as PlayerId);
    return {
      scores: { ...s.scores },
      winners,
    };
  }

  /** Генерирует случайную последовательность шариков заданной длины. */
  private randomSequence(
    length: number,
    playerIds: PlayerId[],
  ): Array<{ color: PlayerColor; playerId: PlayerId }> {
    return Array.from({ length }, () => {
      const color = this.randomColor();
      const playerId = playerIds[Math.floor(Math.random() * playerIds.length)];
      return { color, playerId };
    });
  }

  /** Возвращает случайный цвет из доступных. */
  private randomColor(): PlayerColor {
    return PLAYER_COLORS[Math.floor(Math.random() * PLAYER_COLORS.length)];
  }
}
