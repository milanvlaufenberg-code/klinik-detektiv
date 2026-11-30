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
    for (const t of ["Bewertung", "Schrotschuss-Index", "Musterweg", "Fallbesprechung", "Fälle sind fiktiv"]) expect(html).toContain(t);
  });
});
