/**
 * Klinik-Detektiv: Daten-Schema (Single Source of Truth).
 *
 * Aufbau: Globale Kataloge (content/catalog/*.yaml) + Fälle (content/cases/*.yaml).
 * Ein Fall überschreibt nur Abweichungen von den Katalog-Defaults.
 * Semantik und Bewertung: siehe docs/SPEC.md.
 *
 * ID-Präfixe (verhindern Kollisionen in referencePath/ruledOutBy):
 *   a_ Anamnese · u_ Untersuchung · d_ Diagnostik · dx_ Diagnose · t_ Therapie
 */
import { z } from "zod";

// ---------- Basistypen ----------
const idWithPrefix = (p: string) =>
  z.string().regex(new RegExp(`^${p}[a-z0-9_]+$`), `ID muss mit "${p}" beginnen (a-z, 0-9, _)`);

export const AnamnesisId = idWithPrefix("a_");
export const ExamId = idWithPrefix("u_");
export const DiagnosticId = idWithPrefix("d_");
export const DiagnosisId = idWithPrefix("dx_");
export const TherapyId = idWithPrefix("t_");
/** Jede spielbare Aktion (Anamnese, Untersuchung, Diagnostik). */
export const ActionId = z.union([AnamnesisId, ExamId, DiagnosticId]);

export const Setting = z.enum(["notaufnahme", "praxis"]);
export const Sex = z.enum(["m", "w"]);

/** Indikationsstufe für Diagnostik und Therapie. */
export const Level = z.enum(["essential", "indicated", "acceptable", "unnecessary", "harmful"]);
/** Relevanz für Anamnese und Untersuchung. */
export const Relevance = z.enum(["key", "helpful", "neutral"]);

/** Sichtbarkeit eines Katalogeintrags (z. B. Regelblutung nur bei Frauen ≤ 55). */
export const AppliesTo = z
  .object({ sex: Sex.optional(), minAge: z.number().int().optional(), maxAge: z.number().int().optional() })
  .strict();

const SourceRef = z.string().describe("ID aus meta.sources");

// ---------- Kataloge ----------
export const AnamnesisCategory = z.enum([
  "leitsymptom", "begleitsymptome", "vegetativ", "vorerkrankungen",
  "medikamente", "risikofaktoren", "familie", "sozial", "gyn",
]);
/**
 * Freitext-Erkennung (siehe docs/SPEC.md §9). Ein Muster = AND-Gruppen, getrennt durch " + ".
 * Gruppe = Alternativen, getrennt durch "|". Alternative = Wort-Präfix oder Phrase (mehrere Wörter, aufeinanderfolgend).
 * "=wort" = exakter Token. Gruppe mit führendem "!" = Ausschluss (Muster greift nicht, wenn eine Alternative vorkommt).
 * Beispiel: "husten|hustet + !blut|auswurf"
 */
export const MatchPattern = z.string().min(2);

export const AnamnesisCatalogItem = z.object({
  id: AnamnesisId,
  category: AnamnesisCategory,
  text: z.string().min(3),
  defaultAnswer: z.string().min(1),
  appliesTo: AppliesTo.optional(),
  match: z.array(MatchPattern).min(1),
  /** Allgemeine Leitsymptom-Fragen ("Seit wann?"): treten zurück, sobald ein spezifisches Item matcht. */
  generic: z.boolean().default(false),
}).strict();

export const ExamRegion = z.enum([
  "allgemein", "kopf_hals", "thorax_lunge", "herz_kreislauf", "abdomen",
  "ruecken", "extremitaeten", "neuro", "urogenital",
]);
export const ExamCatalogItem = z.object({
  id: ExamId,
  region: ExamRegion,
  text: z.string().min(3),
  durationMin: z.number().int().min(1),
  defaultFinding: z.string().min(1),
  appliesTo: AppliesTo.optional(),
}).strict();

export const DiagnosticCategory = z.enum(["labor", "ekg_funktion", "bildgebung", "endoskopie"]);
export const DiagnosticCatalogItem = z.object({
  id: DiagnosticId,
  category: DiagnosticCategory,
  name: z.string(),
  costEur: z.number().min(0).describe("Richtwert, nicht GOÄ/EBM-genau"),
  /** Spielzeit (Arztzeit) fürs Anordnen/Durchführen, zählt auf die Spieluhr. */
  consultMin: z.number().int().min(0),
  /** Zeit bis zum Ergebnis ab Anordnung (Notaufnahme-Standard). */
  resultDelayMin: z.number().int().min(0),
  /** Abweichende Ergebniszeit je Setting (z. B. Labor in der Praxis: Folgetag). */
  resultDelayBySetting: z.partialRecord(Setting, z.number().int().min(0)).optional(),
  radiationMSv: z.number().min(0).default(0),
  /** Darf vor dem Hypothesen-Schritt angefordert werden (Sofortdiagnostik). */
  preHypothesis: z.boolean().default(false),
  defaultResult: z.string().min(1).describe("Normalbefund, wenn der Fall nichts anderes festlegt"),
  appliesTo: AppliesTo.optional(),
}).strict();

export const DiagnosisCatalogItem = z.object({
  id: DiagnosisId,
  group: z.enum(["kardio", "pulmo", "gastro", "uro_gyn", "muskuloskelettal_neuro", "sonstige"]),
  name: z.string(),
  synonyms: z.array(z.string()).default([]),
}).strict();

export const TherapyCatalogItem = z.object({
  id: TherapyId,
  category: z.enum(["medikament", "intervention", "beratung", "disposition"]),
  name: z.string(),
  synonyms: z.array(z.string()).default([]),
}).strict();

// ---------- Fall ----------
/** Steht die Information bereits in der Akte (chiefComplaint/intro/Vitalwerte)? Dann zählt sie nicht als "verpasstes" key-Item. */
const InRecord = z.boolean().default(false);

const AnamnesisEntry = z.object({
  answer: z.string().min(1),
  relevance: Relevance.default("neutral"),
  inRecord: InRecord,
  explanation: z.string().optional(),
  source: SourceRef.optional(),
}).strict();

const ExamEntry = z.object({
  finding: z.string().min(1),
  relevance: Relevance.default("neutral"),
  inRecord: InRecord,
  explanation: z.string().optional(),
  source: SourceRef.optional(),
}).strict();

const needsExplanation = (l: z.infer<typeof Level>) => l === "essential" || l === "harmful" || l === "unnecessary";

const DiagnosticEntry = z.object({
  level: Level,
  /** Fehlt result, wird defaultResult aus dem Katalog gezeigt. */
  result: z.string().optional(),
  explanation: z.string().optional(),
  /** Muss bis Spielminute X angefordert sein (nur sinnvoll bei essential). */
  deadlineMin: z.number().int().min(1).optional(),
  /** Muss vorher angefordert worden sein, sonst Abwertung um eine Stufe. */
  requires: z.array(DiagnosticId).optional(),
  source: SourceRef.optional(),
}).strict().refine((e) => !needsExplanation(e.level) || !!e.explanation, {
  message: "essential/unnecessary/harmful brauchen eine explanation",
});

const TherapyEntry = z.object({
  level: Level,
  explanation: z.string().optional(),
  source: SourceRef.optional(),
}).strict().refine((e) => !needsExplanation(e.level) || !!e.explanation, {
  message: "essential/unnecessary/harmful brauchen eine explanation",
});

/** "Eins davon ist Pflicht": Gruppe zählt als essential, Einzelteile als indicated/acceptable. */
const EssentialAnyOf = <T extends z.ZodTypeAny>(id: T) =>
  z.object({
    id: z.string().regex(/^g_[a-z0-9_]+$/),
    label: z.string(),
    anyOf: z.array(id).min(2),
    deadlineMin: z.number().int().min(1).optional(),
    explanation: z.string(),
    source: SourceRef.optional(),
  }).strict();

const Differential = z.object({
  id: DiagnosisId,
  /** Gefährliche DD, die aktiv bedacht werden muss (Hypothese ODER ruledOutBy-Aktion). */
  mustConsider: z.boolean(),
  /** Aktionen, die diese DD abgrenzen. */
  ruledOutBy: z.array(ActionId).min(1),
  note: z.string().optional(),
}).strict();

export const Case = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  schemaVersion: z.literal(1),
  status: z.enum(["draft", "in_review", "reviewed"]),
  meta: z.object({
    title: z.string(),
    setting: Setting,
    difficulty: z.number().int().min(1).max(3),
    learningGoals: z.array(z.string()).min(1),
    tags: z.array(z.string()).default([]),
    sources: z.array(z.object({
      id: z.string(),
      label: z.string(),
      version: z.string().optional(),
      url: z.string().url().optional(),
    }).strict()).min(1),
    review: z.object({
      reviewer: z.string().nullable(),
      date: z.string().nullable(),
      notes: z.string().optional(),
      /** Punkte, die der Autor ausdrücklich zur ärztlichen Prüfung markiert. */
      openQuestions: z.array(z.string()).default([]),
    }).strict(),
  }).strict(),
  patient: z.object({
    displayName: z.string(),
    age: z.number().int().min(0).max(110),
    sex: Sex,
    chiefComplaint: z.string().describe("Wörtliche Rede, 1–2 Sätze"),
    intro: z.string().describe("Szenenbeschreibung beim Fallstart"),
    vitals: z.object({
      hr: z.number(), bpSys: z.number(), bpDia: z.number(),
      spo2: z.number(), rr: z.number(), temp: z.number(),
    }).strict(),
  }).strict(),
  rules: z.object({
    /** Weiches Zeitbudget in Arztminuten (Spieluhr), z. B. Sprechstunde. */
    timeBudgetMin: z.number().int().optional(),
    maxHypotheses: z.number().int().min(1).max(5).default(3),
  }).strict(),
  anamnesis: z.record(AnamnesisId, AnamnesisEntry),
  exam: z.record(ExamId, ExamEntry),
  diagnostics: z.record(DiagnosticId, DiagnosticEntry),
  diagnosticGroups: z.array(EssentialAnyOf(DiagnosticId)).default([]),
  solution: z.object({
    diagnosis: DiagnosisId,
    /** Teilpunkte für Oberbegriffe/Nachbardiagnosen (0–1). */
    acceptedDiagnoses: z.record(DiagnosisId, z.number().min(0).max(1)).default({}),
    differentials: z.array(Differential).min(2),
    therapy: z.record(TherapyId, TherapyEntry),
    therapyGroups: z.array(EssentialAnyOf(TherapyId)).default([]),
    /** Musterweg: Basis für Effizienz-Score und Golden-Path-Test. */
    referencePath: z.array(ActionId).min(3),
    debrief: z.string().describe("Markdown-Fallbesprechung"),
  }).strict(),
}).strict();

export type CaseT = z.infer<typeof Case>;
export type LevelT = z.infer<typeof Level>;
export type AnamnesisCatalogItemT = z.infer<typeof AnamnesisCatalogItem>;
export type ExamCatalogItemT = z.infer<typeof ExamCatalogItem>;
export type DiagnosticCatalogItemT = z.infer<typeof DiagnosticCatalogItem>;
export type DiagnosisCatalogItemT = z.infer<typeof DiagnosisCatalogItem>;
export type TherapyCatalogItemT = z.infer<typeof TherapyCatalogItem>;

export const Catalogs = z.object({
  anamnesis: z.array(AnamnesisCatalogItem),
  exam: z.array(ExamCatalogItem),
  diagnostics: z.array(DiagnosticCatalogItem),
  diagnoses: z.array(DiagnosisCatalogItem),
  therapies: z.array(TherapyCatalogItem),
});
export type CatalogsT = z.infer<typeof Catalogs>;
