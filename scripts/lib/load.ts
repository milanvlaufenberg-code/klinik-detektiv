/** Gemeinsamer Loader: YAML laden und gegen schema/index.ts validieren (Build, Lint, Tests). */
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { load as yamlLoad } from "js-yaml";
import { z } from "zod";
import {
  AnamnesisCatalogItem, Case, CaseT, CatalogsT, DiagnosisCatalogItem,
  DiagnosticCatalogItem, ExamCatalogItem, TherapyCatalogItem,
} from "../../schema/index";

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const CATALOG_DIR = join(ROOT, "content/catalog");
const CASES_DIR = join(ROOT, "content/cases");

export class ContentError extends Error {}

function readYaml(file: string): unknown {
  try {
    return yamlLoad(readFileSync(file, "utf8"));
  } catch (e) {
    throw new ContentError(`${file}: YAML nicht lesbar: ${(e as Error).message}`);
  }
}

function parse<T extends z.ZodType>(schema: T, data: unknown, file: string): z.infer<T> {
  const r = schema.safeParse(data);
  if (r.success) return r.data;
  const lines = r.error.issues.map((i) => `  ${file} › ${i.path.join(".") || "(Wurzel)"}: ${i.message}`);
  throw new ContentError(`Schema-Fehler:\n${lines.join("\n")}`);
}

export function loadCatalogs(): CatalogsT {
  const f = (name: string) => join(CATALOG_DIR, name);
  return {
    anamnesis: parse(z.array(AnamnesisCatalogItem), readYaml(f("anamnese.yaml")), "catalog/anamnese.yaml"),
    exam: parse(z.array(ExamCatalogItem), readYaml(f("untersuchung.yaml")), "catalog/untersuchung.yaml"),
    diagnostics: parse(z.array(DiagnosticCatalogItem), readYaml(f("diagnostik.yaml")), "catalog/diagnostik.yaml"),
    diagnoses: parse(z.array(DiagnosisCatalogItem), readYaml(f("diagnosen.yaml")), "catalog/diagnosen.yaml"),
    therapies: parse(z.array(TherapyCatalogItem), readYaml(f("therapie.yaml")), "catalog/therapie.yaml"),
  };
}

export function loadCases(): CaseT[] {
  return readdirSync(CASES_DIR)
    .filter((n) => n.endsWith(".yaml"))
    .sort()
    .map((n) => parse(Case, readYaml(join(CASES_DIR, n)), `cases/${n}`));
}

const MatcherCase = z.object({
  q: z.string(),
  expect: z.array(z.string()),
  sex: z.enum(["m", "w"]).optional(),
  age: z.number().int().optional(),
}).strict();
export type MatcherCaseT = z.infer<typeof MatcherCase>;

export function loadMatcherCorpus(): MatcherCaseT[] {
  return parse(z.array(MatcherCase), readYaml(join(ROOT, "content/anamnese-matcher-tests.yaml")), "content/anamnese-matcher-tests.yaml");
}
