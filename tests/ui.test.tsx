// @vitest-environment node
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { loadCases, loadCatalogs } from "../scripts/lib/load";
import { initialState, playGolden, score, type Ctx } from "../src/engine";
import { Report } from "../src/ui/Report";
import { Play } from "../src/ui/Play";
import { Finish } from "../src/ui/Finish";

const catalogs = loadCatalogs();
describe.each(loadCases())("UI-Smoke $id", (c) => {
  const ctx: Ctx = { case: c, catalogs };
  const noop = () => null;

  it("Play rendert Akte/Reiter; Diagnostik vor Hypothesen gesperrt", () => {
    const html = renderToString(<Play ctx={ctx} state={initialState()} dispatch={noop} onFinish={() => {}} onMiss={() => {}} />);
    expect(html).toContain("Verdachtsdiagnosen festlegen");
    expect(html).toContain("Abschluss erst nach Verdachtsdiagnosen");
  });
  it("Finish rendert", () => {
    expect(renderToString(<Finish ctx={ctx} dispatch={noop} onBack={() => {}} />)).toContain("Enddiagnose");
  });
  it("Report: Golden Path ≥ 90 und Pflichtabschnitte", () => {
    const r = score(playGolden(ctx), ctx);
    expect(r.total).toBeGreaterThanOrEqual(90);
    const html = renderToString(<Report ctx={ctx} report={r} onAgain={() => {}} onList={() => {}} />);
    for (const t of ["Bewertung", "Schrotschuss-Index", "Musterweg", "Fallbesprechung", "Musterlösung", "Therapie nach Leitlinie", "Fälle sind fiktiv"]) expect(html).toContain(t);
  });
});

import { shuffled } from "../src/ui/Finish";
describe("Finish: Mischen", () => {
  it("ist deterministisch je Seed, behält alle Elemente und ändert die Reihenfolge", () => {
    const l = Array.from({ length: 20 }, (_, i) => i);
    expect(shuffled(l, 0.3)).toEqual(shuffled(l, 0.3));
    expect([...shuffled(l, 0.3)].sort((a, b) => a - b)).toEqual(l);
    expect(shuffled(l, 0.3)).not.toEqual(l);
    expect(shuffled(l, 0.3)).not.toEqual(shuffled(l, 0.7));
  });
});

describe("Musterlösung (Report)", () => {
  it.each(loadCases())("$id: enthält Pflicht-Therapie, Disposition und Medikamentennamen", (c) => {
    const ctx: Ctx = { case: c, catalogs };
    const m = score(playGolden(ctx), ctx).modelSolution;
    const all = [...m.essential, ...m.indicated, ...m.groups.flatMap((g) => g.options)];
    expect(m.essential.length + m.groups.length).toBeGreaterThan(0);
    expect(all.some((t) => t.category === "disposition")).toBe(true);
    expect(all.every((t) => t.name.length > 2)).toBe(true);
    // Golden-Path-Therapie ist als "von dir gewählt" markiert
    expect(all.some((t) => t.chosen)).toBe(true);
  });
});
