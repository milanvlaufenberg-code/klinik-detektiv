import { CONFIG } from "./config";
import type { Ctx, GameState } from "./types";
import { diagnosticItem } from "./resolve";

export function resultDelay(ctx: Ctx, id: string): number {
  const d = diagnosticItem(ctx, id);
  if (!d) return 0;
  return d.resultDelayBySetting?.[ctx.case.meta.setting] ?? d.resultDelayMin;
}

/** §3: max(Spieluhr, späteste Ergebniszeit aller angeforderten Diagnostik). */
export function computeDecisionTime(state: Pick<GameState, "clock" | "ordered">): number {
  return Math.max(state.clock, ...state.ordered.map((o) => o.resultAt));
}

export const hypothesisCost = CONFIG.hypothesisMin;
