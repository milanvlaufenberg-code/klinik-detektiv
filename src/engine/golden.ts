/** Musterweg-Simulation (SPEC §7.3): Basis für Effizienz-Referenz und Golden-Path-Test. */
import { applyAction, initialState } from "./actions";
import { diagnosticItem, therapyItem } from "./resolve";
import type { Ctx, GameState } from "./types";

export function goldenHypotheses(ctx: Ctx): string[] {
  const { solution, rules } = ctx.case;
  const dds = solution.differentials.filter((d) => d.mustConsider).map((d) => d.id);
  return [solution.diagnosis, ...dds].slice(0, rules.maxHypotheses);
}

/** Essential + indicated außerhalb von Gruppen + erstes Mitglied jeder Gruppe; genau eine Disposition. */
export function goldenTherapies(ctx: Ctx): string[] {
  const { therapy, therapyGroups } = ctx.case.solution;
  const members = new Set(therapyGroups.flatMap((g) => g.anyOf));
  const ids = Object.keys(therapy).filter((id) => !members.has(id));
  const isDispo = (id: string) => therapyItem(ctx, id)?.category === "disposition";
  const pick = (lvl: "essential" | "indicated") => ids.filter((id) => therapy[id]?.level === lvl);
  const nonDispo = [...pick("essential"), ...pick("indicated")].filter((id) => !isDispo(id));
  const dispos = ids.filter(isDispo);
  const dispo = dispos.find((id) => therapy[id]?.level === "essential") ?? dispos.find((id) => therapy[id]?.level === "indicated");
  const groupFirst = therapyGroups.map((g) => g.anyOf[0]!);
  return [...nonDispo, ...groupFirst, ...(dispo ? [dispo] : [])];
}

export function playGolden(ctx: Ctx): GameState {
  let s = initialState();
  const hyp = () => (s = applyAction(s, { type: "hypotheses", ids: goldenHypotheses(ctx) }, ctx));
  for (const id of ctx.case.solution.referencePath) {
    if (id.startsWith("a_")) s = applyAction(s, { type: "ask", id }, ctx);
    else if (id.startsWith("u_")) s = applyAction(s, { type: "examine", id }, ctx);
    else {
      if (s.firstHypotheses === null && !diagnosticItem(ctx, id)?.preHypothesis) hyp();
      s = applyAction(s, { type: "order", id }, ctx);
    }
  }
  if (s.firstHypotheses === null) hyp();
  return applyAction(s, { type: "finish", diagnosis: ctx.case.solution.diagnosis, therapies: goldenTherapies(ctx) }, ctx);
}
