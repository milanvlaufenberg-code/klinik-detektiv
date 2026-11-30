import type { CaseT, CatalogsT } from "../../schema/index";

export interface CaseIndexEntry { id: string; title: string; setting: "notaufnahme" | "praxis"; difficulty: number; status: "draft" | "in_review" | "reviewed" }

const base = import.meta.env.BASE_URL;
const get = async <T,>(p: string): Promise<T> => {
  const r = await fetch(`${base}data/${p}`);
  if (!r.ok) throw new Error(`Daten nicht ladbar: ${p} (${r.status})`);
  return r.json() as Promise<T>;
};
export const loadIndex = () => get<CaseIndexEntry[]>("index.json");
export const loadCatalogs = () => get<CatalogsT>("catalogs.json");
export const loadCase = (id: string) => get<CaseT>(`cases/${id}.json`);
