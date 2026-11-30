/** npm run review-sheet -- <fall-id>|--all → review/<id>.html (druckbar, für die ärztliche Prüfung). */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { CaseT, CatalogsT } from "../schema/index";
import { ContentError, ROOT, loadCases, loadCatalogs } from "./lib/load";
import { lintCase } from "./lib/lint";

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const inline = (s: string) => esc(s).replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
function md(text: string): string {
  return text.trim().split(/\n\s*\n/).map((b) => {
    const lines = b.split("\n");
    const li = lines.findIndex((l) => /^\s*[-*] /.test(l));
    if (li === -1) return `<p>${inline(lines.join(" "))}</p>`;
    return (li > 0 ? `<p>${inline(lines.slice(0, li).join(" "))}</p>` : "") +
      `<ul>${lines.slice(li).map((l) => `<li>${inline(l.replace(/^\s*[-*] /, ""))}</li>`).join("")}</ul>`;
  }).join("");
}
const table = (head: string[], rows: string[][]) =>
  `<table><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join("")}</tr></thead><tbody>${rows
    .map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table>`;

function sheet(c: CaseT, cat: CatalogsT): string {
  const an = new Map(cat.anamnesis.map((i) => [i.id, i.text]));
  const ex = new Map(cat.exam.map((i) => [i.id, i.text]));
  const dg = new Map(cat.diagnostics.map((i) => [i.id, i]));
  const dx = new Map(cat.diagnoses.map((i) => [i.id, i.name]));
  const th = new Map(cat.therapies.map((i) => [i.id, i.name]));
  const nameOf = (id: string) => an.get(id) ?? ex.get(id) ?? dg.get(id)?.name ?? th.get(id) ?? dx.get(id) ?? id;
  const srcs = new Map(c.meta.sources.map((s) => [s.id, `${s.label}${s.version ? ` (${s.version})` : ""}`]));
  const src = (id?: string) => esc(id ? (srcs.get(id) ?? id) : "");
  const lint = lintCase(c, cat);
  const s = c.solution;
  const v = c.patient.vitals;

  const checklist = readFileSync(join(ROOT, "docs/FALL-ERSTELLUNG.md"), "utf8")
    .split("\n").filter((l) => l.startsWith("- [ ]")).map((l) => `<li>☐ ${esc(l.slice(5).trim())}</li>`).join("");
  const list = (items: string[]) => (items.length ? `<ul>${items.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>` : "<p><em>–</em></p>");

  return `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>Review ${esc(c.id)}</title>
<style>
body{font:11pt/1.4 system-ui,sans-serif;max-width:900px;margin:20px auto;padding:0 16px;color:#111}
h1{font-size:18pt;margin:0}h2{font-size:13pt;border-bottom:2px solid #333;margin:22px 0 6px;padding-bottom:2px;break-after:avoid}
table{width:100%;border-collapse:collapse;font-size:9.5pt;margin:6px 0}th,td{border:1px solid #bbb;padding:4px 6px;vertical-align:top;text-align:left}th{background:#eee}
tr{break-inside:avoid}.draft{background:#fff3bf;padding:6px 10px;font-weight:700}.meta{color:#555;font-size:9.5pt}
.sig{margin-top:30px;display:flex;gap:40px}.sig div{flex:1;border-top:1px solid #000;padding-top:4px;font-size:9.5pt}
.lvl-essential,.lvl-harmful{font-weight:700}.q{background:#fdebd3;padding:6px 10px;border-radius:4px}
@media print{body{margin:0}h2{break-after:avoid}}
</style></head><body>
<div class="draft">ENTWURF – medizinisch NICHT geprüft · Status: ${esc(c.status)}</div>
<h1>${esc(c.meta.title)}</h1>
<p class="meta">${esc(c.id)} · Setting: ${esc(c.meta.setting)} · Schwierigkeit ${c.meta.difficulty}/3 · Quellen: ${esc([...srcs.values()].join("; "))}</p>

<h2>Lernziele</h2>${list(c.meta.learningGoals)}

<h2>Offene Fragen des Autors</h2>
${c.meta.review.openQuestions.length ? `<ol class="q">${c.meta.review.openQuestions.map((q) => `<li>${esc(q)}</li>`).join("")}</ol>` : "<p><em>keine</em></p>"}

<h2>Patient</h2>
<p><strong>${esc(c.patient.displayName)}</strong>, ${c.patient.age} J., ${c.patient.sex === "w" ? "weiblich" : "männlich"}</p>
<p>„${esc(c.patient.chiefComplaint)}“</p><p>${esc(c.patient.intro)}</p>
<p>HF ${v.hr}/min · RR ${v.bpSys}/${v.bpDia} mmHg · SpO₂ ${v.spo2} % · AF ${v.rr}/min · Temp ${v.temp} °C${c.rules.timeBudgetMin ? ` · Zeitbudget ${c.rules.timeBudgetMin} min` : ""}</p>

<h2>Anamnese (Fall-Antworten)</h2>
${table(["Frage", "Antwort", "Relevanz", "Erklärung"], Object.entries(c.anamnesis).map(([id, e]) => [esc(an.get(id) ?? id), esc(e.answer), esc(e.relevance), esc(e.explanation)]))}

<h2>Untersuchung (Fall-Befunde)</h2>
${table(["Maßnahme", "Befund", "Relevanz", "Erklärung"], Object.entries(c.exam).map(([id, e]) => [esc(ex.get(id) ?? id), esc(e.finding), esc(e.relevance), esc(e.explanation)]))}

<h2>Diagnostik</h2>
${table(["Untersuchung", "Level", "Befund", "Erklärung", "Frist", "Voraussetzung", "Quelle"],
  Object.entries(c.diagnostics).map(([id, e]) => [
    esc(dg.get(id)?.name ?? id), `<span class="lvl-${e.level}">${esc(e.level)}</span>`,
    esc(e.result ?? `[Default] ${dg.get(id)?.defaultResult ?? ""}`), esc(e.explanation),
    e.deadlineMin ? `${e.deadlineMin} min` : "", esc((e.requires ?? []).map(nameOf).join(", ")), src(e.source),
  ]))}
${c.diagnosticGroups.length ? `<h3>„Eins davon“-Gruppen (Diagnostik)</h3>${table(["Gruppe", "Mitglieder", "Frist", "Erklärung", "Quelle"],
  c.diagnosticGroups.map((g) => [esc(g.label), esc(g.anyOf.map(nameOf).join(" ODER ")), g.deadlineMin ? `${g.deadlineMin} min` : "", esc(g.explanation), src(g.source)]))}` : ""}

<h2>Lösung</h2>
<p><strong>Diagnose:</strong> ${esc(dx.get(s.diagnosis))}${Object.keys(s.acceptedDiagnoses).length ? ` · akzeptiert: ${esc(Object.entries(s.acceptedDiagnoses).map(([i, w]) => `${dx.get(i)} (${w})`).join(", "))}` : ""}</p>
<h3>Differentialdiagnosen</h3>
${table(["DD", "Muss bedacht werden", "Abgrenzung durch", "Hinweis"], s.differentials.map((d) => [esc(dx.get(d.id)), d.mustConsider ? "ja" : "nein", esc(d.ruledOutBy.map(nameOf).join(", ")), esc(d.note)]))}

<h3>Therapie</h3>
${table(["Maßnahme", "Level", "Erklärung", "Quelle"], Object.entries(s.therapy).map(([id, e]) => [esc(th.get(id) ?? id), `<span class="lvl-${e.level}">${esc(e.level)}</span>`, esc(e.explanation), src(e.source)]))}
${s.therapyGroups.length ? `<h3>„Eins davon“-Gruppen (Therapie)</h3>${table(["Gruppe", "Mitglieder", "Erklärung", "Quelle"], s.therapyGroups.map((g) => [esc(g.label), esc(g.anyOf.map(nameOf).join(" ODER ")), esc(g.explanation), src(g.source)]))}` : ""}

<h2>Musterweg</h2><ol>${s.referencePath.map((id) => `<li>${esc(nameOf(id))}</li>`).join("")}</ol>

<h2>Fallbesprechung (Debrief)</h2>${md(s.debrief)}

<h2>Lint-Report</h2>
${lint.errors.length ? `<p><strong>Fehler:</strong></p>${list(lint.errors)}` : "<p>Keine Lint-Fehler.</p>"}
<p><strong>Greifende Leitsymptom-Anamnese-Defaults</strong> (Antworten, die der Fall nicht festlegt, bitte auf Verträglichkeit prüfen):</p>${list(lint.report.leitsymptomDefaults)}
<p><strong>Diagnostik mit Normalbefund-Default</strong> (obwohl essential/indicated/acceptable):</p>${list(lint.report.diagnosticsOnlyDefault)}

<h2>Checkliste ärztliche Prüfung</h2><ul style="list-style:none;padding:0">${checklist}</ul>

<div class="sig"><div>Name, Funktion</div><div>Datum</div><div>Unterschrift</div></div>
<p class="meta">Erzeugt aus content/cases/${esc(c.id)}.yaml. Lernspiel – keine Behandlungsempfehlung. Fälle fiktiv.</p>
</body></html>`;
}

try {
  const arg = process.argv[2];
  if (!arg) throw new ContentError("Aufruf: npm run review-sheet -- <fall-id> | --all");
  const cat = loadCatalogs();
  const cases = loadCases();
  const sel = arg === "--all" ? cases : cases.filter((c) => c.id === arg);
  if (sel.length === 0) throw new ContentError(`Fall nicht gefunden: ${arg}. Vorhanden: ${cases.map((c) => c.id).join(", ")}`);
  mkdirSync(join(ROOT, "review"), { recursive: true });
  for (const c of sel) {
    const out = join(ROOT, "review", `${c.id}.html`);
    writeFileSync(out, sheet(c, cat));
    console.log(`✓ review/${c.id}.html`);
  }
} catch (e) {
  console.error(e instanceof ContentError ? e.message : e);
  process.exit(1);
}
