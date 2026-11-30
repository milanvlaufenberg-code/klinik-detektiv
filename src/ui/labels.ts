export const ANAMNESIS_LABELS: Record<string, string> = {
  leitsymptom: "Leitsymptom", begleitsymptome: "Begleitsymptome", vegetativ: "Vegetativ",
  vorerkrankungen: "Vorerkrankungen", medikamente: "Medikamente & Allergien", risikofaktoren: "Risikofaktoren",
  familie: "Familie", sozial: "Sozialanamnese", gyn: "Gynäkologisch",
};
export const REGION_LABELS: Record<string, string> = {
  allgemein: "Allgemein", kopf_hals: "Kopf & Hals", thorax_lunge: "Thorax & Lunge", herz_kreislauf: "Herz & Kreislauf",
  abdomen: "Abdomen", ruecken: "Rücken", extremitaeten: "Extremitäten", neuro: "Neurologie", urogenital: "Urogenital",
};
export const DIAG_LABELS: Record<string, string> = {
  labor: "Labor", ekg_funktion: "EKG & Funktion", bildgebung: "Bildgebung", endoskopie: "Endoskopie",
};
export const THERAPY_LABELS: Record<string, string> = {
  medikament: "Medikamente", intervention: "Interventionen", beratung: "Beratung & Sonstiges", disposition: "Disposition (genau eine)",
};
export const LEVEL_LABELS: Record<string, string> = {
  essential: "Unverzichtbar", indicated: "Indiziert", acceptable: "Vertretbar", unnecessary: "Unnötig", harmful: "Schädlich",
};
export const SETTING_LABELS: Record<string, string> = { notaufnahme: "Notaufnahme", praxis: "Hausarztpraxis" };

export function fmtMin(m: number): string {
  if (m < 60) return `${Math.round(m)} min`;
  if (m < 60 * 24) return `${Math.floor(m / 60)} h${m % 60 ? ` ${Math.round(m % 60)} min` : ""}`;
  const d = m / 1440;
  return `${Number.isInteger(d) ? d : d.toFixed(1)} ${d === 1 ? "Tag" : "Tage"}`;
}
