/**
 * Форма создания комнаты.
 * Пользователь вводит название комнаты и нажимает кнопку создания.
 * При успешном создании вызывается callback onCreate с ID комнаты.
 */

import { useState } from 'react';
import { API_BASE } from '@/lib/config';
import { Button } from '@/components/ui/Button';

export function CreateRoomForm({ onCreate }: { onCreate: (name: string) => void }) {
  const [name, setName] = useState('Моя комната');
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!name.trim()) {
      setError('Введите название комнаты');
      return;
    }
    onCreate(name.trim());
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div>
        <label className="block text-xs text-slate-400 mb-1">Название комнаты</label>
        <input
          className="w-full bg-slate-800/50 border border-slate-700 rounded-xl px-4 py-3 text-white focus:ring-2 focus:ring-brand-500 outline-none transition"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={64}
          autoCapitalize="words"
        />
      </div>
      {error && <span className="text-sm text-red-400">{error}</span>}
      <Button full primary onClick={handleSubmit} disabled={!name.trim()}>
        Создать комнату
      </Button>
    </form>
  );
}
