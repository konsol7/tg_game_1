/**
 * WebSocket-сервер (Socket.io).
 *
 * Отвечает за:
 *   - подключение игроков в комнаты по уникальному ID,
 *   - синхронизацию состояния комнаты и игры между участниками,
 *   - авторитетный игровой цикл (tick) — только сервер определяет результаты,
 *   - переподключение после разрыва соединения.
 */

import { Server as IOServer, Socket } from 'socket.io';
import type {
  RoomId,
  PlayerId,
  GameType,
  GameRoomState,
  ServerEvent,
  Player,
} from '@tg_game/shared';
import { roomManager, type RoomView } from './rooms';
import {
  ColorReactionModule,
  FeedMonsterModule,
  CrocodileModule,
} from './games';
import { verifyInitData } from './auth';
import { GameActionSchema } from '@tg_game/shared';

const TICK_INTERVAL_MS = 50;

// Реестр игровых модулей. Новая мини-игра регистрируется здесь —
// достаточно добавить одну строку, ядро сервера не меняется.
const GAME_MODULES: Record<GameType, any> = {
  color_reaction: new ColorReactionModule(),
  feed_monster: new FeedMonsterModule(),
  crocodile: new CrocodileModule(),
};

// Активные игровые сессии (серверное состояние, не уходит клиенту "как есть")
interface ActiveGame {
  module: any;
  state: GameRoomState;
  lastTick: number;
}
const activeGames = new Map<RoomId, ActiveGame>();

// socket.id -> playerId
const socketToPlayer = new Map<string, PlayerId>();
// playerId -> roomId
const playerToRoom = new Map<PlayerId, RoomId>();

function getGameTypeFromRoom(room: RoomView): GameType | null {
  return null; // тип игры выбирается создателем через select_game
}

export function setupWs(io: IOServer) {
  // ---- авторизация при подключении ----
  io.use((socket, next) => {
    const initData = socket.handshake.auth?.['initData'] as string | undefined;
    const botToken = process.env['BOT_TOKEN'];
    if (!initData || !botToken) {
      return next(new Error('missing_init_data'));
    }
    const result = verifyInitData(initData, botToken);
    if (!result.valid || !result.user) {
      return next(new Error('invalid_init_data'));
    }
    (socket as any).data.user = result.user;
    next();
  });

  io.on('connection', (socket: Socket) => {
    const user = (socket as any).data.user;
    const userId = user.id;

    // Отправляем список существующих комнат (лобби)
    socket.emit('rooms_list', roomManager.listRooms());

    socket.on('join_room', (data: { roomId: RoomId }, cb?: (res: any) => void) => {
      try {
        const playerId = crypto.randomUUID();
        const player: Player = {
          id: playerId,
          userId,
          name: user.first_name || 'Игрок',
          avatar: user.photo_url,
          color: 'red', // временно; менеджер назначит реальный
          isReady: false,
          isConnected: true,
          isAdmin: false,
          joinedAt: Date.now(),
        };

        const { room, added } = roomManager.joinRoom({
          roomId: data.roomId,
          player: {
            userId,
            name: player.name,
            avatar: player.avatar,
          },
        });

        // Перезаписываем цвет и флаг администратора от менеджера
        const me = room.players.find((p) => p.id === playerId);
        if (!me) {
          // пользователь уже был в комнате (повторный вход)
          const existing = room.players.find((p) => p.userId === userId);
          socketToPlayer.set(socket.id, existing!.id);
          playerToRoom.set(existing!.id, data.roomId);
        } else {
          socketToPlayer.set(socket.id, playerId);
          playerToRoom.set(playerId, data.roomId);
        }

        socket.join(`room:${data.roomId}`);

        cb?.({ ok: true, room, playerId: socketToPlayer.get(socket.id)! });
        io.to(`room:${data.roomId}`).emit('room_state', room as any);
        io.to(`room:${data.roomId}`).emit('player_joined', me ?? room.players.find((p) => p.userId === userId)!);
      } catch (err: any) {
        cb?.({ ok: false, code: err.message || 'join_error' });
        socket.emit('error', { code: err.message || 'join_error', message: 'Не удалось присоединиться к комнате' });
      }
    });

    socket.on('room_action', (data: any, cb?: (res: any) => void) => {
      const playerId = socketToPlayer.get(socket.id);
      if (!playerId) {
        cb?.({ ok: false, code: 'not_in_room' });
        return;
      }

      const roomId = playerToRoom.get(playerId);
      if (!roomId) {
        cb?.({ ok: false, code: 'not_in_room' });
        return;
      }

      const room = roomManager.getRoom(roomId);
      if (!room) {
        cb?.({ ok: false, code: 'room_not_found' });
        return;
      }

      const parse = GameActionSchema.safeParse(data);
      if (!parse.success) {
        cb?.({ ok: false, code: 'invalid_action' });
        return;
      }

      const action = parse.data;
      const events: ServerEvent[] = [];

      switch (action.type) {
        case 'player_ready': {
          if (action.playerId !== playerId) {
            cb?.({ ok: false, code: 'forbidden' });
            return;
          }
          const updated = roomManager.setReady(roomId, playerId, true);
          if (updated) {
            events.push({ type: 'player_ready_changed', playerId, isReady: true });
          }
          break;
        }

        case 'select_game': {
          // только администратор комнаты может выбирать игру
          const me = room.players.find((p) => p.id === playerId);
          if (!me || !me.isAdmin) {
            cb?.({ ok: false, code: 'forbidden' });
            return;
          }
          const { gameType } = action;
          const module = GAME_MODULES[gameType];
          if (!module) {
            cb?.({ ok: false, code: 'unknown_game' });
            return;
          }
          const players: Player[] = room.players.map((p) => ({
            id: p.id,
            userId: p.userId,
            name: p.name,
            avatar: p.avatar,
            color: p.color,
            isReady: p.isReady,
            isConnected: p.isConnected,
            isAdmin: p.isAdmin,
            joinedAt: p.joinedAt,
          }));
          const state = module.createState(players);
          activeGames.set(roomId, { module, state, lastTick: Date.now() });
          roomManager.setStatus(roomId, 'playing');
          roomManager.setCurrentGame(roomId, state.gameId);
          events.push({ type: 'game_selected', gameType, by: playerId });
          events.push({ type: 'game_start', state: module.serializeForClient(state) });
          break;
        }

        case 'game_input': {
          const active = activeGames.get(roomId);
          if (!active) {
            cb?.({ ok: false, code: 'no_active_game' });
            return;
          }
          // gameId должно совпадать с текущей игрой в комнате
          if (action.gameId !== active.state.gameId) {
            cb?.({ ok: false, code: 'stale_game' });
            return;
          }
          const nowMs = Date.now();
          const result = active.module.handleInput(
            active.state,
            playerId,
            action.payload,
            nowMs,
          );
          active.state = result.state;
          events.push(...result.events);
          break;
        }

        case 'rejoin': {
          roomManager.markConnected(roomId, playerId);
          events.push({ type: 'room_state', room: room as any });
          break;
        }
      }

      // Рассылаем события в комнату
      for (const ev of events) {
        io.to(`room:${roomId}`).emit('server_event', ev);
      }

      // После изменения готовности — актуальное состояние комнаты
      if (action.type === 'player_ready') {
        const r = roomManager.getRoom(roomId);
        if (r) io.to(`room:${roomId}`).emit('room_state', r);
      }

      cb?.({ ok: true });
    });

    socket.on('disconnect', () => {
      const playerId = socketToPlayer.get(socket.id);
      if (!playerId) return;
      const roomId = playerToRoom.get(playerId);
      if (!roomId) return;
      roomManager.markDisconnected(roomId, playerId);
      const room = roomManager.getRoom(roomId);
      if (room) {
        io.to(`room:${roomId}`).emit('player_left', playerId);
        io.to(`room:${roomId}`).emit('room_state', room);
      }
      socketToPlayer.delete(socket.id);
      playerToRoom.delete(playerId);
    });
  });

  // ---- серверный игровой цикл (tick) ----
  setInterval(() => {
    const now = Date.now();
    for (const [roomId, active] of activeGames.entries()) {
      const dt = now - active.lastTick;
      active.lastTick = now;
      if (!active.module.tick) continue;

      try {
        const result = active.module.tick(active.state, now, dt);
        active.state = result.state;
        for (const ev of result.events) {
          io.to(`room:${roomId}`).emit('server_event', ev);
        }
        // Если игра завершена — убираем из активных (сохраняем историю можно позже)
        if (active.module.isTerminal(active.state)) {
          activeGames.delete(roomId);
        }
      } catch (err) {
        console.error(`Game tick error in room ${roomId}:`, err);
      }
    }
  }, TICK_INTERVAL_MS);
}
