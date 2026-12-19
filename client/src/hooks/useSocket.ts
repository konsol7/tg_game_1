import { useEffect, useState, useCallback } from 'react';
import { connectSocket, getSocket, disconnectSocket } from '@/lib/socket';
import { WS_URL } from '@/lib/config';

export function useSocket() {
  const [socket, setSocket] = useState<any>(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const s = connectSocket(WS_URL);
    setSocket(s);
    setConnected(s.connected);

    s.on('connect', () => setConnected(true));
    s.on('disconnect', () => setConnected(false));

    return () => {
      s.off('connect');
      s.off('disconnect');
      // don't fully disconnect on unmount if we want to keep session; 
      // but for safety leave it connected
    };
  }, []);

  const emit = useCallback((event: string, data: any) => {
    if (socket) socket.emit(event, data);
  }, [socket]);

  return { socket, connected, emit };
}
