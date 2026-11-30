# Klinik-Detektiv: Regeln für Claude Code

Klinik-Trainer als Spiel: Fallvignetten durchspielen (Anamnese → Untersuchung → Hypothesen → Diagnostik → Diagnose/Therapie → Auswertung). Spaß- und Lernprojekt von Milan (Medizinstudent), wird Kommilitonen gezeigt. Keine Monetarisierung.

**Vault-Kontext (Konzept, Entscheidungen, Roadmap):** `/Users/milanvonlaufenberg/Vault/Milans AI Brain/02 AI OS/03 Projects/Klinik-Detektiv/`

## Harte Regeln
1. **Medizinische Inhalte nie ändern.** `content/` (Kataloge + Fälle) stammt von Milan/Opus und wird ärztlich geprüft. Keine Levels, Befunde, Erklärungen, Defaults anfassen. Bei Problemen (Lint-Fehler, Test unerfüllbar): stoppen und als Frage an Milan melden. Erlaubt: rein technische Fixes (Tippfehler in IDs nach Rückfrage). **Ausnahme:** `match`-Muster in `content/catalog/anamnese.yaml` und Einträge in `content/anamnese-matcher-tests.yaml` darf Claude ergänzen/schärfen (Sprache, keine Medizin). Antworten, Defaults und Fragetexte bleiben tabu.
2. **Kein LLM, kein Backend, kein Tracking zur Laufzeit.** Statische Web-App, alles offline-fähig.
3. **`schema/index.ts` ist die Single Source of Truth.** Typen daraus ableiten (`z.infer`), nie parallel definieren. Schema-Änderungen nur mit Begründung im Commit.
4. **`src/engine/` ist reines TypeScript** (kein DOM, kein React). Pure Functions: `applyAction(state, action, ctx) → state`, `score(state, ctx) → Report`. Alle Zahlen aus `docs/SPEC.md` in `src/engine/config.ts`.
5. **UI enthält keine Spiellogik**, nur Darstellung und Dispatch.
6. **Tests vor Merge:** `npm run check` muss grün sein (siehe `docs/SPEC.md` §7).
7. **Deutsch** in UI und Commits. Mobile-first (iPhone-SE-Breite muss funktionieren).
8. **Minimal halten.** Keine Features außerhalb von `docs/SPEC.md` ohne Rückfrage.

## Stack
Vite · TypeScript (strict) · React · Zod v4 (`z.partialRecord` wird genutzt) · Fuse.js (Diagnose-/Therapiesuche) · js-yaml (nur Build) · Vitest. Styling: schlichtes CSS oder Tailwind, keine schwere UI-Library. Hosting: GitHub Pages (statisch).

## Struktur
```
content/catalog/   globale Kataloge (YAML)        ← nicht ändern
content/cases/     Fälle (YAML)                   ← nicht ändern
schema/            Zod-Schema
scripts/           build-content.ts (YAML→public/data/*.json), lint-cases.ts, review-sheet.ts
src/engine/        Spiellogik + Bewertung (pure)
src/ui/            React-Komponenten
tests/             Vitest
docs/              SPEC.md (verbindlich), FALL-ERSTELLUNG.md
```

## Befehle (Ziel)
`npm run dev` · `npm run build` (inkl. build-content) · `npm run check` (tsc + lint:cases + vitest) · `npm run lint:cases` · `npm run review-sheet -- <fall-id>`
