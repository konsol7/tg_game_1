/**
 * Корневой компонент приложения.
 * Осуществляет маршрутизацию между экраном лобби (создание комнаты)
 * и экраном комнаты (ожидание игроков и мини-игра).
 */

import { useState } from 'react';
import { LobbyPage } from '@/pages/LobbyPage';
import { RoomPage } from '@/pages/RoomPage';

export default function App() {
  const [view, setView] = useState<'lobby' | 'room'>('lobby');
  const [roomId, setRoomId] = useState<string | null>(null);

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      {view === 'lobby' ? (
        <LobbyPage onRoomCreated={(id) => {
          setRoomId(id);
          setView('room');
        }} />
      ) : (
        <RoomPage roomId={roomId!} onLeave={() => {
          setView('lobby');
          setRoomId(null);
        }} />
      )}
    </div>
  );
}
