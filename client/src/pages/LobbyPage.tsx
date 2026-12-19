import { useState } from 'react';
import { API_BASE } from '@/lib/config';
import { useTelegram } from '@/hooks/useTelegram';
import { Button } from '@/components/ui/Button';
import { CreateRoomForm } from '@/components/lobby/CreateRoomForm';

export function LobbyPage({ onRoomCreated }: { onRoomCreated: (roomId: string) => void }) {
  const { user } = useTelegram();
  const [name, setName] = useState('Моя комната');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setCreating(true);
    try {
      const initDataRaw = (window as any).Telegram?.WebApp?.initDataUnsafe?.rawData;
      const res = await fetch(`${API_BASE}/api/rooms`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(initDataRaw ? { 'X-Telegram-Init-Data': initDataRaw } : {}),
        },
        body: JSON.stringify({ name }),
      });
      if (!res.ok) throw new Error('Не удалось создать комнату');
      const data = await res.json();
      onRoomCreated(data.roomId);
    } catch (err: any) {
      setError(err.message || 'Ошибка создания комнаты');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="card p-5 w-full max-w-md mx-auto">
      <div className="mb-6">
        <h1 className="text-xl font-bold text-white">tg_game</h1>
        <p className="text-sm text-slate-400">Создайте комнату и пригласите друзей (2–4 игрока)</p>
      </div>
      <CreateRoomForm onCreate={onRoomCreated} />
      {error && <div className="mt-3 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-sm text-red-400">{error}</div>}
      <div className="mt-4 text-xs text-slate-500">
        Пользователь: {user?.first_name || '—'}
      </div>
    </div>
  );
}
