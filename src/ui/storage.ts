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

export const getListMode = () => read<boolean>("pref:list") === true;
export const setListMode = (on: boolean) => write("pref:list", on);

/** §9.4: nicht verstandene Eingaben lokal sammeln (kein Netzwerk). */
export interface Miss { q: string; caseId: string; at: string }
export const getMisses = () => read<Miss[]>("misses") ?? [];
export function addMiss(caseId: string, q: string) {
  write("misses", [...getMisses(), { q, caseId, at: new Date().toISOString().slice(0, 10) }].slice(-500));
}
