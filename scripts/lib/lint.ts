/** Fall-Lint nach SPEC §7.2 (Fehler) und §8 (Report, kein Fehler). Keine Inhalte werden verändert. */
import type { CaseT, CatalogsT } from "../../schema/index";
import { appliesToPatient } from "../../src/engine/resolve";

export interface LintResult {
  errors: string[];
  report: { leitsymptomDefaults: string[]; diagnosticsOnlyDefault: string[]; openQuestions: string[] };
}

export function lintCase(c: CaseT, cat: CatalogsT): LintResult {
  const errors: string[] = [];
  const err = (m: string) => errors.push(`${c.id}: ${m}`);

  const anam = new Map(cat.anamnesis.map((i) => [i.id, i]));
  const exam = new Map(cat.exam.map((i) => [i.id, i]));
  const diag = new Map(cat.diagnostics.map((i) => [i.id, i]));
  const dx = new Set(cat.diagnoses.map((i) => i.id));
  const thr = new Set(cat.therapies.map((i) => i.id));

  const actionExists = (id: string) => anam.has(id) || exam.has(id) || diag.has(id);
  const actionApplies = (id: string) =>
    appliesToPatient((anam.get(id) ?? exam.get(id) ?? diag.get(id))?.appliesTo, c.patient);

  // IDs existieren und passen zum Patienten
  for (const id of Object.keys(c.anamnesis)) {
    if (!anam.has(id)) err(`anamnesis: unbekannte ID ${id}`);
    else if (!actionApplies(id)) err(`anamnesis ${id}: appliesTo passt nicht zum Patienten`);
  }
  for (const id of Object.keys(c.exam)) {
    if (!exam.has(id)) err(`exam: unbekannte ID ${id}`);
    else if (!actionApplies(id)) err(`exam ${id}: appliesTo passt nicht zum Patienten`);
  }
  for (const [id, e] of Object.entries(c.diagnostics)) {
    if (!diag.has(id)) err(`diagnostics: unbekannte ID ${id}`);
    else if (!actionApplies(id)) err(`diagnostics ${id}: appliesTo passt nicht zum Patienten`);
    for (const r of e.requires ?? []) if (!diag.has(r)) err(`diagnostics ${id}: requires-Ziel ${r} existiert nicht`);
  }
  for (const id of Object.keys(c.solution.therapy)) if (!thr.has(id)) err(`therapy: unbekannte ID ${id}`);

  for (const g of c.diagnosticGroups) {
    for (const id of g.anyOf) if (!diag.has(id)) err(`diagnosticGroup ${g.id}: unbekannte ID ${id}`);
  }
  for (const g of c.solution.therapyGroups) {
    for (const id of g.anyOf) if (!thr.has(id)) err(`therapyGroup ${g.id}: unbekannte ID ${id}`);
  }

  const s = c.solution;
  if (!dx.has(s.diagnosis)) err(`solution.diagnosis: unbekannte ID ${s.diagnosis}`);
  for (const id of Object.keys(s.acceptedDiagnoses)) if (!dx.has(id)) err(`acceptedDiagnoses: unbekannte ID ${id}`);
  for (const d of s.differentials) {
    if (!dx.has(d.id)) err(`differentials: unbekannte ID ${d.id}`);
    for (const a of d.ruledOutBy) if (!actionExists(a)) err(`differential ${d.id}: ruledOutBy ${a} existiert nicht`);
  }

  // referencePath
  const groupMembers = new Set(c.diagnosticGroups.flatMap((g) => g.anyOf));
  for (const id of s.referencePath) {
    if (!actionExists(id)) { err(`referencePath: unbekannte ID ${id}`); continue; }
    if (!actionApplies(id)) err(`referencePath ${id}: appliesTo passt nicht zum Patienten`);
    if (id.startsWith("d_")) {
      const lvl = c.diagnostics[id]?.level;
      if (lvl !== "essential" && lvl !== "indicated" && !groupMembers.has(id))
        err(`referencePath ${id}: muss essential/indicated oder Gruppenmitglied sein (ist: ${lvl ?? "nicht im Fall"})`);
    }
  }
  // jedes essential steht im referencePath
  for (const [id, e] of Object.entries(c.diagnostics)) {
    if (e.level === "essential" && !s.referencePath.includes(id)) err(`essential ${id} fehlt im referencePath`);
  }

  // Report (§8)
  const leitsymptomDefaults = cat.anamnesis
    .filter((i) => i.category === "leitsymptom" && !(i.id in c.anamnesis) && appliesToPatient(i.appliesTo, c.patient))
    .map((i) => `${i.id}: „${i.defaultAnswer}“`);
  const diagnosticsOnlyDefault = Object.entries(c.diagnostics)
    .filter(([, e]) => e.result === undefined && (e.level === "essential" || e.level === "indicated" || e.level === "acceptable"))
    .map(([id, e]) => `${id} (${e.level}): zeigt Normalbefund „${diag.get(id)?.defaultResult ?? "?"}“`);

  return { errors, report: { leitsymptomDefaults, diagnosticsOnlyDefault, openQuestions: c.meta.review.openQuestions } };
}
