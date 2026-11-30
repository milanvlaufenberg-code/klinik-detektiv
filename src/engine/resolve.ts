/** Auflösung: Fall-Override vs. Katalog-Default (SPEC §2) und Level-Abwertung (§4.7). Rein, ohne Zustand außer Parametern. */
import type { CaseT, LevelT } from "../../schema/index";
import type { Ctx, GameState } from "./types";

type Applies = { sex?: "m" | "w"; minAge?: number; maxAge?: number } | undefined;

export function appliesToPatient(a: Applies, p: CaseT["patient"]): boolean {
  if (!a) return true;
  if (a.sex && a.sex !== p.sex) return false;
  if (a.minAge !== undefined && p.age < a.minAge) return false;
  if (a.maxAge !== undefined && p.age > a.maxAge) return false;
  return true;
}

const find = <T extends { id: string }>(list: T[], id: string) => list.find((i) => i.id === id);

export const anamnesisItem = (ctx: Ctx, id: string) => find(ctx.catalogs.anamnesis, id);
export const examItem = (ctx: Ctx, id: string) => find(ctx.catalogs.exam, id);
export const diagnosticItem = (ctx: Ctx, id: string) => find(ctx.catalogs.diagnostics, id);
export const therapyItem = (ctx: Ctx, id: string) => find(ctx.catalogs.therapies, id);
export const diagnosisItem = (ctx: Ctx, id: string) => find(ctx.catalogs.diagnoses, id);

export function isVisible(ctx: Ctx, id: string): boolean {
  const item = anamnesisItem(ctx, id) ?? examItem(ctx, id) ?? diagnosticItem(ctx, id);
  return !!item && appliesToPatient(item.appliesTo, ctx.case.patient);
}

export function answerFor(ctx: Ctx, id: string) {
  const e = ctx.case.anamnesis[id];
  return {
    text: e?.answer ?? anamnesisItem(ctx, id)?.defaultAnswer ?? "",
    relevance: e?.relevance ?? ("neutral" as const),
    explanation: e?.explanation,
    source: e?.source,
  };
}

export function findingFor(ctx: Ctx, id: string) {
  const e = ctx.case.exam[id];
  return {
    text: e?.finding ?? examItem(ctx, id)?.defaultFinding ?? "",
    relevance: e?.relevance ?? ("neutral" as const),
    explanation: e?.explanation,
    source: e?.source,
  };
}

export interface ResolvedDiagnostic {
  level: LevelT;
  result: string;
  explanation?: string;
  deadlineMin?: number;
  requires: string[];
  source?: string;
  isDefault: boolean;
}

export function diagnosticFor(ctx: Ctx, id: string): ResolvedDiagnostic {
  const e = ctx.case.diagnostics[id];
  const cat = diagnosticItem(ctx, id);
  if (!e) {
    return {
      level: "unnecessary",
      result: cat?.defaultResult ?? "",
      explanation: "In dieser Konstellation ohne Indikation.",
      requires: [],
      isDefault: true,
    };
  }
  return {
    level: e.level,
    result: e.result ?? cat?.defaultResult ?? "",
    explanation: e.explanation,
    deadlineMin: e.deadlineMin,
    requires: e.requires ?? [],
    source: e.source,
    isDefault: false,
  };
}

export function therapyFor(ctx: Ctx, id: string) {
  const e = ctx.case.solution.therapy[id];
  return {
    level: e?.level ?? ("unnecessary" as LevelT),
    explanation: e?.explanation ?? "In dieser Situation nicht angezeigt.",
    source: e?.source,
    isDefault: !e,
  };
}

const DOWNGRADE: Record<LevelT, LevelT> = {
  essential: "indicated",
  indicated: "acceptable",
  acceptable: "unnecessary",
  unnecessary: "unnecessary",
  harmful: "harmful",
};
export const downgrade = (l: LevelT): LevelT => DOWNGRADE[l];

/** Waren alle Voraussetzungen vor dieser Anforderung angefordert? */
export function requiresMet(state: Pick<GameState, "ordered">, id: string, requires: string[]): boolean {
  const idx = state.ordered.findIndex((o) => o.id === id);
  const before = new Set((idx < 0 ? state.ordered : state.ordered.slice(0, idx)).map((o) => o.id));
  return requires.every((r) => before.has(r));
}

/** Effektives Level einer angeforderten Diagnostik inkl. requires-Abwertung (§4.7). */
export function effectiveDiagnosticLevel(ctx: Ctx, state: Pick<GameState, "ordered">, id: string) {
  const d = diagnosticFor(ctx, id);
  const met = requiresMet(state, id, d.requires);
  return { level: met ? d.level : downgrade(d.level), downgraded: !met, resolved: d };
}
