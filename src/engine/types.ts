import type { CaseT, CatalogsT } from "../../schema/index";

export type Action =
  | { type: "ask"; id: string }
  | { type: "examine"; id: string }
  | { type: "order"; id: string }
  | { type: "hypotheses"; ids: string[] }
  | { type: "finish"; diagnosis: string; therapies: string[] };

export interface OrderRecord {
  id: string;
  /** Spieluhr vor der Aktion. */
  orderedAt: number;
  resultAt: number;
}

export interface LogEntry {
  kind: "ask" | "exam" | "order" | "hypotheses";
  id: string;
  at: number;
}

export interface GameState {
  clock: number;
  asked: string[];
  examined: string[];
  /** In Anforderungsreihenfolge. */
  ordered: OrderRecord[];
  /** Aktuelles (zuletzt abgegebenes) Set, nur zur Anzeige. */
  hypotheses: string[];
  /** Erstes Set: zählt für die Bewertung. null = noch nicht abgegeben. */
  firstHypotheses: string[] | null;
  finished: boolean;
  finalDiagnosis: string | null;
  therapies: string[];
  decisionTime: number | null;
  log: LogEntry[];
}

export interface Ctx {
  case: CaseT;
  catalogs: CatalogsT;
}

export class GameRuleError extends Error {}
