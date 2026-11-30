/**
 * Freitext-Anamnese (docs/SPEC.md §9): regelbasierte Stichworterkennung. Pure, ohne DOM.
 * Algorithmus exakt nach §9.2, nicht "verbessern".
 */
import Fuse from "fuse.js";
import type { AnamnesisCatalogItemT, CaseT } from "../../schema/index";
import { appliesToPatient } from "./resolve";

export type MatchKind = "hits" | "none" | "tooMany" | "notApplicable";
export interface MatchResult {
  kind: MatchKind;
  /** Erkannte Item-IDs, Score absteigend (nur bei kind "hits"). */
  ids: string[];
  /** Bis zu 3 Frage-Vorschläge (nur bei kind "none"). */
  suggestions: string[];
}

export const MAX_HITS = 3;
export const MAX_SUGGESTIONS = 3;

// ---------- 1. Normalisieren ----------
export function normalize(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss")
    .replace(/[^a-z0-9]/g, " ")
    .split(" ")
    .filter(Boolean);
}

// ---------- Musterparser ----------
interface Alt { tokens: string[]; exact: boolean; len: number }
interface Group { exclude: boolean; alts: Alt[] }
export type Pattern = Group[];

export function parsePattern(src: string): Pattern {
  return src.split(" + ").map((raw) => {
    let g = raw.trim();
    const exclude = g.startsWith("!");
    if (exclude) g = g.slice(1);
    const alts = g
      .split("|")
      .map((a) => {
        let alt = a.trim();
        const exact = alt.startsWith("=");
        if (exact) alt = alt.slice(1);
        const tokens = normalize(alt);
        return { tokens, exact, len: tokens.join(" ").length };
      })
      .filter((a) => a.tokens.length > 0);
    return { exclude, alts };
  });
}

// ---------- 2. Token-Treffer ----------
export function levenshtein(a: string, b: string): number {
  const m = a.length, n = b.length;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[n]!;
}

function tokenMatches(tok: string, alt: string, exact: boolean): boolean {
  if (exact) return tok === alt;
  if (tok.startsWith(alt)) return true;
  return alt.length >= 7 && tok.slice(0, 2) === alt.slice(0, 2) && levenshtein(tok.slice(0, alt.length), alt) <= 1;
}

/** Alternative trifft, wenn ihre Tokens direkt aufeinanderfolgend in der Eingabe stehen. */
function altMatches(alt: Alt, toks: string[]): boolean {
  for (let i = 0; i + alt.tokens.length <= toks.length; i++) {
    if (alt.tokens.every((t, k) => tokenMatches(toks[i + k]!, t, alt.exact))) return true;
  }
  return false;
}

// ---------- 3. Scoring ----------
/** Musterscore oder null (kein Treffer / Ausschluss getroffen). */
export function scorePattern(p: Pattern, toks: string[]): number | null {
  let score = 0;
  for (const g of p) {
    const hit = g.alts.filter((a) => altMatches(a, toks));
    if (g.exclude) {
      if (hit.length > 0) return null;
    } else {
      if (hit.length === 0) return null;
      score += Math.max(...hit.map((a) => a.len));
    }
  }
  return score;
}

const parsed = new WeakMap<AnamnesisCatalogItemT, Pattern[]>();
const patternsOf = (item: AnamnesisCatalogItemT): Pattern[] => {
  let p = parsed.get(item);
  if (!p) { p = item.match.map(parsePattern); parsed.set(item, p); }
  return p;
};

export function scoreItem(item: AnamnesisCatalogItemT, toks: string[]): number | null {
  let best: number | null = null;
  for (const p of patternsOf(item)) {
    const s = scorePattern(p, toks);
    if (s !== null && (best === null || s > best)) best = s;
  }
  return best;
}

// ---------- Hauptfunktion (§9.2 Schritte 4–10, ohne Zeit-/Zustandslogik) ----------
export function matchQuestion(
  input: string,
  catalog: AnamnesisCatalogItemT[],
  patient: CaseT["patient"],
  askedIds: string[] = [],
): MatchResult {
  const toks = normalize(input);
  const scored = catalog
    .map((item, order) => ({ item, order, score: toks.length ? scoreItem(item, toks) : null }))
    .filter((x): x is { item: AnamnesisCatalogItemT; order: number; score: number } => x.score !== null);

  // 4. nur sichtbare Items
  const visible = scored.filter((x) => appliesToPatient(x.item.appliesTo, patient));
  // 8. Treffer, aber nur unsichtbare Items
  if (visible.length === 0 && scored.length > 0) return { kind: "notApplicable", ids: [], suggestions: [] };

  // 5. generische Items treten zurück, sobald ein nicht-generisches trifft
  const specific = visible.filter((x) => !x.item.generic);
  const hits = (specific.length > 0 ? specific : visible).sort((a, b) => b.score - a.score || a.order - b.order);

  // 6. zu viele Treffer
  if (hits.length > MAX_HITS) return { kind: "tooMany", ids: [], suggestions: [] };
  if (hits.length > 0) return { kind: "hits", ids: hits.map((h) => h.item.id), suggestions: [] };

  // 7. kein Treffer: Vorschläge unter sichtbaren, noch nicht gefragten Items
  const pool = catalog.filter((i) => appliesToPatient(i.appliesTo, patient) && !askedIds.includes(i.id));
  const suggestions =
    toks.length === 0
      ? []
      : new Fuse(pool, { keys: ["text"], threshold: 0.5, ignoreLocation: true, ignoreDiacritics: true, minMatchCharLength: 3 })
          .search(input.trim(), { limit: MAX_SUGGESTIONS })
          .map((r) => r.item.id);
  return { kind: "none", ids: [], suggestions };
}

// ---------- Selbsttest (§9.5): jeder Fragetext erkennt sich selbst ----------
export function patientFor(item: AnamnesisCatalogItemT): CaseT["patient"] {
  const a = item.appliesTo;
  const age = Math.min(a?.maxAge ?? 110, Math.max(a?.minAge ?? 0, 30));
  return {
    displayName: "Test", age, sex: a?.sex ?? "w", chiefComplaint: "", intro: "",
    vitals: { hr: 0, bpSys: 0, bpDia: 0, spo2: 0, rr: 0, temp: 0 },
  };
}

export function matcherSelfTest(catalog: AnamnesisCatalogItemT[]): string[] {
  const errors: string[] = [];
  for (const item of catalog) {
    const r = matchQuestion(item.text, catalog, patientFor(item));
    if (!(r.kind === "hits" && r.ids.includes(item.id))) {
      errors.push(`${item.id}: Fragetext „${item.text}“ erkennt sich nicht selbst (Ergebnis: ${r.kind}${r.ids.length ? ` ${r.ids.join(",")}` : ""})`);
    }
  }
  return errors;
}
