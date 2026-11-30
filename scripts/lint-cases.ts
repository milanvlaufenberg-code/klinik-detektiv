/** npm run lint:cases: Fehler → Exit 1; Report (SPEC §8) zum Gegenlesen. */
import { ContentError, loadCases, loadCatalogs } from "./lib/load";
import { lintCase } from "./lib/lint";
import { matcherSelfTest } from "../src/engine/matcher";

try {
  const cat = loadCatalogs();
  const cases = loadCases();
  let failed = 0;
  const selfErrors = matcherSelfTest(cat.anamnesis);
  if (selfErrors.length) {
    console.log("\n── Anamnese-Matcher Selbsttest ✗");
    for (const e of selfErrors) console.log(`  FEHLER ${e}`);
    failed += selfErrors.length;
  } else console.log(`✓ Anamnese-Matcher Selbsttest (${cat.anamnesis.length} Items)`);
  for (const c of cases) {
    const { errors, report } = lintCase(c, cat);
    console.log(`\n── ${c.id} [${c.status}] ${errors.length ? "✗" : "✓"}`);
    for (const e of errors) console.log(`  FEHLER ${e}`);
    failed += errors.length;
    const sec = (t: string, l: string[]) => {
      if (!l.length) return;
      console.log(`  ${t}:`);
      for (const x of l) console.log(`    - ${x}`);
    };
    sec("Anamnese-Defaults (leitsymptom) greifen", report.leitsymptomDefaults);
    sec("Diagnostik nur mit defaultResult (zum Gegenlesen)", report.diagnosticsOnlyDefault);
    sec("Offene Fragen (ärztliche Prüfung)", report.openQuestions);
  }
  if (failed) { console.error(`\n${failed} Lint-Fehler.`); process.exit(1); }
  console.log(`\n✓ ${cases.length} Fälle ohne Lint-Fehler.`);
} catch (e) {
  console.error(e instanceof ContentError ? e.message : e);
  process.exit(1);
}
