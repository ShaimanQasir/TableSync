import type { QuizState } from '@tablesync/games';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/** A solo game, saved on the phone so that it survives a reload or a locked screen. Its score is never sent anywhere. */
interface GameState {
  solo: { guestId: string; state: QuizState } | null;
  save: (guestId: string, state: QuizState) => void;
  clear: () => void;
}

export const useGameStore = create<GameState>()(
  persist(
    (set) => ({
      solo: null,
      save: (guestId, state) => set({ solo: { guestId, state } }),
      clear: () => set({ solo: null }),
    }),
    { name: 'tablesync-games', storage: createJSONStorage(() => localStorage) },
  ),
);
