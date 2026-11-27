'use client';

import { GAME_EVENTS, type GameKey, type MatchEndedMessage, type MatchSummary, type MatchViewMessage } from '@tablesync/contracts';
import { useCallback, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { env } from '@/config/env';
import { connectGames, GameError, type GamesSocket, type GamesStatus } from '@/realtime/games-socket';
import { useGuestStore } from '@/stores/guest-store';

const MOVE_ATTEMPTS = 3;

/** The table's games while a guest is on the Play screen: who is playing what, and this guest's own match. */
export function useTableGames() {
  const token = useGuestStore((s) => s.token);
  const guestId = useGuestStore((s) => s.join?.guest.id ?? '');
  const socket = useRef<GamesSocket | null>(null);
  const [status, setStatus] = useState<GamesStatus>('connecting');
  const [lobby, setLobby] = useState<MatchSummary[]>([]);
  const [current, setCurrent] = useState<MatchViewMessage | null>(null);
  const [ended, setEnded] = useState<MatchEndedMessage | null>(null);
  /** The server's clock minus this phone's, so countdowns agree whatever the phone thinks the time is. */
  const [clockOffset, setClockOffset] = useState(0);
  const [busy, setBusy] = useState(false);

  const show = useCallback((message: MatchViewMessage) => {
    setClockOffset(message.serverTime - Date.now());
    // Each view replaces the last one; an older one that arrives late is ignored.
    setCurrent((held) => (held && held.matchId === message.matchId && held.version > message.version ? held : message));
  }, []);

  useEffect(() => {
    if (!token) return;
    const connection = connectGames({
      url: env.socketUrl,
      token,
      onStatus: (next) => {
        setStatus(next);
        if (next !== 'online') return;
        // After a first connection or a dropped one, ask again rather than trust what was missed.
        void connection
          .call<MatchSummary[]>(GAME_EVENTS.LOBBY_LIST)
          .then(async (matches) => {
            setLobby(matches);
            const mine = matches.find((m) => m.players.some((p) => p.id === guestId));
            if (mine) show(await connection.call<MatchViewMessage>(GAME_EVENTS.SYNC, { matchId: mine.id }));
            else setCurrent((held) => (held && (held.match.status === 'LOBBY' || held.match.status === 'PLAYING') ? null : held));
          })
          .catch(() => undefined);
      },
      onLobby: setLobby,
      onView: show,
      onEnded: setEnded,
    });
    socket.current = connection;
    return () => {
      connection.close();
      socket.current = null;
    };
  }, [token, guestId, show]);

  const run = useCallback(async (action: (connection: GamesSocket) => Promise<unknown>) => {
    if (!socket.current) return;
    setBusy(true);
    try {
      await action(socket.current);
    } catch (err) {
      toast.error(err instanceof GameError ? err.message : 'That did not work. Try again.');
    } finally {
      setBusy(false);
    }
  }, []);

  return {
    status,
    guestId,
    lobby,
    current,
    /** Set once the current match is over. */
    ended: ended && ended.matchId === current?.matchId ? ended : null,
    clockOffset,
    busy,
    create: (gameKey: GameKey) => run(async (c) => { setEnded(null); show(await c.call<MatchViewMessage>(GAME_EVENTS.CREATE, { gameKey })); }),
    join: (matchId: string) => run(async (c) => { setEnded(null); show(await c.call<MatchViewMessage>(GAME_EVENTS.JOIN, { matchId })); }),
    start: (matchId: string) => run(async (c) => show(await c.call<MatchViewMessage>(GAME_EVENTS.START, { matchId }))),
    leave: (matchId: string) => run(async (c) => { await c.call(GAME_EVENTS.LEAVE, { matchId }); setCurrent(null); }),
    answer: (matchId: string, question: number, choice: number) => {
      const body = { matchId, moveId: crypto.randomUUID(), move: { type: 'answer', question, choice } };
      return run(async (c) => show(await c.call<MatchViewMessage>(GAME_EVENTS.MOVE, body, MOVE_ATTEMPTS)));
    },
    dismiss: () => { setCurrent(null); setEnded(null); },
  };
}
