/** YAML (content/) → validiertes JSON (public/data/). Exit 1 bei Fehler. */
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { ContentError, ROOT, loadCases, loadCatalogs } from "./lib/load";

const OUT = join(ROOT, "public/data");

try {
  const catalogs = loadCatalogs();
  const cases = loadCases();

  const ids = new Set<string>();
  for (const c of cases) {
    if (ids.has(c.id)) throw new ContentError(`Doppelte Fall-ID: ${c.id}`);
    ids.add(c.id);
  }

  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(join(OUT, "cases"), { recursive: true });
  writeFileSync(join(OUT, "catalogs.json"), JSON.stringify(catalogs));
  for (const c of cases) writeFileSync(join(OUT, "cases", `${c.id}.json`), JSON.stringify(c));
  writeFileSync(
    join(OUT, "index.json"),
    JSON.stringify(
      cases.map((c) => ({
        id: c.id, title: c.meta.title, setting: c.meta.setting,
        difficulty: c.meta.difficulty, status: c.status,
      })),
    ),
  );
  console.log(`✓ ${cases.length} Fälle, ${Object.values(catalogs).reduce((n, a) => n + a.length, 0)} Katalogeinträge → public/data/`);
} catch (e) {
  console.error(e instanceof ContentError ? e.message : e);
  process.exit(1);
}
