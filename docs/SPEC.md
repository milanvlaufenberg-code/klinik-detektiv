# Klinik-Detektiv: Spezifikation Spielmechanik & Bewertung

Verbindliche Vorgabe für `src/engine/`. Datenformat: `schema/index.ts`. Fälle: `content/cases/`.
Die Zahlenwerte unten sind **Startwerte**. Sie liegen zentral in `src/engine/config.ts` und dürfen getunt werden, falls die Pflicht-Tests (§7) es verlangen. **Fallinhalte werden dafür nie geändert.**

## 1. Spielablauf

1. **Fallstart:** Name, Alter, Geschlecht, `chiefComplaint`, `intro`, Vitalwerte, Setting. Spieluhr = 0.
2. **Freie Exploration** in drei Reitern: Anamnese · Untersuchung · Diagnostik. Zurückspringen ist jederzeit möglich.
   - **Anamnese:** **Freitext-Gespräch** (§9). Spieler tippt Fragen, der Patient antwortet (Fall-Override oder `defaultAnswer`). **+1 min je erkannter Frage.** Optional „Fragenliste“-Modus (Einstellung, Standard aus).
   - **Untersuchung:** Region → Maßnahme. Klick → Befund. **+`durationMin`.**
   - **Diagnostik:** nach Kategorie gruppiert, mit Kosten, Dauer und Strahlung sichtbar. Klick → Ergebnis wird sofort angezeigt, mit dem Vermerk „Ergebnis nach X min“. **+`consultMin`.**
   - Einträge mit `appliesTo`, die nicht zum Patienten passen, werden **ausgeblendet**.
   - Jede Aktion nur einmal. Bereits Gefragtes bleibt sichtbar im „Akte“-Verlauf.
3. **Hypothesen-Schritt (Pflicht):** 1 bis `maxHypotheses` Diagnosen aus `diagnosen.yaml` (Fuzzy-Suche inkl. Synonyme). **+1 min.**
   - Gesperrt bis dahin: alle Diagnostik **außer** `preHypothesis: true` (EKG, BZ), und der Abschluss.
   - Hypothesen können später geändert werden. Für die Bewertung zählt das **erste** abgegebene Set (Schutz vor Durchprobieren). Das letzte Set wird nur angezeigt.
4. **Abschluss:** genau **eine** Enddiagnose (Fuzzy-Suche) + Therapien (Mehrfachauswahl; Kategorie `disposition` = genau eine Auswahl, Pflicht).
5. **Auswertung** (§5).

## 2. Defaults (was gilt, wenn der Fall nichts sagt)

| Bereich | Nicht im Fall erwähnt → |
|---|---|
| Anamnese | `defaultAnswer`, Relevanz `neutral` |
| Untersuchung | `defaultFinding`, Relevanz `neutral` |
| Diagnostik | `defaultResult`, Level `unnecessary`, Erklärung: „In dieser Konstellation ohne Indikation.“ |
| Therapie | Level `unnecessary`, Erklärung: „In dieser Situation nicht angezeigt.“ |

## 3. Zeitmodell

- **Spieluhr (`clock`)** = Arztzeit: Summe aus Anamnese (1), Untersuchung (`durationMin`), Diagnostik (`consultMin`) und Hypothesen-Schritt (1).
- **Anordnungszeit** einer Diagnostik = `clock` **vor** der Aktion.
- **Ergebniszeit** = Anordnungszeit + `resultDelayBySetting[setting] ?? resultDelayMin`.
- **Entscheidungszeit (`decisionTime`)** = max(`clock` bei Abschluss, späteste Ergebniszeit aller angeforderten Diagnostik). Labore laufen also parallel, und in der Praxis kostet ein Labor einen Tag.
- **Frist (`deadlineMin`):** erfüllt, wenn die Anordnungszeit ≤ `deadlineMin` ist. Gruppen-Fristen gelten für das erste angeforderte Gruppenmitglied.
- **`timeBudgetMin`** (optional, weich): Fortschrittsbalken der Spieluhr. Überschreitung → −10 im Effizienz-Score (§4.5), keine Sperre.

## 4. Bewertung: fünf Dimensionen (je 0–100)

### 4.1 Anamnese & Untersuchung (Gewicht 15 %)
`= 100 × (erledigte key-Items) / (alle key-Items in anamnesis + exam)`. Irrelevante Fragen kosten nur Zeit. **Ausnahme `inRecord: true`:** Informationen, die schon in der Akte stehen (Beschwerde, Intro, Vitalwerte), zählen weder als Pflicht noch als „verpasst“.

### 4.2 Diagnose & Differentialdiagnosen (Gewicht 30 %)
- **Enddiagnose (70 % der Dimension):** = `solution.diagnosis` → 1,0 · in `acceptedDiagnoses` → deren Gewicht · sonst 0.
- **DD-Abdeckung (30 % der Dimension):** Anteil der `differentials` mit `mustConsider: true`, die **bedacht** wurden. Bedacht = im ersten Hypothesen-Set **oder** mindestens eine `ruledOutBy`-Aktion durchgeführt. Ohne mustConsider-DDs zählt dieser Teil voll.
- Bonus +5 (max. 100), wenn die richtige Diagnose bereits im ersten Hypothesen-Set stand.

### 4.3 Kritische Maßnahmen (Gewicht 20 %)
Einheiten = alle Diagnostik-Einträge mit `level: essential` + alle `diagnosticGroups`.
- Erledigt und fristgerecht und `requires` erfüllt → 1,0
- Erledigt, aber zu spät oder ohne Voraussetzung → 0,5
- Nicht erledigt → 0 **und kritischer Fehler** (§4.6)

Keine Einheiten → Dimension = 100.

### 4.4 Therapie (Gewicht 15 %)
- **Pflicht (70 %):** Anteil erfüllter Einheiten (Therapie `essential` + `therapyGroups`). Fehlend → **kritischer Fehler**.
- **Sinnvolles (30 %):** Anteil der gewählten `indicated` an allen `indicated`, die **nicht** in einer Gruppe stecken (Gruppenmitglieder zählen nur über die Gruppe).
- **Abzug:** −10 je gewählter `unnecessary`-Therapie (Untergrenze 0).

### 4.5 Effizienz (Gewicht 20 %)
Mittelwert aus drei Teil-Scores, danach **× Enddiagnose-Faktor** aus §4.2 (effizient falsch liegen ist kein Verdienst) und **× K/100** aus §4.3 (effizient, weil Kritisches fehlt, ist kein Verdienst). Referenzwerte = Simulation des Golden Path (§7.3):

`ratio = ist / max(referenz, floor)` → Score 100 bei ratio ≤ 1,2 · 0 bei ratio ≥ 3,0 · linear dazwischen.

| Teil | Ist-Wert | Floor |
|---|---|---|
| Kosten | Summe `costEur` aller angeforderten Diagnostik | 30 € |
| Zeit | `decisionTime` | 10 min |
| Strahlung | Summe `radiationMSv` | 0,5 mSv |

Dazu −10, falls `timeBudgetMin` überschritten (Untergrenze 0).

### 4.6 Sicherheit: kritische Fehler und schädliche Maßnahmen (nach Gewichtung)
- **Kritischer Fehler** = fehlendes essential/Gruppe in Diagnostik oder Therapie. Je Fehler **−25 Punkte** (`caps.criticalPenalty`), danach Gesamt ≤ **74** (`caps.critical`, nie „Solide“ mit kritischem Fehler). Der Wert streut so mit der übrigen Leistung statt immer bei einer festen Zahl zu landen.
- Mindestens eine **`harmful`**-Aktion (Diagnostik oder Therapie) → Gesamt ≤ **50**.
- Beides gleichzeitig: erst Abzug, dann beide Deckel (also ≤ 50). Jeder Deckel/Abzug wird in der Auswertung **rot mit Begründung** angezeigt.

### 4.7 Abwertung durch `requires`
Wird eine Diagnostik **vor** ihrer Voraussetzung angefordert, gilt sie als eine Stufe niedriger (essential→indicated, indicated→acceptable, acceptable→unnecessary). Die Erklärung erwähnt die Voraussetzung.

### 4.8 Schrotschuss-Malus
−2 Gesamtpunkte je angeforderter Diagnostik mit (effektivem) Level `unnecessary`, maximal −20. Wird vor den Deckeln abgezogen.

### 4.9 Gesamtnote
`gesamt = 0,15·A + 0,30·D + 0,20·K + 0,15·T + 0,20·E − Malus`, Untergrenze 0, danach Deckel. Labels: ≥ 90 „Oberarzt-Niveau“ · ≥ 75 „Solide“ · ≥ 60 „Ausbaufähig“ · < 60 „Nochmal üben“.

## 5. Auswertungsbildschirm

1. Gesamtnote + Label + ggf. rote Deckel-Banner.
2. Fünf Dimensionsbalken.
3. **Ampel-Liste** aller Diagnostik- und Therapie-Aktionen des Spielers: Level-Farbe (essential/indicated grün, acceptable grau, unnecessary orange, harmful rot), Erklärung, Quelle (`meta.sources[].label`).
4. **Verpasst:** fehlende essential/Gruppen und nicht gefragte key-Items, jeweils mit Erklärung.
5. **Schrotschuss-Index:** „Du hast N Untersuchungen angefordert, der Musterweg brauchte M.“ Dazu Kosten, Zeit und Strahlung im Vergleich zum Musterweg (Strahlung zusätzlich als „≈ X Monate natürliche Strahlung“, 2,1 mSv/Jahr).
6. DD-Abdeckung: welche gefährlichen DDs bedacht bzw. übersehen wurden, mit `ruledOutBy`.
7. Musterweg (`referencePath`) als Liste.
8. `debrief` (Markdown).
9. Hinweis: „Lernspiel. Keine Behandlungsempfehlung. Fälle sind fiktiv.“

## 6. Fallstatus & Sichtbarkeit

- Produktiv-Build: nur `status: reviewed`.
- Dev-Modus (`npm run dev` oder `?drafts=1` nur im Dev-Build): auch `draft`/`in_review`, mit gelbem Banner „ENTWURF – medizinisch ungeprüft“.
- **Ausnahme MVP-Testphase:** Solange kein Fall `reviewed` ist, darf der Produktiv-Build Entwürfe **mit Banner** zeigen. Schalter: `SHOW_DRAFTS` in `config.ts`, Standard `true`, **Milan entscheidet vor dem öffentlichen Teilen**.

## 7. Pflicht-Tests (Vitest)

Für **jeden** Fall automatisch:
1. **Schema-Test:** Fall + Kataloge bestehen Zod.
2. **Lint-Test:** alle IDs existieren; `appliesTo` passt zum Patienten; jede `referencePath`-Diagnostik ist `essential`/`indicated` oder Gruppenmitglied; jedes essential steht im `referencePath`; `requires`-Ziele existieren.
3. **Golden Path:** `referencePath` in Reihenfolge abspielen (Hypothesen = richtige Diagnose + die ersten mustConsider-DDs bis `maxHypotheses`, abgegeben direkt vor der ersten nicht-`preHypothesis`-Diagnostik), Abschluss mit richtiger Diagnose + allen essential-Therapien + allen indicated-Therapien **außerhalb** von Gruppen + dem jeweils ersten Mitglied jeder `therapyGroup` → **≥ 90**, kein Deckel, alle Fristen erfüllt.
4. **Schrotschuss:** alle Anamnese- und Untersuchungs-Items + **alle** Diagnostik + richtige Diagnose + Golden-Path-Therapie → **≤ 70**.
5. **Minimal-Spieler:** keine Anamnese, keine Diagnostik, falsche Diagnose → **≤ 30**.

Zusätzlich Unit-Tests für Zeitmodell, Fristen, `requires`-Abwertung, Gruppen und Deckel.

## 8. Lint-Report (`npm run lint:cases`)

Gibt pro Fall aus (für die ärztliche Prüfung, kein Fehler):
- welche **Anamnese-Defaults der Kategorie `leitsymptom`** greifen (meist ein Versäumnis des Autors)
- welche Diagnostik nur `defaultResult` hat, obwohl sie typischerweise auffällig wäre (Liste zum Gegenlesen)
- `meta.review.openQuestions`

## 9. Freitext-Anamnese (Stichworterkennung)

Regelbasiert, deterministisch, offline. Kein LLM. Modul: `src/engine/matcher.ts` (pure, ohne DOM). Ergebnis ist eine Liste von Anamnese-IDs → je ID eine normale `ask`-Aktion. **Bewertung und Engine bleiben unverändert.**

### 9.1 Musterformat (`match` in `content/catalog/anamnese.yaml`)
- Ein Item hat 1+ Muster. Ein Muster = Gruppen, getrennt durch ` + ` (alle müssen zutreffen).
- Gruppe = Alternativen, getrennt durch `|` (eine reicht). Gruppe mit führendem `!` = **Ausschluss** (Muster greift nicht, wenn eine Alternative vorkommt).
- Alternative = ein Wort oder eine Phrase (mehrere Wörter, müssen **direkt aufeinander** folgen).
- Wortvergleich: **Präfix** (`strahl` trifft „strahlt“). `=wort` = exakter Token.
- `generic: true` (allgemeine Leitsymptom-Fragen) treten zurück, sobald ein nicht-generisches Item trifft („Seit wann haben Sie Fieber?“ → nur `a_fieber`).

### 9.2 Algorithmus (Referenz, gegen den Testkorpus validiert)
1. **Normalisieren** (Eingabe und Muster gleich): Kleinbuchstaben · ä→ae, ö→oe, ü→ue, ß→ss · alles außer `[a-z0-9]` → Leerzeichen · an Leerzeichen splitten.
2. **Token-Treffer:** exakt (`=`) → `tok == alt`; sonst `tok.startsWith(alt)`; sonst **Tippfehler-Toleranz** nur wenn `alt.length ≥ 7` **und** die ersten 2 Buchstaben gleich sind **und** `levenshtein(tok.slice(0, alt.length), alt) ≤ 1`.
3. **Musterscore** = Summe der Zeichenlänge der jeweils längsten getroffenen Alternative je positiver Gruppe. Nicht getroffen oder Ausschluss getroffen → kein Treffer. Itemscore = Maximum über seine Muster.
4. Nur Items, die für den Patienten sichtbar sind (`appliesTo`).
5. Gibt es Treffer mit `generic: false`, alle generischen verwerfen.
6. **> 3 Treffer** → keine Antwort, Patient: „Eins nach dem anderen, bitte.“ (0 min).
7. **0 Treffer** → Patient: „Wie meinen Sie das?“ + bis zu 3 **Vorschläge** (Fuse.js-Suche der Eingabe gegen `text` aller sichtbaren, noch nicht gefragten Items). Klick auf Vorschlag = diese Frage stellen. 0 min für den Fehlversuch.
8. Treffer, aber nur unsichtbare Items (z. B. Mann fragt nach Schwangerschaft) → „Das betrifft mich nicht.“ (0 min).
9. Bereits gefragtes Item → Antwort erneut zeigen, Vermerk „(schon gefragt)“, 0 min.
10. Jeder neue Treffer → `ask`-Aktion (+1 min), Antworten in Trefferreihenfolge (Score absteigend).

### 9.3 UI
Chat-Verlauf (Arzt-/Patienten-Blasen) mit Eingabefeld unten (mobile Tastatur, Enter = senden). Erkannte Frage als kleiner grauer Hinweis über der Antwort („verstanden als: Seit wann haben Sie die Beschwerden?“), damit Fehlerkennungen sichtbar sind. Hilfe-Text: „Fragen Sie wie im echten Gespräch, am besten eine Frage pro Nachricht.“ Die Akte zeigt die erkannten Fragen.

### 9.4 Nicht verstandene Fragen
Unerkannte Eingaben in `localStorage` sammeln (kein Netzwerk). In der Auswertung: „Der Patient hat N Fragen nicht verstanden“ + Button „Liste kopieren“ (für Milan, um Muster zu verbessern).

### 9.5 Tests
`content/anamnese-matcher-tests.yaml` (q, expect, optional sex/age): Vitest-Test über alle Einträge, **100 % müssen bestehen**. Zusätzlich: jedes Katalog-Item hat ≥ 1 Muster (Schema), und der **Fragetext jedes Items** (`text`) muss sich selbst erkennen (Selbsttest), sonst Lint-Fehler.
