/**
 * Карточка игрока в лобби комнаты.
 * Отображает аватар (цветной кружок), имя, цвет игрока, статус готовности
 * и флаг администратора.
 */

import { colorDot } from '@/components/ui/colorDot';
import { cn } from '@/lib/utils';
import { COLOR_NAME_RU } from '@/lib/gameTypes';

interface PlayerCardProps {
  player: {
    id: string;
    name: string;
    color: string;
    isReady: boolean;
    isConnected: boolean;
    isAdmin: boolean;
  };
  me: boolean;
}

export function PlayerCard({ player, me }: PlayerCardProps) {
  return (
    <div className="card flex items-center gap-3">
      <div className="relative">
        {/* Цветной кружок игрока */}
        {colorDot(player.color, 'w-10 h-10')}
        {/* Наложение при отключении игрока */}
        {!player.isConnected && (
          <div className="absolute inset-0 bg-black/40 rounded-full flex items-center justify-center">
            <span className="text-[10px]">📴</span>
          </div>
        )}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-baseline gap-2">
          <span className={`text-sm font-semibold truncate`}>{player.name}</span>
          {player.isAdmin && (
            <span className="text-xs bg-brand-600/20 text-brand-400 px-1.5 py-0.5 rounded">
              админ
            </span>
          )}
        </div>
        <div className="text-xs text-slate-400">
          {COLOR_NAME_RU[player.color as keyof typeof COLOR_NAME_RU] ?? player.color}
        </div>
      </div>
      {/* Индикатор готовности: зелёный = готов, серый = не готов */}
      <div
        className={cn(
          'w-2.5 h-2.5 rounded-full transition-colors',
          player.isReady ? 'bg-neon-green' : 'bg-slate-600',
        )}
      />
    </div>
  );
}
