/** Alle Zahlen aus docs/SPEC.md. Dürfen getunt werden (nie die Fallinhalte). */
export const CONFIG = {
  /** SPEC §6: Entwürfe im Produktiv-Build mit Banner zeigen. Milan entscheidet vor dem öffentlichen Teilen. */
  SHOW_DRAFTS: true,
  /** Platzhalter für den Feedback-Link im Footer (Etappe 4). */
  FEEDBACK_URL: "" as string,

  anamnesisMin: 1,
  hypothesisMin: 1,

  /** §4.9 Gewichte */
  weights: { anamnese: 0.15, diagnose: 0.3, kritisch: 0.2, therapie: 0.15, effizienz: 0.2 },
  /** §4.2 */
  diagnose: { finalShare: 0.7, ddShare: 0.3, firstHypothesisBonus: 5 },
  /** §4.3 */
  kritisch: { late: 0.5 },
  /** §4.4 */
  therapie: { requiredShare: 0.7, indicatedShare: 0.3, unnecessaryPenalty: 10 },
  /** §4.5 */
  effizienz: {
    fullAtRatio: 1.2,
    zeroAtRatio: 3.0,
    floors: { cost: 30, time: 10, radiation: 0.5 },
    budgetPenalty: 10,
  },
  /** §4.6 */
  caps: { critical: 74, criticalPenalty: 25, harmful: 50 },
  /** §4.8 */
  shotgun: { perItem: 2, max: 20 },
  /** §4.9 */
  labels: [
    { min: 90, label: "Oberarzt-Niveau" },
    { min: 75, label: "Solide" },
    { min: 60, label: "Ausbaufähig" },
    { min: 0, label: "Nochmal üben" },
  ],
  /** §5.5: mittlere natürliche Strahlenexposition pro Jahr in Deutschland (mSv) */
  naturalMSvPerYear: 2.1,
} as const;
