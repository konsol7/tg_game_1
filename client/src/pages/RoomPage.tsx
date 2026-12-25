/**
 * Страница игровой комнаты.
 *
 * Обрабатывает:
 *   - Подключение через WebSocket к комнате по roomId,
 *   - Отображение списка игроков, их готовности и цветов,
 *   - Кнопку «Готов» для игрока,
 *   - Выбор мини-игры только администратором комнаты,
 *   - Инвайт-ссылку для приглашения друзей,
 *   - Экран первой мини-игры «Цветовая реакция» после запуска матча.
 *
 * Сервер является авторитетным источником состояния. Клиент только
 * отображает данные и отправляет действия игрока.
 */

import { useEffect, useState, useCallback } from 'react';
import { io, type Socket } from 'socket.io-client';
import { WS_URL } from '@/lib/config';
import { GAMES, COLOR_HEX, type GameType } from '@/lib/gameTypes';
import { makeInviteLink } from '@/lib/config';
import { vibrate } from '@/lib/telegram';
import { PlayerCard } from '@/components/lobby/PlayerCard';
import { Button } from '@/components/ui/Button';

interface RoomPageProps {
  roomId: string;
  onLeave?: () => void;
}

export function RoomPage({ roomId, onLeave }: RoomPageProps) {
  const [socket, setSocket] = useState<Socket | null>(null);
  const [room, setRoom] = useState<any>(null);
  const [playerId, setPlayerId] = useState<string>('');
  const [error, setError] = useState('');
  const [gameSelected, setGameSelected] = useState<GameType | null>(null);

  const me = room?.players.find((p: any) => p.id === playerId);
  const isAdmin = me?.isAdmin || false;
  const connectedCount = room?.players.filter((p: any) => p.isConnected).length || 0;

  useEffect(() => {
    const initDataRaw = (window as any).Telegram?.WebApp?.initDataUnsafe?.rawData;
    const s = io(WS_URL, {
      transports: ['websocket', 'polling'],
      auth: { initData: initDataRaw ?? '' },
      reconnection: true,
      reconnectionAttempts: Infinity,
    });

    s.on('connect', () => {
      s.emit('join_room', { roomId }, (res: any) => {
        if (res.ok) {
          setPlayerId(res.playerId);
          setRoom(res.room);
        } else {
          setError(res.code || 'Не удалось присоединиться');
        }
      });
    });

    // Обновление состояния комнаты от сервера
    s.on('room_state', (r: any) => setRoom(r));

    // Новый игрок присоединился
    s.on('player_joined', (p: any) => {
      setRoom((prev: any) => ({ ...prev, players: [...(prev?.players || []), p] }));
      vibrate();
    });

    // Игрок отключился
    s.on('player_left', (pid: string) => {
      setRoom((prev: any) => ({
        ...prev,
        players: (prev?.players || []).map((p: any) => (p.id === pid ? { ...p, isConnected: false } : p)),
      }));
    });

    // Изменение статуса готовности игрока
    s.on('player_ready_changed', ({ playerId: pid, isReady }: any) => {
      setRoom((prev: any) => ({
        ...prev,
        players: (prev?.players || []).map((p: any) =>
          p.id === pid ? { ...p, isReady } : p,
        ),
      }));
    });

    // Игровые события от сервера (выбор игры, запуск матча, состояние игры, конец раунда/игры)
    s.on('server_event', (ev: any) => {
      if (ev.type === 'game_selected') setGameSelected(ev.gameType);
      if (ev.type === 'game_start') {
        // Переход на экран игры — состояние управляется через gameSelected
      }
    });
    s.on('error', (ev: any) => setError(ev.message || 'Ошибка'));

    setSocket(s);

    return () => {
      s.off('connect');
      s.off('room_state');
      s.off('player_joined');
      s.off('player_left');
      s.off('player_ready_changed');
      s.off('server_event');
      s.off('error');
      s.disconnect();
    };
  }, [roomId]);

  /**
   * Отправляет действие на сервер.
   */
  const sendAction = useCallback((action: any, cb?: (res: any) => void) => {
    if (!socket) return;
    socket.emit('room_action', action, cb);
  }, [socket]);

  /** Переключить статус готовности игрока */
  const toggleReady = () => {
    if (!playerId || !me) return;
    sendAction({ type: 'player_ready', playerId });
  };

  /** Администратор выбирает мини-игру */
  const selectGame = (type: GameType) => {
    if (!isAdmin) return;
    sendAction({ type: 'select_game', gameType: type });
  };

  /** Скопировать пригласительную ссылку в буфер обмена */
  const copyInvite = () => {
    const link = makeInviteLink(roomId);
    navigator.clipboard.writeText(link).then(() => {
      vibrate();
      setError('Ссылка скопирована');
      setTimeout(() => setError(''), 1500);
    });
  };

  // Если игра выбрана и статус комнаты 'playing' — рендерим экран соответствующей мини-игры
  if (gameSelected && room?.status === 'playing') {
    if (gameSelected === 'feed_monster') {
      return <FeedMonsterGame room={room} socket={socket} playerId={playerId} />;
    }
    if (gameSelected === 'crocodile') {
      return <CrocodileGame room={room} socket={socket} playerId={playerId} />;
    }
    // По умолчанию — цветовая Reaktion
    return <ColorReactionGame room={room} socket={socket} playerId={playerId} />;
  }

  return (
    <div className="p-4 space-y-4">
      <div className="card p-4">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="text-lg font-bold text-white">{room?.name || 'Комната'}</h2>
            <div className="flex items-center gap-1 text-xs text-slate-400 mt-1">
              <span>{connectedCount}/{room?.maxPlayers}</span>
              <span className="text-xs">игроков</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button onClick={copyInvite}>
              🔗 Пригласить
            </Button>
          </div>
        </div>

        <div className="space-y-2">
          {room?.players.map((p: any) => (
            <PlayerCard key={p.id} player={p} me={p.id === playerId} />
          ))}
        </div>

        {error && <div className="p-2 rounded-xl bg-red-500/10 border border-red-500/30 text-sm text-red-400">{error}</div>}

        {!gameSelected && (
          <div className="pt-4 border-t border-slate-700">
            <h3 className="text-sm font-semibold text-white mb-3">Готовы играть?</h3>
            <Button
              full
              primary
              onClick={toggleReady}
              disabled={me?.isReady}
            >
              {me?.isReady ? '✅ Готов' : '✅ Готов'}
            </Button>

            <div className="mt-4">
              <h4 className="text-xs font-semibold text-slate-400 mb-2">Выбор игры (только админ)</h4>
              <div className="grid grid-cols-2 gap-2">
                {GAMES.map((g) => (
                  <Button
                    key={g.type}
                    onClick={() => selectGame(g.type as GameType)}
                    disabled={!isAdmin || gameSelected !== null}
                    primary={gameSelected === g.type}
                    className="text-xs py-3"
                  >
                    {g.title}
                  </Button>
                ))}
              </div>
              {!isAdmin && (
                <p className="text-xs text-slate-500 mt-2">Ожидайте, пока администратор выберет игру.</p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Экран мини-игры «Цветовая Reaktion».
 * Отображает цвет, который нужно дождаться, и кнопку для нажатия.
 */
interface ColorReactionGameProps {
  room: any;
  socket: Socket | null;
  playerId: string;
}

function ColorReactionGame({ room, socket, playerId }: ColorReactionGameProps) {
  const me = room.players.find((p: any) => p.id === playerId);
  const [state, setState] = useState<any>(null);
  const [roundResult, setRoundResult] = useState<string>('');
  const [myReaction, setMyReaction] = useState<number | null>(null);

  useEffect(() => {
    const s = socket!;
    s.on('game_state', (st: any) => {
      setState(st);
    });
    s.on('round_over', (res: any) => {
      setRoundResult('Раунд окончен');
      setMyReaction(null);
    });
    s.on('game_over', (res: any) => {
      setRoundResult('Игра завершена');
    });

    return () => {
      s.off('game_state');
      s.off('round_over');
      s.off('game_over');
    };
  }, [socket, playerId, me?.color]);

  const handleTap = () => {
    if (!socket) return;
    if (!state || state.status !== 'round') return;
    if (state.currentColor !== me?.color) return;
    vibrate();
    socket.emit('room_action', {
      type: 'game_input',
      gameId: state.gameId,
      payload: { type: 'tap' },
    });
  };

  if (!state) return <div className="text-slate-400">Загрузка игры...</div>;

  const showColor = state.currentColor === me?.color;
  const phase = state.phase || 'waiting';

  return (
    <div className="p-4 space-y-4">
      <div className="card p-4">
        <h3 className="text-lg font-bold text-white mb-1">{GAMES.find((g) => g.type === 'color_reaction')?.title}</h3>
        <div className="text-xs text-slate-400 mb-3">Раунд {state.round}</div>

        <div className="flex items-center justify-center gap-2 mb-6">
          {room.players.map((p: any) => (
            <div key={p.id} className="flex flex-col items-center gap-1">
              <div className="w-6 h-6 rounded-full" style={{ backgroundColor: COLOR_HEX[p.color as keyof typeof COLOR_HEX] }}></div>
              <span className="text-[10px] text-slate-400 truncate w-12">{p.name}</span>
            </div>
          ))}
        </div>

        {phase === 'showing' && (
          <div className="flex items-center justify-center min-h-[200px]">
            <div
              className="w-32 h-32 rounded-full transition-colors duration-300 shadow-2xl border-4 border-white/20"
              style={{
                backgroundColor: showColor ? COLOR_HEX[me.color as keyof typeof COLOR_HEX] : '#1e293b',
              }}
            >
              {showColor ? (
                <div className="text-white text-4xl font-bold animate-pulse">🎯</div>
              ) : (
                <div className="text-slate-600 text-4xl">⏳</div>
              )}
            </div>
          </div>
        )}

        {phase === 'intermission' && (
          <div className="text-center text-slate-400">Пауза между раундами</div>
        )}

        {phase === 'round_over' && (
          <div className="text-center text-green-400 font-semibold">{roundResult}</div>
        )}

        {phase === 'showing' && showColor && (
          <Button
            full
            primary
            onClick={handleTap}
            disabled={myReaction !== null}
            className="text-lg py-4"
          >
            {myReaction !== null ? 'Принято!' : 'НАЖМИТЕ! 🔴'}
          </Button>
        )}

        {!showColor && phase === 'showing' && (
          <div className="text-center text-slate-500 text-sm">Ожидайте свой цвет…</div>
        )}

        {myReaction !== null && (
          <div className="text-center text-brand-400 font-semibold">
            Ваша реакция: {myReaction} мс
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Экран мини-игры «Накорми монстра».
 *
 * Перед монстром по очереди пролетают цветные шарики.
 * Когда шарик цвета игрока достигает рта монстра — игрок нажимает кнопку,
 * чтобы монстр съел шарик. Сервер измеряет время реакции и начисляе очки.
 */
interface FeedMonsterGameProps {
  room: any;
  socket: Socket | null;
  playerId: string;
}

function FeedMonsterGame({ room, socket, playerId }: FeedMonsterGameProps) {
  const me = room.players.find((p: any) => p.id === playerId);
  const [state, setState] = useState<any>(null);
  const [roundResult, setRoundResult] = useState<string>('');
  const [myReaction, setMyReaction] = useState<number | null>(null);

  useEffect(() => {
    const s = socket!;
    s.on('game_state', (st: any) => {
      setState(st);
    });
    s.on('round_over', (res: any) => {
      setRoundResult('Раунд окончен');
      setMyReaction(null);
    });
    s.on('game_over', (res: any) => {
      setRoundResult('Игра завершена');
    });

    return () => {
      s.off('game_state');
      s.off('round_over');
      s.off('game_over');
    };
  }, [socket, playerId, me?.color]);

  const handleTap = () => {
    if (!socket) return;
    if (!state || state.status !== 'round') return;
    // Нажимаем только когда шарик цвета игрока у рта монстра
    if (!state.ballAtMouth) return;
    if (state.currentBall?.color !== me?.color) return;
    vibrate();
    socket.emit('room_action', {
      type: 'game_input',
      gameId: state.gameId,
      payload: { type: 'tap' },
    });
  };

  if (!state) return <div className="text-slate-400">Загрузка игры...</div>;

  const ballColor = state.currentBall?.color;
  const isMyBall = ballColor === me?.color;
  const ballAtMouth = state.ballAtMouth === true;
  const ballTraveling = state.ballTraveling === true;
  const phase = state.phase || 'waiting';

  return (
    <div className="p-4 space-y-4">
      <div className="card p-4">
        <h3 className="text-lg font-bold text-white mb-1">
          {GAMES.find((g) => g.type === 'feed_monster')?.title}
        </h3>
        <div className="text-xs text-slate-400 mb-3">Раунд {state.round}</div>

        {/* Игроки с цветами */}
        <div className="flex items-center justify-center gap-2 mb-6">
          {room.players.map((p: any) => (
            <div key={p.id} className="flex flex-col items-center gap-1">
              <div className="w-6 h-6 rounded-full" style={{ backgroundColor: COLOR_HEX[p.color as keyof typeof COLOR_HEX] }}></div>
              <span className="text-[10px] text-slate-400 truncate w-12">{p.name}</span>
            </div>
          ))}
        </div>

        {/* Монстр и шарик */}
        <div className="relative flex items-center justify-center min-h-[240px]">
          {/* Монстр */}
          <div className="text-6xl">👹</div>

          {/* Шарик */}
          {ballColor && (
            <div
              className="absolute w-12 h-12 rounded-full shadow-xl border-2 border-white transition-all duration-300"
              style={{
                backgroundColor: COLOR_HEX[ballColor as keyof typeof COLOR_HEX],
                top: ballTraveling ? '20%' : ballAtMouth ? '50%' : '20%',
                left: '50%',
                transform: 'translateX(-50%)',
                opacity: ballAtMouth ? 1 : 0.7,
              }}
            >
              {ballAtMouth && <span className="text-[10px] text-white font-bold leading-none">🎯</span>}
            </div>
          )}

          {/* Рот монстра (цель) */}
          <div className="absolute top-[45%] left-1/2 -translate-x-1/2 text-4xl">
            {ballAtMouth ? '😋' : '👄'}
          </div>
        </div>

        {phase === 'intermission' && (
          <div className="text-center text-slate-400">Пауза между раундами</div>
        )}

        {phase === 'round_over' && (
          <div className="text-center text-green-400 font-semibold">{roundResult}</div>
        )}

        {phase === 'showing' && isMyBall && ballAtMouth && (
          <Button
            full
            primary
            onClick={handleTap}
            disabled={myReaction !== null}
            className="text-lg py-4"
          >
            {myReaction !== null ? 'Принято!' : 'НАКОРМИТЬ! 🍖'}
          </Button>
        )}

        {phase === 'showing' && ballTraveling && (
          <div className="text-center text-slate-500 text-sm">Шарик летит к монстру…</div>
        )}

        {phase === 'showing' && !isMyBall && ballAtMouth && (
          <div className="text-center text-slate-500 text-sm">
            Это не ваш цвет — ждите своего шарика
          </div>
        )}

        {phase === 'showing' && !ballColor && (
          <div className="text-center text-slate-500 text-sm">Ожидайте следующий шарик…</div>
        )}

        {myReaction !== null && (
          <div className="text-center text-brand-400 font-semibold">
            Ваша реакция: {myReaction} мс
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Экран мини-игры «Крокодил».
 *
 * Игроки по очереди нажимают на зубы крокодила. Один зуб dangereux —
 * крокодил кусает игрока, который нажал на него. Опасный зуб известен
 * только серверу.
 */
interface CrocodileGameProps {
  room: any;
  socket: Socket | null;
  playerId: string;
}

function CrocodileGame({ room, socket, playerId }: CrocodileGameProps) {
  const me = room.players.find((p: any) => p.id === playerId);
  const [state, setState] = useState<any>(null);
  const [roundResult, setRoundResult] = useState<string>('');
  const [lastMessage, setLastMessage] = useState<string>('');

  useEffect(() => {
    const s = socket!;
    s.on('game_state', (st: any) => {
      setState(st);
      setRoundResult('');
    });
    s.on('game_start', (st: any) => {
      setState(st.state || st);
      setRoundResult('');
      setLastMessage('Новый раунд начат!');
    });
    s.on('round_over', (res: any) => {
      const bitten = res.biten;
      if (bitten === playerId) {
        setRoundResult('Крокодил укусил вас!');
        setLastMessage('Вы попали на опасный зуб 😱');
      } else if (bitten) {
        setRoundResult(`Крокодил укусил игрока`);
        setLastMessage(`Игрок попал на опасный зуб`);
      } else {
        setRoundResult('Раунд окончен');
      }
    });
    s.on('game_over', (res: any) => {
      setRoundResult('Игра завершена');
      setLastMessage('Игра окончена');
    });

    return () => {
      s.off('game_state');
      s.off('game_start');
      s.off('round_over');
      s.off('game_over');
    };
  }, [socket, playerId]);

  if (!state) return <div className="text-slate-400">Загрузка игры...</div>;

  const teeth = state.teeth || [];
  const currentPlayerId = state.currentPlayerId;
  const isMyTurn = currentPlayerId === playerId;
  const phase = state.phase || 'waiting';

  const handleToothPress = (toothIndex: number) => {
    if (!socket) return;
    if (!isMyTurn) return;
    vibrate();
    socket.emit('room_action', {
      type: 'game_input',
      gameId: state.gameId,
      payload: { type: 'tooth_press', toothIndex },
    });
  };

  return (
    <div className="p-4 space-y-4">
      <div className="card p-4">
        <h3 className="text-lg font-bold text-white mb-1">
          {GAMES.find((g) => g.type === 'crocodile')?.title}
        </h3>
        <div className="text-xs text-slate-400 mb-3">Раунд {state.round}</div>

        <div className="mb-4">
          {isMyTurn ? (
            <div className="text-center text-green-400 font-semibold">
              🦷 Ваша очередь — нажмите на зуб!
            </div>
          ) : (
            <div className="text-center text-slate-500 text-sm">
              Очередь другого игрока…
            </div>
          )}
        </div>

        {lastMessage && (
          <div className="text-center text-sm p-2 rounded-xl bg-slate-800/50 border border-slate-700">
            {lastMessage}
          </div>
        )}

        <div className="flex flex-col items-center gap-4">
          <div className="text-5xl">🐊</div>
          <div className="flex gap-1" style={{ justifyContent: 'center' }}>
            {teeth.map((t: any) => (
              <button
                key={t.index}
                onClick={() => handleToothPress(t.index)}
                disabled={!isMyTurn || t.isPressed}
                className={`
                  w-10 h-10 rounded-full border-2 border-white shadow-md flex items-center justify-center
                  ${t.isPressed ? 'bg-slate-600 opacity-50' : 'bg-slate-700 hover:bg-slate-600 transition'}
                  ${isMyTurn && !t.isPressed ? 'ring-2 ring-green-500' : ''}
                `}
              >
                {t.isPressed ? (t.pressedBy === playerId ? '✅' : '❌') : '🦷'}
              </button>
            ))}
          </div>
        </div>

        {phase === 'round_over' && (
          <div className="text-center text-green-400 font-semibold">{roundResult}</div>
        )}

        {phase === 'game_over' && (
          <div className="text-center text-brand-400 font-semibold text-lg">{roundResult}</div>
        )}

        <div className="flex items-center justify-center gap-2 mt-4">
          {room.players.map((p: any) => (
            <div key={p.id} className="flex flex-col items-center gap-1">
              <div className="w-6 h-6 rounded-full" style={{ backgroundColor: COLOR_HEX[p.color as keyof typeof COLOR_HEX] }}></div>
              <span className="text-[10px] text-slate-400 truncate w-12">{p.name}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
