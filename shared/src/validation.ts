import { z } from 'zod';

// Типы (TelegramUser, PlayerColor, RoomStatus, GameType) определены в ./types.
// Здесь только схемы валидации, имена которых не пересекаются с типами.

export const TelegramUserSchema = z.object({
  id: z.number(),
  first_name: z.string(),
  last_name: z.string().optional(),
  username: z.string().optional(),
  photo_url: z.string().url().optional(),
  language_code: z.string().optional(),
  is_premium: z.boolean().optional(),
});

export const PlayerColorSchema = z.enum(['red', 'blue', 'green', 'yellow']);

export const RoomStatusSchema = z.enum(['waiting', 'playing', 'finished']);

export const GameTypeSchema = z.enum(['color_reaction', 'feed_monster', 'crocodile']);

export const CreateRoomSchema = z.object({
  name: z.string().min(1).max(64),
});

export const JoinRoomSchema = z.object({
  roomId: z.string().uuid(),
  initData: z.string(),
});

export const GameActionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('player_ready'), playerId: z.string() }),
  z.object({
    type: z.literal('select_game'),
    gameType: GameTypeSchema,
  }),
  z.object({
    type: z.literal('game_input'),
    gameId: z.string(),
    payload: z.unknown(),
  }),
  z.object({ type: z.literal('rejoin'), playerId: z.string() }),
]);
