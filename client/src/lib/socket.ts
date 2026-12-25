/**
 * WebSocket-клиент (Socket.io).
 *
 * Подключается к серверу с передачей initData в поле auth для
 * аутентификации через Telegram Web App.
 * Поддерживает автоматическое переподключение при разрыве связи.
 */

import { io, type Socket } from 'socket.io-client';
import { getInitDataRaw } from './telegram';

let socket: Socket | null = null;

export function connectSocket(url: string): Socket {
  if (socket) return socket;

  const initData = getInitDataRaw();

  socket = io(url, {
    transports: ['websocket', 'polling'],
    auth: {
      initData,
    },
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
    timeout: 20000,
  });

  socket.on('connect', () => {
    // eslint-disable-next-line no-console
    console.log('[ws] connected', socket!.id);
  });

  socket.on('disconnect', (reason) => {
    // eslint-disable-next-line no-console
    console.log('[ws] disconnected', reason);
  });

  socket.on('connect_error', (err) => {
    // eslint-disable-next-line no-console
    console.error('[ws] connect_error', err.message);
  });

  return socket;
}

export function getSocket(): Socket | null {
  return socket;
}

export function disconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}
