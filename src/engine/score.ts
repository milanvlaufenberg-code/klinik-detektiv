/** SPEC §4/§5: Bewertung als pure Function. */
import { CONFIG } from "./config";
import { playGolden } from "./golden";
import {
  diagnosisItem, diagnosticItem, effectiveDiagnosticLevel, requiresMet,
  therapyFor, therapyItem, anamnesisItem, examItem, answerFor, findingFor,
} from "./resolve";
import { computeDecisionTime } from "./time";
import type { LevelT } from "../../schema/index";
import type { Ctx, GameState } from "./types";

export interface ActionReview {
  kind: "diagnostik" | "therapie";
  id: string;
  name: string;
  level: LevelT;
  baseLevel: LevelT;
  explanation?: string;
  source?: string;
  note?: string;
}
export interface Missed {
  kind: "diagnostik" | "therapie" | "anamnese" | "untersuchung";
  label: string;
  explanation?: string;
  source?: string;
}
export interface Cap { kind: "critical" | "harmful"; limit: number; reason: string }
export interface DDReview {
  id: string; name: string; mustConsider: boolean; considered: boolean;
  via: "hypothese" | "abgrenzung" | null; ruledOutBy: string[];
}
export interface ModelTherapyItem {
  id: string; name: string; category: string; level: LevelT; explanation?: string; source?: string; chosen: boolean;
}
export interface ModelSolution {
  diagnosis: string;
  accepted: string[];
  /** "Eins davon"-Gruppen (z. B. Heparin ODER DOAK). */
  groups: { label: string; explanation: string; source?: string; options: ModelTherapyItem[] }[];
  essential: ModelTherapyItem[];
  indicated: ModelTherapyItem[];
  acceptable: ModelTherapyItem[];
  /** Im Fall ausdrücklich als unnötig oder schädlich bewertet. */
  avoid: ModelTherapyItem[];
}

export interface Report {
  total: number;
  rawTotal: number;
  label: string;
  caps: Cap[];
  dims: { anamnese: number; diagnose: number; kritisch: number; therapie: number; effizienz: number };
  malus: number;
  finalDiagnosisFactor: number;
  actions: ActionReview[];
  missed: Missed[];
  dd: DDReview[];
  shotgun: {
    ordered: number; referenceOrdered: number;
    cost: number; refCost: number; time: number; refTime: number; radiation: number; refRadiation: number;
    radiationMonths: number;
  };
  referencePath: string[];
  modelSolution: ModelSolution;
  debrief: string;
}

const clamp = (n: number, lo = 0, hi = 100) => Math.min(hi, Math.max(lo, n));
const pct = (done: number, all: number) => (all === 0 ? 100 : (100 * done) / all);

export interface Reference { cost: number; time: number; radiation: number; ordered: number }

export function referenceOf(ctx: Ctx): Reference {
  const g = playGolden(ctx);
  return {
    cost: g.ordered.reduce((n, o) => n + (diagnosticItem(ctx, o.id)?.costEur ?? 0), 0),
    radiation: g.ordered.reduce((n, o) => n + (diagnosticItem(ctx, o.id)?.radiationMSv ?? 0), 0),
    time: g.decisionTime ?? computeDecisionTime(g),
    ordered: g.ordered.length,
  };
}

export function ratioScore(actual: number, reference: number, floor: number): number {
  const { fullAtRatio, zeroAtRatio } = CONFIG.effizienz;
  const ratio = actual / Math.max(reference, floor);
  if (ratio <= fullAtRatio) return 100;
  if (ratio >= zeroAtRatio) return 0;
  return (100 * (zeroAtRatio - ratio)) / (zeroAtRatio - fullAtRatio);
}

export function score(state: GameState, ctx: Ctx, reference: Reference = referenceOf(ctx)): Report {
  const c = ctx.case;
  const sol = c.solution;
  const orderedIds = state.ordered.map((o) => o.id);
  const orderedAt = new Map(state.ordered.map((o) => [o.id, o.orderedAt]));
  const done = new Set([...state.asked, ...state.examined, ...orderedIds]);
  const missed: Missed[] = [];
  const caps: Cap[] = [];
  let criticalErrors = 0;

  // ---- 4.1 Anamnese & Untersuchung
  // Was schon in der Akte steht (inRecord), muss nicht erfragt werden und zählt weder als Pflicht noch als "verpasst".
  const keyA = Object.entries(c.anamnesis).filter(([, e]) => e.relevance === "key" && !e.inRecord);
  const keyU = Object.entries(c.exam).filter(([, e]) => e.relevance === "key" && !e.inRecord);
  const keyDone = keyA.filter(([id]) => state.asked.includes(id)).length + keyU.filter(([id]) => state.examined.includes(id)).length;
  const A = pct(keyDone, keyA.length + keyU.length);
  for (const [id] of keyA) if (!state.asked.includes(id)) {
    const a = answerFor(ctx, id);
    missed.push({ kind: "anamnese", label: anamnesisItem(ctx, id)?.text ?? id, explanation: a.explanation ?? a.text, source: a.source });
  }
  for (const [id] of keyU) if (!state.examined.includes(id)) {
    const f = findingFor(ctx, id);
    missed.push({ kind: "untersuchung", label: examItem(ctx, id)?.text ?? id, explanation: f.explanation ?? f.text, source: f.source });
  }

  // ---- 4.2 Diagnose & DD
  const first = state.firstHypotheses ?? [];
  const factor =
    state.finalDiagnosis === sol.diagnosis ? 1 : state.finalDiagnosis ? (sol.acceptedDiagnoses[state.finalDiagnosis] ?? 0) : 0;
  const dd: DDReview[] = sol.differentials.map((d) => {
    const inHyp = first.includes(d.id);
    const ruled = d.ruledOutBy.some((a) => done.has(a));
    return {
      id: d.id, name: diagnosisItem(ctx, d.id)?.name ?? d.id, mustConsider: d.mustConsider,
      considered: inHyp || ruled, via: inHyp ? "hypothese" : ruled ? "abgrenzung" : null, ruledOutBy: d.ruledOutBy,
    };
  });
  const must = dd.filter((d) => d.mustConsider);
  const ddCov = must.length === 0 ? 1 : must.filter((d) => d.considered).length / must.length;
  let D = 100 * (CONFIG.diagnose.finalShare * factor + CONFIG.diagnose.ddShare * ddCov);
  if (first.includes(sol.diagnosis)) D = Math.min(100, D + CONFIG.diagnose.firstHypothesisBonus);

  // ---- 4.3 Kritische Maßnahmen (Diagnostik)
  const diagGroupMembers = new Set(c.diagnosticGroups.flatMap((g) => g.anyOf));
  const essentialDiag = Object.entries(c.diagnostics).filter(([id, e]) => e.level === "essential" && !diagGroupMembers.has(id));
  let kSum = 0;
  let kUnits = 0;
  for (const [id, e] of essentialDiag) {
    kUnits++;
    const at = orderedAt.get(id);
    if (at === undefined) {
      criticalErrors++;
      missed.push({ kind: "diagnostik", label: diagnosticItem(ctx, id)?.name ?? id, explanation: e.explanation, source: e.source });
    } else {
      const inTime = e.deadlineMin === undefined || at <= e.deadlineMin;
      kSum += inTime && requiresMet(state, id, e.requires ?? []) ? 1 : CONFIG.kritisch.late;
    }
  }
  for (const g of c.diagnosticGroups) {
    kUnits++;
    const times = g.anyOf.map((m) => orderedAt.get(m)).filter((t): t is number => t !== undefined);
    if (times.length === 0) {
      criticalErrors++;
      missed.push({ kind: "diagnostik", label: g.label, explanation: g.explanation, source: g.source });
    } else {
      kSum += g.deadlineMin === undefined || Math.min(...times) <= g.deadlineMin ? 1 : CONFIG.kritisch.late;
    }
  }
  const K = kUnits === 0 ? 100 : (100 * kSum) / kUnits;

  // ---- 4.4 Therapie
  const chosen = new Set(state.therapies);
  const thGroupMembers = new Set(sol.therapyGroups.flatMap((g) => g.anyOf));
  const essentialTh = Object.entries(sol.therapy).filter(([id, e]) => e.level === "essential" && !thGroupMembers.has(id));
  let tDone = 0;
  const tUnits = essentialTh.length + sol.therapyGroups.length;
  for (const [id, e] of essentialTh) {
    if (chosen.has(id)) tDone++;
    else {
      criticalErrors++;
      missed.push({ kind: "therapie", label: therapyItem(ctx, id)?.name ?? id, explanation: e.explanation, source: e.source });
    }
  }
  for (const g of sol.therapyGroups) {
    if (g.anyOf.some((m) => chosen.has(m))) tDone++;
    else {
      criticalErrors++;
      missed.push({ kind: "therapie", label: g.label, explanation: g.explanation, source: g.source });
    }
  }
  const indicatedTh = Object.entries(sol.therapy).filter(([id, e]) => e.level === "indicated" && !thGroupMembers.has(id));
  const indicatedDone = indicatedTh.filter(([id]) => chosen.has(id)).length;
  const nUnnecTh = state.therapies.filter((id) => therapyFor(ctx, id).level === "unnecessary").length;
  for (const [id, e] of indicatedTh) if (!chosen.has(id)) {
    missed.push({ kind: "therapie", label: therapyItem(ctx, id)?.name ?? id, explanation: e.explanation, source: e.source });
  }
  const T = clamp(
    100 * (CONFIG.therapie.requiredShare * (tUnits === 0 ? 1 : tDone / tUnits) +
      CONFIG.therapie.indicatedShare * (indicatedTh.length === 0 ? 1 : indicatedDone / indicatedTh.length)) -
      CONFIG.therapie.unnecessaryPenalty * nUnnecTh,
  );

  // ---- Ampel-Liste, harmful, Schrotschuss
  const actions: ActionReview[] = [];
  let harmful = 0;
  let nUnnecDiag = 0;
  for (const id of orderedIds) {
    const { level, downgraded, resolved } = effectiveDiagnosticLevel(ctx, state, id);
    if (level === "harmful") harmful++;
    if (level === "unnecessary") nUnnecDiag++;
    const lateNote =
      resolved.deadlineMin !== undefined && (orderedAt.get(id) ?? 0) > resolved.deadlineMin
        ? `Zu spät: Frist war Minute ${resolved.deadlineMin}, angefordert in Minute ${orderedAt.get(id)}.` : undefined;
    const reqNote = downgraded
      ? `Abgewertet: Voraussetzung (${resolved.requires.map((r) => diagnosticItem(ctx, r)?.name ?? r).join(", ")}) war noch nicht angefordert.` : undefined;
    actions.push({
      kind: "diagnostik", id, name: diagnosticItem(ctx, id)?.name ?? id, level, baseLevel: resolved.level,
      explanation: resolved.explanation, source: resolved.source, note: [reqNote, lateNote].filter(Boolean).join(" ") || undefined,
    });
  }
  for (const id of state.therapies) {
    const t = therapyFor(ctx, id);
    if (t.level === "harmful") harmful++;
    actions.push({ kind: "therapie", id, name: therapyItem(ctx, id)?.name ?? id, level: t.level, baseLevel: t.level, explanation: t.explanation, source: t.source });
  }
  const chosenSet = new Set(state.therapies);
  const item = (id: string): ModelTherapyItem => {
    const t = therapyFor(ctx, id);
    return { id, name: therapyItem(ctx, id)?.name ?? id, category: therapyItem(ctx, id)?.category ?? "", level: t.level, explanation: t.explanation, source: t.source, chosen: chosenSet.has(id) };
  };
  const loose = Object.keys(sol.therapy).filter((id) => !thGroupMembers.has(id)).map(item);
  const modelSolution: ModelSolution = {
    diagnosis: sol.diagnosis,
    accepted: Object.keys(sol.acceptedDiagnoses),
    groups: sol.therapyGroups.map((g) => ({ label: g.label, explanation: g.explanation, source: g.source, options: g.anyOf.map(item) })),
    essential: loose.filter((t) => t.level === "essential"),
    indicated: loose.filter((t) => t.level === "indicated"),
    acceptable: loose.filter((t) => t.level === "acceptable"),
    avoid: loose.filter((t) => t.level === "unnecessary" || t.level === "harmful"),
  };
  const malus = Math.min(CONFIG.shotgun.max, CONFIG.shotgun.perItem * nUnnecDiag);

  // ---- 4.5 Effizienz
  const cost = orderedIds.reduce((n, id) => n + (diagnosticItem(ctx, id)?.costEur ?? 0), 0);
  const radiation = orderedIds.reduce((n, id) => n + (diagnosticItem(ctx, id)?.radiationMSv ?? 0), 0);
  const time = state.decisionTime ?? computeDecisionTime(state);
  const f = CONFIG.effizienz.floors;
  const eMean = (ratioScore(cost, reference.cost, f.cost) + ratioScore(time, reference.time, f.time) + ratioScore(radiation, reference.radiation, f.radiation)) / 3;
  const overBudget = c.rules.timeBudgetMin !== undefined && state.clock > c.rules.timeBudgetMin;
  // Effizienz gibt es nur für Vollständigkeit: wer effizient ist, weil er Kritisches ausgelassen hat, bekommt sie anteilig nicht.
  const E = clamp(eMean * factor * (K / 100) - (overBudget ? CONFIG.effizienz.budgetPenalty : 0));

  // ---- 4.9 Gesamt + 4.6 Deckel
  const w = CONFIG.weights;
  const raw = w.anamnese * A + w.diagnose * D + w.kritisch * K + w.therapie * T + w.effizienz * E - malus;
  let total = Math.max(0, raw);
  if (criticalErrors > 0) {
    const penalty = CONFIG.caps.criticalPenalty * criticalErrors;
    caps.push({
      kind: "critical", limit: CONFIG.caps.critical,
      reason: `${criticalErrors} kritische Maßnahme${criticalErrors > 1 ? "n fehlen" : " fehlt"} (Diagnostik oder Therapie): −${penalty} Punkte, höchstens ${CONFIG.caps.critical}.`,
    });
    total = Math.min(Math.max(0, total - penalty), CONFIG.caps.critical);
  }
  if (harmful > 0) {
    caps.push({ kind: "harmful", limit: CONFIG.caps.harmful, reason: "Mindestens eine schädliche Maßnahme wurde gewählt." });
    total = Math.min(total, CONFIG.caps.harmful);
  }
  total = Math.round(total);

  return {
    total, rawTotal: Math.round(raw),
    label: CONFIG.labels.find((l) => total >= l.min)!.label,
    caps,
    dims: { anamnese: Math.round(A), diagnose: Math.round(D), kritisch: Math.round(K), therapie: Math.round(T), effizienz: Math.round(E) },
    malus, finalDiagnosisFactor: factor, actions, missed, dd,
    shotgun: {
      ordered: orderedIds.length, referenceOrdered: reference.ordered,
      cost, refCost: reference.cost, time, refTime: reference.time, radiation, refRadiation: reference.radiation,
      radiationMonths: (radiation / CONFIG.naturalMSvPerYear) * 12,
    },
    referencePath: sol.referencePath,
    modelSolution,
    debrief: sol.debrief,
  };
}
