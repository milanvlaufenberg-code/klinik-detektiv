import type { GameState } from "../engine";

const K = "kd:v1:";
const read = <T,>(k: string): T | null => {
  try { const v = localStorage.getItem(K + k); return v ? (JSON.parse(v) as T) : null; } catch { return null; }
};
const write = (k: string, v: unknown) => { try { localStorage.setItem(K + k, JSON.stringify(v)); } catch { /* voll/privat: ignorieren */ } };

export const getBest = (id: string) => read<number>(`best:${id}`);
export function saveBest(id: string, total: number) {
  const b = getBest(id);
  if (b === null || total > b) write(`best:${id}`, total);
}
export const getSavedGame = (id: string) => read<GameState>(`game:${id}`);
export const saveGame = (id: string, s: GameState) => write(`game:${id}`, s);
export const clearGame = (id: string) => { try { localStorage.removeItem(K + `game:${id}`); } catch { /* egal */ } };
