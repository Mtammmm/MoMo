// Client state (spec 9): in-memory store seeded on boot, persisted to localStorage per browser.
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { ChatMsg, Outing, UserId } from '@/domain/types';
import { FUND_ID } from '@/domain/split';
import { buildSeed, type SeedState } from '@/mocks/seed';

interface Actions {
  reset: () => void;
  setCurrentUser: (id: UserId) => void;
}

export type KeoState = SeedState & Actions;

export const useKeo = create<KeoState>()(
  persist(
    (set) => ({
      ...buildSeed(),
      reset: () => set(buildSeed()),
      setCurrentUser: (id) => set({ currentUserId: id }),
    }),
    {
      name: 'lenkeo-demo-v1',
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
      partialize: ({ reset: _reset, setCurrentUser: _set, ...data }) => data,
    },
  ),
);

const get = () => useKeo.getState();

export function patchOuting(id: string, patch: Partial<Outing> | ((o: Outing) => Partial<Outing>)) {
  useKeo.setState((s) => {
    const o = s.outings[id];
    if (!o) return {};
    const p = typeof patch === 'function' ? patch(o) : patch;
    return { outings: { ...s.outings, [id]: { ...o, ...p } } };
  });
}

export function pushChat(oid: string, m: ChatMsg) {
  useKeo.setState((s) => ({ chats: { ...s.chats, [oid]: [...(s.chats[oid] ?? []), m] } }));
}

export function updateChat(oid: string, mid: string, patch: Partial<ChatMsg>) {
  useKeo.setState((s) => ({
    chats: { ...s.chats, [oid]: (s.chats[oid] ?? []).map((m) => (m.id === mid ? { ...m, ...patch } : m)) },
  }));
}

export function removeChat(oid: string, mid: string) {
  useKeo.setState((s) => ({ chats: { ...s.chats, [oid]: (s.chats[oid] ?? []).filter((m) => m.id !== mid) } }));
}

/** After a reload, drop half-finished agent turns that were saved mid-stream. */
export function clearStreaming() {
  useKeo.setState((s) => ({
    chats: Object.fromEntries(
      Object.entries(s.chats).map(([k, list]) => [
        k,
        list
          .filter((m) => !(m.role === 'system' && m.text.endsWith('…')))
          .filter((m) => !(m.streaming && !m.text))
          .map((m) => (m.streaming ? { ...m, streaming: false } : m)),
      ]),
    ),
  }));
}

export function nameOf(id: UserId): string {
  if (id === FUND_ID) return 'Quỹ nhóm';
  return get().users[id]?.name ?? 'Ai đó';
}
