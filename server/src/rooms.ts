/**
 * Менеджер игровых комнат (в памяти).
 *
 * Комната — источник правды о составе участников и состоянии игры
 * в рамках одного серверного процесса. При масштабировании на
 * несколько инстансов состояние нужно перенести в Redis (Socket.io
 * adapter + pub/sub).
 */

import type {
  RoomId,
  PlayerId,
  PlayerColor,
} from '@tg_game/shared';
import { PLAYER_COLORS } from '@tg_game/shared';

const NEXT_COLOR_INDEX = new Map<RoomId, number>();

export interface RoomPlayerView {
  id: PlayerId;
  userId: number;
  name: string;
  avatar?: string;
  color: PlayerColor;
  isReady: boolean;
  isConnected: boolean;
  isAdmin: boolean;
  joinedAt: number;
}

export interface RoomView {
  id: RoomId;
  name: string;
  ownerId: PlayerId;
  players: RoomPlayerView[];
  maxPlayers: number;
  status: 'waiting' | 'playing' | 'finished';
  currentGameId: string | null;
}

export interface CreateRoomInput {
  ownerId: PlayerId;
  owner: { userId: number; name: string; avatar?: string };
  name: string;
}

export interface JoinRoomInput {
  roomId: RoomId;
  player: { userId: number; name: string; avatar?: string };
}

export class RoomManager {
  private rooms = new Map<RoomId, RoomView>();

  createRoom({ ownerId, owner, name }: CreateRoomInput): RoomView {
    const roomId = crypto.randomUUID();
    const color = PLAYER_COLORS[0] as PlayerColor;
    const room: RoomView = {
      id: roomId,
      name,
      ownerId,
      players: [
        {
          id: ownerId,
          userId: owner.userId,
          name: owner.name,
          avatar: owner.avatar,
          color,
          isReady: false,
          isConnected: true,
          isAdmin: true,
          joinedAt: Date.now(),
        },
      ],
      maxPlayers: 4,
      status: 'waiting',
      currentGameId: null,
    };
    NEXT_COLOR_INDEX.set(roomId, 1);
    this.rooms.set(roomId, room);
    return room;
  }

  getRoom(roomId: RoomId): RoomView | undefined {
    return this.rooms.get(roomId);
  }

  hasRoom(roomId: RoomId): boolean {
    return this.rooms.has(roomId);
  }

  joinRoom({ roomId, player }: JoinRoomInput): { room: RoomView; added: boolean } {
    const room = this.rooms.get(roomId);
    if (!room) {
      throw new Error('room_not_found');
    }
    if (room.status !== 'waiting') {
      throw new Error('room_not_waiting');
    }
    if (room.players.length >= room.maxPlayers) {
      throw new Error('room_full');
    }
    // protection: один пользователь не может быть в комнате дважды
    const existing = room.players.find((p) => p.userId === player.userId);
    if (existing) {
      existing.isConnected = true;
      existing.name = player.name;
      if (player.avatar) existing.avatar = player.avatar;
      return { room, added: false };
    }

    const idx = NEXT_COLOR_INDEX.get(roomId) ?? 0;
    const color = PLAYER_COLORS[idx % PLAYER_COLORS.length] as PlayerColor;
    NEXT_COLOR_INDEX.set(roomId, idx + 1);

    const playerId = crypto.randomUUID();
    room.players.push({
      id: playerId,
      userId: player.userId,
      name: player.name,
      avatar: player.avatar,
      color,
      isReady: false,
      isConnected: true,
      isAdmin: false,
      joinedAt: Date.now(),
    });
    this.rooms.set(roomId, room);
    return { room, added: true };
  }

  leaveRoom(roomId: RoomId, playerId: PlayerId): RoomView | undefined {
    const room = this.rooms.get(roomId);
    if (!room) return undefined;
    room.players = room.players.filter((p) => p.id !== playerId);
    if (room.players.length === 0) {
      this.rooms.delete(roomId);
      NEXT_COLOR_INDEX.delete(roomId);
      return undefined;
    }
    // если ушёл владелец — передаём права первому подключённому
    if (room.ownerId === playerId) {
      const next = room.players.find((p) => p.isConnected);
      if (next) {
        room.ownerId = next.id;
        next.isAdmin = true;
      }
      room.players.forEach((p) => { if (p.id !== next!.id) p.isAdmin = false; });
    }
    this.rooms.set(roomId, room);
    return room;
  }

  markDisconnected(roomId: RoomId, playerId: PlayerId): void {
    const room = this.rooms.get(roomId);
    if (!room) return;
    const p = room.players.find((x) => x.id === playerId);
    if (p) p.isConnected = false;
    this.rooms.set(roomId, room);
  }

  markConnected(roomId: RoomId, playerId: PlayerId): void {
    const room = this.rooms.get(roomId);
    if (!room) return;
    const p = room.players.find((x) => x.id === playerId);
    if (p) p.isConnected = true;
    this.rooms.set(roomId, room);
  }

  setReady(roomId: RoomId, playerId: PlayerId, isReady: boolean): RoomView | undefined {
    const room = this.rooms.get(roomId);
    if (!room) return undefined;
    const p = room.players.find((x) => x.id === playerId);
    if (!p) return undefined;
    p.isReady = isReady;
    this.rooms.set(roomId, room);
    return room;
  }

  setStatus(roomId: RoomId, status: RoomView['status']): RoomView | undefined {
    const room = this.rooms.get(roomId);
    if (!room) return undefined;
    room.status = status;
    this.rooms.set(roomId, room);
    return room;
  }

  setCurrentGame(roomId: RoomId, gameId: string | null): RoomView | undefined {
    const room = this.rooms.get(roomId);
    if (!room) return undefined;
    room.currentGameId = gameId;
    this.rooms.set(roomId, room);
    return room;
  }

  listRooms(): RoomView[] {
    return Array.from(this.rooms.values());
  }
}

export const roomManager = new RoomManager();
