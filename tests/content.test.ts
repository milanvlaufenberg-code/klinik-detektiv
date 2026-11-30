import { describe, expect, it } from "vitest";
import { loadCases, loadCatalogs } from "../scripts/lib/load";
import { lintCase } from "../scripts/lib/lint";

const catalogs = loadCatalogs(); // wirft bei Schema-Fehler (SPEC §7.1)
const cases = loadCases();

describe("Content", () => {
  it("hat Fälle", () => expect(cases.length).toBeGreaterThan(0));
  it("Fall-IDs sind eindeutig", () => expect(new Set(cases.map((c) => c.id)).size).toBe(cases.length));
  for (const c of cases) {
    describe(c.id, () => {
      it("besteht das Schema (§7.1)", () => expect(c.schemaVersion).toBe(1));
      it("besteht den Lint (§7.2)", () => expect(lintCase(c, catalogs).errors).toEqual([]));
    });
  }
});
