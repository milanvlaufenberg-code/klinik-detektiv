# Neue Fälle erstellen & prüfen

## Prozess
1. **Steckbrief (½ Seite):** Lernziele, Setting, Diagnose, 3–5 DDs (davon gefährliche als `mustConsider`), Leitlinie mit Version.
2. **Entwurf** als `content/cases/NN-kurzname.yaml`, `status: draft`. Vorlage: ein bestehender Fall.
   - Mit KI erlaubt, aber auf Basis eigener Leitlinien-Auszüge. **Nichts aus AMBOSS, CASUS, Altfällen.**
   - Jede `explanation` zu essential/harmful sollte eine `source` haben.
   - Unsicherheiten als `meta.review.openQuestions` notieren, nicht still entscheiden.
3. **Automatisch:** `npm run check` (Schema, Lint, Golden Path, Schrotschuss, Minimal-Spieler).
4. **Testspiel:** selbst + ein Kommilitone **blind**. Lösbar? Hat das Menü etwas verraten? Fühlt sich die Note fair an?
5. **Ärztliche Prüfung** mit `npm run review-sheet -- <fall-id>` (druckbares HTML), nie anhand des YAML.
6. **Freigabe:** `status: reviewed`, `meta.review.reviewer`/`date` gesetzt, offene Fragen geklärt.
7. **Re-Review**, wenn sich die zitierte Leitlinie ändert.

## Checkliste ärztliche Prüfung
- [ ] Befunde in sich stimmig (Vitalwerte ↔ Labor ↔ EKG ↔ Bildgebung ↔ Klinik)
- [ ] Laborwerte mit Einheit und plausiblen Normbereichen
- [ ] Indikationsstufen entsprechen der aktuellen Leitlinie (Version notiert)
- [ ] Fristen (`deadlineMin`) realistisch und leitliniengerecht
- [ ] `harmful` ist wirklich schädlich, nicht nur unnötig
- [ ] Alle gefährlichen DDs enthalten und als `mustConsider` markiert
- [ ] Greifende Defaults (Lint-Report) widersprechen dem Fall nicht
- [ ] Erklärungen korrekt, knapp, ohne Übertreibung
- [ ] Musterweg ist so, wie es eine gute Ärztin machen würde
- [ ] Niveau passt (Beginn klinischer Abschnitt)
- [ ] Keine fremden Fallinhalte übernommen
- [ ] Alle `openQuestions` beantwortet
