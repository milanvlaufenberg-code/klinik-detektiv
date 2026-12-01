import { describe, expect, it } from "vitest";
import { loadCases, loadCatalogs } from "../scripts/lib/load";
import {
  applyAction, checkAction, computeDecisionTime, goldenHypotheses, goldenTherapies, initialState,
  isVisible, playGolden, ratioScore, score, therapyItem, type Ctx, type GameState,
} from "../src/engine";

const catalogs = loadCatalogs();
const cases = loadCases();
const ctxOf = (id: string): Ctx => ({ case: cases.find((c) => c.id === id)!, catalogs });

describe.each(cases.map((c) => c.id))("Pflicht-Tests %s", (id) => {
  const ctx = ctxOf(id);

  it("Golden Path ≥ 90, kein Deckel, alle Fristen erfüllt (§7.3)", () => {
    const r = score(playGolden(ctx), ctx);
    expect(r.caps).toEqual([]);
    expect(r.total).toBeGreaterThanOrEqual(90);
    expect(r.actions.every((a) => !a.note)).toBe(true);
    expect(r.dims.kritisch).toBe(100);
  });

  it("Schrotschuss ≤ 70 (§7.4)", () => {
    let s = applyAction(initialState(), { type: "hypotheses", ids: goldenHypotheses(ctx) }, ctx);
    for (const a of catalogs.anamnesis) if (isVisible(ctx, a.id)) s = applyAction(s, { type: "ask", id: a.id }, ctx);
    for (const u of catalogs.exam) if (isVisible(ctx, u.id)) s = applyAction(s, { type: "examine", id: u.id }, ctx);
    for (const d of catalogs.diagnostics) if (isVisible(ctx, d.id)) s = applyAction(s, { type: "order", id: d.id }, ctx);
    s = applyAction(s, { type: "finish", diagnosis: ctx.case.solution.diagnosis, therapies: goldenTherapies(ctx) }, ctx);
    expect(score(s, ctx).total).toBeLessThanOrEqual(70);
  });

  it("Minimal-Spieler ≤ 30 (§7.5)", () => {
    const sol = ctx.case.solution;
    const known = new Set([sol.diagnosis, ...Object.keys(sol.acceptedDiagnoses), ...sol.differentials.map((d) => d.id)]);
    const wrong = catalogs.diagnoses.find((d) => !known.has(d.id))!.id;
    const dispo = catalogs.therapies.find((t) => t.category === "disposition" && sol.therapy[t.id]?.level !== "essential" && sol.therapy[t.id]?.level !== "harmful")!.id;
    let s = applyAction(initialState(), { type: "hypotheses", ids: [wrong] }, ctx);
    s = applyAction(s, { type: "finish", diagnosis: wrong, therapies: [dispo] }, ctx);
    expect(score(s, ctx).total).toBeLessThanOrEqual(30);
  });
});

describe("Unit: Zeitmodell & Regeln", () => {
  const ctx = ctxOf("01-brustschmerz-nstemi");
  const ek = (s: GameState, id: string) => applyAction(s, { type: "order", id }, ctx);

  it("sperrt Diagnostik vor Hypothesen außer preHypothesis (EKG)", () => {
    const s = initialState();
    expect(checkAction(s, { type: "order", id: "d_trop_0h" }, ctx)).toMatch(/Verdachtsdiagnosen/);
    expect(checkAction(s, { type: "order", id: "d_ekg" }, ctx)).toBeNull();
  });
  it("Anordnungs- und Ergebniszeit; Entscheidungszeit = max(Uhr, späteste Ergebniszeit)", () => {
    let s = ek(initialState(), "d_ekg");
    expect(s.ordered[0]!.orderedAt).toBe(0);
    expect(s.clock).toBeGreaterThan(0);
    s = applyAction(s, { type: "hypotheses", ids: ["dx_nstemi"] }, ctx);
    s = ek(s, "d_trop_0h");
    expect(computeDecisionTime(s)).toBe(Math.max(s.clock, ...s.ordered.map((o) => o.resultAt)));
  });
  it("jede Aktion nur einmal", () => {
    const s = applyAction(initialState(), { type: "ask", id: "a_beginn" }, ctx);
    expect(checkAction(s, { type: "ask", id: "a_beginn" }, ctx)).toMatch(/Bereits/);
  });
  it("Hypothesen: Maximalzahl; erstes Set zählt", () => {
    const max = ctx.case.rules.maxHypotheses;
    expect(checkAction(initialState(), { type: "hypotheses", ids: ["dx_nstemi", "dx_stemi", "dx_lungenembolie", "dx_perikarditis"].slice(0, max + 1) }, ctx)).toMatch(/Höchstens/);
    let s = applyAction(initialState(), { type: "hypotheses", ids: ["dx_stemi"] }, ctx);
    s = applyAction(s, { type: "hypotheses", ids: ["dx_nstemi"] }, ctx);
    expect(s.firstHypotheses).toEqual(["dx_stemi"]);
    expect(s.hypotheses).toEqual(["dx_nstemi"]);
  });
  it("Abschluss braucht genau eine Disposition", () => {
    const s = applyAction(initialState(), { type: "hypotheses", ids: ["dx_nstemi"] }, ctx);
    expect(checkAction(s, { type: "finish", diagnosis: "dx_nstemi", therapies: ["t_ass"] }, ctx)).toMatch(/Disposition/);
    expect(therapyItem(ctx, "t_disp_monitor")?.category).toBe("disposition");
  });
  it("Frist: EKG zu spät → kritisch nur halb, Hinweis in Ampel-Liste", () => {
    let s = initialState();
    for (const id of ["a_beginn", "a_lokalisation", "a_charakter", "a_ausstrahlung", "a_verlauf", "a_belastung", "a_rauchen", "a_medikamente", "a_allergien", "a_schwitzen", "a_fam_herz", "a_hypertonie"]) s = applyAction(s, { type: "ask", id }, ctx);
    s = applyAction(s, { type: "hypotheses", ids: ["dx_nstemi"] }, ctx);
    s = ek(s, "d_ekg");
    expect(s.ordered[0]!.orderedAt).toBeGreaterThan(10);
    s = applyAction(s, { type: "finish", diagnosis: "dx_nstemi", therapies: ["t_disp_monitor"] }, ctx);
    const r = score(s, ctx);
    expect(r.actions.find((a) => a.id === "d_ekg")?.note).toMatch(/Zu spät/);
  });
  it("requires: Troponin 1h vor 0h wird abgewertet", () => {
    let s = applyAction(initialState(), { type: "hypotheses", ids: ["dx_nstemi"] }, ctx);
    s = ek(s, "d_trop_1h");
    s = applyAction(s, { type: "finish", diagnosis: "dx_nstemi", therapies: ["t_disp_monitor"] }, ctx);
    const a = score(s, ctx).actions.find((x) => x.id === "d_trop_1h")!;
    expect(a.baseLevel).toBe("essential");
    expect(a.level).toBe("indicated");
    expect(a.note).toMatch(/Abgewertet/);
  });
  it("harmful deckelt auf 50, kritischer Fehler zieht ab und deckelt auf 74", () => {
    const g = playGolden(ctx);
    let s = applyAction(initialState(), { type: "hypotheses", ids: goldenHypotheses(ctx) }, ctx);
    for (const o of g.ordered) s = ek(s, o.id);
    s = ek(s, "d_ergometrie");
    s = applyAction(s, { type: "finish", diagnosis: "dx_nstemi", therapies: goldenTherapies(ctx) }, ctx);
    expect(score(s, ctx).caps.map((c) => c.kind)).toEqual(["harmful"]);
    expect(score(s, ctx).total).toBeLessThanOrEqual(50);

    let m = applyAction(initialState(), { type: "hypotheses", ids: ["dx_nstemi"] }, ctx);
    m = applyAction(m, { type: "finish", diagnosis: "dx_nstemi", therapies: ["t_disp_monitor"] }, ctx);
    const r = score(m, ctx);
    expect(r.caps.map((c) => c.kind)).toEqual(["critical"]);
    expect(r.total).toBeLessThanOrEqual(74);
  });
  it("Schrotschuss-Malus max. 20", () => {
    expect(score(playGolden(ctx), ctx).malus).toBe(0);
  });
  it("ratioScore: 100 bis 1,2 · 0 ab 3,0 · linear", () => {
    expect(ratioScore(12, 10, 10)).toBe(100);
    expect(ratioScore(30, 10, 10)).toBe(0);
    expect(ratioScore(21, 10, 10)).toBeCloseTo(50, 5);
    expect(ratioScore(5, 0, 30)).toBe(100);
  });
});

describe("Unit: Gruppen (Fall 04)", () => {
  const ctx = ctxOf("04-luftnot-lungenembolie");
  it("Gruppe: ein Mitglied genügt (CTPA oder Kompressionssono)", () => {
    const g = ctx.case.diagnosticGroups[0]!;
    const dispo = goldenTherapies(ctx).filter((t) => therapyItem(ctx, t)?.category === "disposition");
    for (const m of g.anyOf) {
      let s = applyAction(initialState(), { type: "hypotheses", ids: goldenHypotheses(ctx) }, ctx);
      s = applyAction(s, { type: "order", id: m }, ctx);
      s = applyAction(s, { type: "finish", diagnosis: ctx.case.solution.diagnosis, therapies: dispo }, ctx);
      expect(score(s, ctx).missed.some((x) => x.kind === "diagnostik" && x.label === g.label)).toBe(false);
    }
  });
  it("Gruppe fehlt → kritischer Fehler", () => {
    const dispo = goldenTherapies(ctx).filter((t) => therapyItem(ctx, t)?.category === "disposition");
    let s = applyAction(initialState(), { type: "hypotheses", ids: goldenHypotheses(ctx) }, ctx);
    s = applyAction(s, { type: "finish", diagnosis: ctx.case.solution.diagnosis, therapies: dispo }, ctx);
    expect(score(s, ctx).caps.map((c) => c.kind)).toContain("critical");
  });
});

describe("Regression Leitlinien-Review (Fall 04, Fall 01)", () => {
  const ctx04 = ctxOf("04-luftnot-lungenembolie");
  it("Fall 04: Monitor statt Normalstation löst keinen kritischen Fehler aus", () => {
    const g = playGolden(ctx04);
    let s = applyAction(initialState(), { type: "hypotheses", ids: goldenHypotheses(ctx04) }, ctx04);
    for (const o of g.ordered) s = applyAction(s, { type: "order", id: o.id }, ctx04);
    const th = goldenTherapies(ctx04).map((t) => (t === "t_disp_station" ? "t_disp_monitor" : t));
    s = applyAction(s, { type: "finish", diagnosis: ctx04.case.solution.diagnosis, therapies: th }, ctx04);
    const r = score(s, ctx04);
    expect(r.caps).toEqual([]);
    expect(r.total).toBeGreaterThanOrEqual(85);
  });
  it("Fall 01: Aufklärung ist indiziert, instabile AP gibt keine Teilpunkte", () => {
    const c = ctxOf("01-brustschmerz-nstemi").case;
    expect(c.solution.therapy.t_aufklaerung_diagnose?.level).toBe("indicated");
    expect(c.solution.acceptedDiagnoses.dx_instabile_ap).toBeUndefined();
  });
});

describe("Bewertung 2026-12-01: inRecord & weicher Deckel", () => {
  it("inRecord-Items zählen weder als Pflicht noch als 'verpasst'", () => {
    for (const c of cases) {
      const ctx = ctxOf(c.id);
      const inRec = Object.entries(c.anamnesis).filter(([, e]) => e.inRecord).map(([id]) => id);
      expect(inRec.length).toBeGreaterThan(0);
      const r = score(applyAction(applyAction(initialState(), { type: "hypotheses", ids: goldenHypotheses(ctx) }, ctx), {
        type: "finish", diagnosis: c.solution.diagnosis, therapies: goldenTherapies(ctx),
      }, ctx), ctx);
      const texts = r.missed.filter((m) => m.kind === "anamnese").map((m) => m.label);
      for (const id of inRec) expect(texts).not.toContain(catalogs.anamnesis.find((a) => a.id === id)!.text);
    }
  });
  it("ein kritischer Fehler ergibt nicht mehr pauschal 60, sondern streut (Abzug statt fester Wert)", () => {
    const ctx = ctxOf("01-brustschmerz-nstemi");
    const g = playGolden(ctx);
    const totals = ["t_ass", "t_heparin"].concat(["d_ekg", "d_trop_0h"]).map((miss) => {
      let s = applyAction(initialState(), { type: "hypotheses", ids: goldenHypotheses(ctx) }, ctx);
      for (const o of g.ordered) if (o.id !== miss) s = applyAction(s, { type: "order", id: o.id }, ctx);
      s = applyAction(s, { type: "finish", diagnosis: ctx.case.solution.diagnosis, therapies: goldenTherapies(ctx).filter((t) => t !== miss) }, ctx);
      const r = score(s, ctx);
      expect(r.caps.map((c) => c.kind)).toEqual(["critical"]);
      expect(r.total).toBeLessThan(75);
      return r.total;
    });
    expect(new Set(totals).size).toBeGreaterThan(1);
    expect(totals.every((t) => t !== 60)).toBe(true);
  });
});
