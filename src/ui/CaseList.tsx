import type { CaseIndexEntry } from "./data";
import { SETTING_LABELS } from "./labels";
import { getBest } from "./storage";

export function CaseList({ cases, onPick }: { cases: CaseIndexEntry[]; onPick: (id: string) => void }) {
  return (
    <main className="screen">
      <h1>Klinik-Detektiv</h1>
      <p className="muted">Übernimm den Patienten: Anamnese, Untersuchung, gezielte Diagnostik. Unnötiges kostet Punkte.</p>
      <ul className="cards">
        {cases.map((c) => {
          const best = getBest(c.id);
          return (
            <li key={c.id}>
              <button className="card" onClick={() => onPick(c.id)}>
                <div className="card-top">
                  <strong>{c.title}</strong>
                  {c.status !== "reviewed" && <span className="badge draft">ENTWURF</span>}
                </div>
                <div className="muted">
                  {SETTING_LABELS[c.setting]} · Schwierigkeit {"●".repeat(c.difficulty)}{"○".repeat(3 - c.difficulty)}
                  {best !== null && ` · Bestwert ${best}`}
                </div>
              </button>
            </li>
          );
        })}
      </ul>
    </main>
  );
}
