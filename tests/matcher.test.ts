import { describe, expect, it } from "vitest";
import type { AnamnesisCatalogItemT } from "../schema/index";
import { levenshtein, matchQuestion, matcherSelfTest, normalize, parsePattern, scorePattern } from "../src/engine";
import { loadCatalogs, loadMatcherCorpus } from "../scripts/lib/load";

const catalogs = loadCatalogs();
const patient = (sex: "m" | "w" = "w", age = 30) => ({
  displayName: "T", age, sex, chiefComplaint: "", intro: "", vitals: { hr: 0, bpSys: 0, bpDia: 0, spo2: 0, rr: 0, temp: 0 },
});
const item = (id: string, match: string[], extra: Partial<AnamnesisCatalogItemT> = {}): AnamnesisCatalogItemT => ({
  id, category: "leitsymptom", text: id, defaultAnswer: "x", match, generic: false, ...extra,
});

describe("Korpus (§9.5): 100 % müssen bestehen", () => {
  const corpus = loadMatcherCorpus();
  it.each(corpus.map((c) => [c.q, c] as const))("%s", (_q, c) => {
    const r = matchQuestion(c.q, catalogs.anamnesis, patient(c.sex ?? "w", c.age ?? 30));
    expect([...r.ids].sort()).toEqual([...c.expect].sort());
  });
});

describe("Selbsttest (§9.5)", () => {
  it("jeder Fragetext erkennt sein eigenes Item", () => expect(matcherSelfTest(catalogs.anamnesis)).toEqual([]));
  it("jedes Item hat ≥ 1 Muster", () => expect(catalogs.anamnesis.every((i) => i.match.length > 0)).toBe(true));
});

describe("Unit: Normalisierung & Parser", () => {
  it("normalisiert Umlaute, ß, Satzzeichen", () => expect(normalize("Müssen Sie ÜBERGEBEN, groß?!")).toEqual(["muessen", "sie", "uebergeben", "gross"]));
  it("parst Gruppen, Alternativen, Ausschluss, exakt, Phrase", () => {
    const p = parsePattern("=wo + tut|weh + !blut|auswurf + seit wann");
    expect(p).toHaveLength(4);
    expect(p[0]!.alts[0]).toMatchObject({ exact: true, tokens: ["wo"] });
    expect(p[1]!.alts).toHaveLength(2);
    expect(p[2]!.exclude).toBe(true);
    expect(p[3]!.alts[0]!.tokens).toEqual(["seit", "wann"]);
  });
  it("levenshtein", () => { expect(levenshtein("schwanger", "schwange")).toBe(1); expect(levenshtein("abc", "abc")).toBe(0); expect(levenshtein("abc", "xyz")).toBe(3); });
});

describe("Unit: Matching-Regeln", () => {
  const run = (patterns: string[], q: string) => scorePattern(parsePattern(patterns[0]!), normalize(q));
  it("Präfix: strahl trifft strahlt, nicht gestrahlt", () => {
    expect(run(["strahl"], "Strahlt es aus?")).not.toBeNull();
    expect(run(["strahl"], "gestrahlt")).toBeNull();
  });
  it("exakt (=): =wo trifft wo, nicht wohnen", () => {
    expect(run(["=wo"], "Wo tut es weh?")).not.toBeNull();
    expect(run(["=wo"], "Wohnen Sie allein?")).toBeNull();
  });
  it("Phrase: Wörter müssen direkt aufeinander folgen", () => {
    expect(run(["seit wann"], "Seit wann ist das so?")).not.toBeNull();
    expect(run(["seit wann"], "Seit gestern, wann genau?")).toBeNull();
  });
  it("UND-Gruppen: alle müssen treffen", () => {
    expect(run(["husten + blut"], "Husten Sie Blut?")).not.toBeNull();
    expect(run(["husten + blut"], "Husten Sie?")).toBeNull();
  });
  it("Ausschluss (!) verhindert den Treffer", () => {
    expect(run(["husten + !blut|auswurf"], "Husten Sie?")).not.toBeNull();
    expect(run(["husten + !blut|auswurf"], "Husten Sie Blut?")).toBeNull();
  });
  it("Tippfehler nur bei Muster ≥ 7 Zeichen, gleichem Zweiten-Buchstaben-Anfang und Distanz ≤ 1", () => {
    expect(run(["schwanger"], "Sind Sie schwange?")).not.toBeNull(); // Distanz 1
    expect(run(["schwanger"], "Sind Sie schwnager?")).toBeNull();   // Distanz 2
    expect(run(["schwanger"], "Sind Sie xchwanger?")).toBeNull();   // erste 2 Buchstaben verschieden
    expect(run(["husten"], "Hasten Sie?")).toBeNull();               // < 7 Zeichen: keine Toleranz
  });
  it("Score = Länge der längsten getroffenen Alternative je Gruppe, summiert", () => {
    expect(run(["kopf|kopfschmerz + weh|schmerz"], "Kopfschmerz und Schmerz")).toBe("kopfschmerz".length + "schmerz".length);
  });
});

describe("Unit: matchQuestion (§9.2)", () => {
  const cat = [
    item("a_generic", ["seit wann"], { generic: true }),
    item("a_fieber", ["fieber"]),
    item("a_husten", ["husten"]),
    item("a_rauchen", ["rauch"]),
    item("a_alkohol", ["alkohol"]),
    item("a_schwanger", ["schwanger"], { appliesTo: { sex: "w" } }),
  ];
  it("generische Items treten zurück", () => {
    expect(matchQuestion("Seit wann haben Sie Fieber?", cat, patient()).ids).toEqual(["a_fieber"]);
    expect(matchQuestion("Seit wann ist das so?", cat, patient()).ids).toEqual(["a_generic"]);
  });
  it("mehrere Treffer in Trefferreihenfolge", () => {
    expect(matchQuestion("Haben Sie Husten oder Fieber?", cat, patient()).ids.sort()).toEqual(["a_fieber", "a_husten"]);
  });
  it("> 3 Treffer → tooMany", () => {
    const r = matchQuestion("Fieber Husten Rauchen Alkohol?", cat, patient());
    expect(r.kind).toBe("tooMany");
    expect(r.ids).toEqual([]);
  });
  it("kein Treffer → none + Vorschläge (nur nicht gefragte, sichtbare)", () => {
    const c2 = [item("a_x", ["zzz"], { text: "Haben Sie Kopfschmerzen?" }), item("a_y", ["yyy"], { text: "Haben Sie Kopfschmerzen oft?" })];
    const r = matchQuestion("Kopfschmerzen", c2, patient(), ["a_y"]);
    expect(r.kind).toBe("none");
    expect(r.suggestions).toEqual(["a_x"]);
    expect(matchQuestion("Guten Tag", cat, patient()).kind).toBe("none");
  });
  it("nur unsichtbare Treffer → notApplicable", () => {
    expect(matchQuestion("Sind Sie schwanger?", cat, patient("m", 61)).kind).toBe("notApplicable");
    expect(matchQuestion("Sind Sie schwanger?", cat, patient("w", 30)).ids).toEqual(["a_schwanger"]);
  });
  it("leere Eingabe → none ohne Vorschläge", () => {
    expect(matchQuestion("  ?! ", cat, patient())).toEqual({ kind: "none", ids: [], suggestions: [] });
  });
});
