import { SOCKET_EVENTS, SOCKET_NAMESPACE } from '@tablesync/contracts';
import { io } from 'socket.io-client';

const WATCHED_EVENTS = Object.values(SOCKET_EVENTS).filter((name) => name !== SOCKET_EVENTS.CONNECTED);

/**
 * Opens the realtime connection and reports every business event name. The server decides which rooms this token may join,
 * so a guest only hears their own table and a waiter only their restaurant. Framework-free: a mobile app can reuse it.
 * `onReconnect` fires after a dropped connection comes back, because events sent meanwhile were missed.
 */
export function connectRealtime(options: { url: string; token: string; onEvent: (event: string) => void; onReconnect: () => void }): () => void {
  const socket = io(`${options.url}${SOCKET_NAMESPACE}`, { auth: { token: options.token }, transports: ['websocket'] });
  let connectedBefore = false;
  socket.on('connect', () => {
    if (connectedBefore) options.onReconnect();
    connectedBefore = true;
  });
  for (const name of WATCHED_EVENTS) socket.on(name, () => options.onEvent(name));
  return () => {
    socket.disconnect();
  };
}
