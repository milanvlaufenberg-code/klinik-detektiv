import { useMemo, useState } from "react";
import type { Action, Ctx } from "../engine";
import { SearchPicker } from "./Search";
import { THERAPY_LABELS } from "./labels";

/** Deterministisch mischen (mulberry32), damit die Reihenfolge innerhalb eines Spiels stabil bleibt. */
export function shuffled<T>(list: readonly T[], seed: number): T[] {
  let a = Math.floor(seed * 2 ** 32) >>> 0;
  const rnd = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

export function Finish({
  ctx, dispatch, onBack,
}: { ctx: Ctx; dispatch: (a: Action) => string | null; onBack: () => void }) {
  const [dx, setDx] = useState<string[]>([]);
  const [th, setTh] = useState<string[]>([]);
  const [dispo, setDispo] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  // Katalogreihenfolge verrät sonst die Lösung (z. B. ASS ganz oben): pro Spiel mischen.
  const [seed] = useState(() => Math.random());
  const order = useMemo(
    () => Object.fromEntries(["medikament", "intervention", "beratung", "disposition"].map((c, i) => [c, shuffled(ctx.catalogs.therapies.filter((t) => t.category === c), seed + i / 10)])),
    [ctx, seed],
  );
  const cats = ["medikament", "intervention", "beratung", "disposition"] as const;
  const toggle = (id: string) => setTh((t) => (t.includes(id) ? t.filter((x) => x !== id) : [...t, id]));

  return (
    <main className="screen">
      <h2>Abschluss</h2>
      <h3>Enddiagnose</h3>
      <SearchPicker items={ctx.catalogs.diagnoses} selected={dx} max={1} onChange={setDx} placeholder="Enddiagnose suchen …" />

      <h3>Therapie & Disposition</h3>
      {cats.map((cat) => {
        const items = order[cat] ?? [];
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
