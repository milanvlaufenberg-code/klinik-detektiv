import { useState } from "react";
import type { Action, Ctx } from "../engine";
import { SearchPicker } from "./Search";
import { THERAPY_LABELS } from "./labels";

export function Finish({
  ctx, dispatch, onBack,
}: { ctx: Ctx; dispatch: (a: Action) => string | null; onBack: () => void }) {
  const [dx, setDx] = useState<string[]>([]);
  const [th, setTh] = useState<string[]>([]);
  const [dispo, setDispo] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const cats = ["medikament", "intervention", "beratung", "disposition"] as const;
  const toggle = (id: string) => setTh((t) => (t.includes(id) ? t.filter((x) => x !== id) : [...t, id]));

  return (
    <main className="screen">
      <h2>Abschluss</h2>
      <h3>Enddiagnose</h3>
      <SearchPicker items={ctx.catalogs.diagnoses} selected={dx} max={1} onChange={setDx} placeholder="Enddiagnose suchen …" />

      <h3>Therapie & Disposition</h3>
      {cats.map((cat) => {
        const items = ctx.catalogs.therapies.filter((t) => t.category === cat);
        return (
          <fieldset key={cat} className="group">
            <legend>{THERAPY_LABELS[cat]}</legend>
            {items.map((t) =>
              cat === "disposition" ? (
                <label key={t.id} className="check"><input type="radio" name="dispo" checked={dispo === t.id} onChange={() => setDispo(t.id)} /> {t.name}</label>
              ) : (
                <label key={t.id} className="check"><input type="checkbox" checked={th.includes(t.id)} onChange={() => toggle(t.id)} /> {t.name}</label>
              ),
            )}
          </fieldset>
        );
      })}
      {err && <p className="err" role="alert">{err}</p>}
      <div className="actions">
        <button className="btn" onClick={onBack}>← Zurück</button>
        <button className="btn primary" onClick={() => setErr(dispatch({ type: "finish", diagnosis: dx[0] ?? "", therapies: dispo ? [...th, dispo] : th }))}>
          Auswertung ansehen
        </button>
      </div>
    </main>
  );
}
