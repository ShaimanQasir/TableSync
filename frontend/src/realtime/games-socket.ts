/**
 * The table games connection. Framework-free, so a mobile app can reuse it. Socket.IO delivers each message at most once,
 * so a send that gets no answer is repeated; moves carry a `moveId`, which makes repeating them safe.
 */
import {
  ERROR_CODES, GAME_EVENTS, GAMES_NAMESPACE, GAMES_OUTDATED, GAMES_PROTOCOL,
  type ApiResponse, type MatchEndedMessage, type MatchSummary, type MatchViewMessage,
} from '@tablesync/contracts';
import { io } from 'socket.io-client';

const ACK_TIMEOUT_MS = 5000;
const RETRY_HANDSHAKE_MS = 5000;

export type GamesStatus = 'connecting' | 'online' | 'offline' | 'outdated' | 'refused';

export class GameError extends Error {
  constructor(message: string, readonly code?: string) {
    super(message);
  }
}

export interface GamesSocket {
  call<T>(event: string, body?: unknown, attempts?: number): Promise<T>;
  close(): void;
}

export function connectGames(options: {
  url: string;
  token: string;
  onStatus: (status: GamesStatus) => void;
  onLobby: (matches: MatchSummary[]) => void;
  onView: (message: MatchViewMessage) => void;
  onEnded: (message: MatchEndedMessage) => void;
}): GamesSocket {
  const socket = io(`${options.url}${GAMES_NAMESPACE}`, { auth: { token: options.token, protocol: GAMES_PROTOCOL }, transports: ['websocket'] });
  let retry: ReturnType<typeof setTimeout> | undefined;

  socket.on('connect', () => options.onStatus('online'));
  // The server disconnects a socket only when the table is closed; every other drop reconnects by itself.
  socket.on('disconnect', (reason) => options.onStatus(reason === 'io server disconnect' ? 'refused' : 'offline'));
  socket.on('connect_error', (error) => {
    if (error.message === GAMES_OUTDATED) return options.onStatus('outdated');
    if (error.message === ERROR_CODES.UNAUTHENTICATED) return options.onStatus('refused');
    options.onStatus('offline');
    // Socket.IO does not retry when the server itself said no, as it does when games are briefly unavailable.
    if (!socket.active) retry = setTimeout(() => socket.connect(), RETRY_HANDSHAKE_MS);
  });
  socket.on(GAME_EVENTS.LOBBY_UPDATED, options.onLobby);
  socket.on(GAME_EVENTS.VIEW, options.onView);
  socket.on(GAME_EVENTS.ENDED, options.onEnded);

  return {
    async call<T>(event: string, body: unknown = {}, attempts = 1): Promise<T> {
      for (let attempt = 1; ; attempt++) {
        let reply: ApiResponse;
        try {
          reply = (await socket.timeout(ACK_TIMEOUT_MS).emitWithAck(event, body)) as ApiResponse;
        } catch {
          if (attempt < attempts) continue;
          throw new GameError('No answer from the restaurant. Check your connection.');
        }
        if (reply.success) return reply.data as T;
        throw new GameError(reply.message, (reply.data as { code?: string } | undefined)?.code);
      }
    },
    close() {
      clearTimeout(retry);
      socket.disconnect();
    },
  };
}
