# Klinik-Detektiv

Klinik-Trainer als Browser-Spiel: Patient übernehmen, Anamnese erheben, untersuchen, Hypothesen bilden, gezielt Diagnostik anfordern, Diagnose und Therapie festlegen und dann eine Auswertung mit Erklärungen bekommen.

- Regelbasiert, ohne KI zur Laufzeit, offline-fähig, statisch gehostet.
- Fälle sind fiktiv, selbst geschrieben auf Basis von Leitlinien und ärztlich geprüft (Status je Fall).
- **Lernspiel, keine Behandlungsempfehlung.**

Spezifikation: [`docs/SPEC.md`](docs/SPEC.md) · Fälle schreiben: [`docs/FALL-ERSTELLUNG.md`](docs/FALL-ERSTELLUNG.md)

## Befehle
`npm run dev` · `npm run build` · `npm run check` (tsc + Lint + Tests) · `npm run lint:cases` · `npm run review-sheet -- <fall-id>|--all` (→ `review/<id>.html`, druckbar)

## Deploy (GitHub Pages)
Push auf `main` startet `.github/workflows/deploy.yml` (check → build → Pages). Einmalig: Repo auf GitHub anlegen, unter *Settings → Pages → Source* „GitHub Actions“ wählen, dann `git remote add origin …` und pushen. Vite nutzt `base: "./"`, die Seite läuft daher unter jedem Unterpfad.
