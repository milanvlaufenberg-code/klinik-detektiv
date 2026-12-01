import { useState, type ReactNode } from "react";
import { diagnosisItem, type Ctx, type Report as R } from "../engine";
import { diagnosticItem, examItem, anamnesisItem, therapyItem } from "../engine";
import { Markdown } from "./Markdown";
import { LEVEL_LABELS, THERAPY_LABELS, fmtMin } from "./labels";

const DIMS: [keyof R["dims"], string, number][] = [
  ["anamnese", "Anamnese & Untersuchung", 15], ["diagnose", "Diagnose & DD", 30], ["kritisch", "Kritische Maßnahmen", 20],
  ["therapie", "Therapie", 15], ["effizienz", "Effizienz", 20],
];
const de = (n: number, d = 1) => n.toFixed(d).replace(".", ",");

export function Report({
  ctx, report: r, misses = [], onAgain, onList,
}: { ctx: Ctx; report: R; misses?: string[]; onAgain: () => void; onList: () => void }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    const text = misses.map((q) => `- {q: ${JSON.stringify(q)}, expect: []}  # ${ctx.case.id}`).join("\n");
    try { await navigator.clipboard.writeText(text); setCopied(true); } catch { window.prompt("Liste kopieren:", text); }
  };
  const sources = new Map(ctx.case.meta.sources.map((s) => [s.id, s.label]));
  const src = (id?: string) => (id && sources.get(id) ? <span className="meta"> · Quelle: {sources.get(id)}</span> : null);
  const nameOf = (id: string) => diagnosticItem(ctx, id)?.name ?? examItem(ctx, id)?.text ?? anamnesisItem(ctx, id)?.text ?? therapyItem(ctx, id)?.name ?? id;
  const s = r.shotgun;

  return (
    <main className="screen report">
      <section className="score">
        <div className="big">{r.total}</div>
        <div><strong>{r.label}</strong><p className="muted">von 100 Punkten</p></div>
      </section>
      {r.caps.map((c) => <div key={c.kind} className="banner red" role="alert">Deckel {c.limit}: {c.reason}</div>)}

      <section>
        <h3>Bewertung</h3>
        {DIMS.map(([k, label, w]) => (
          <div key={k} className="dim">
            <div className="dim-top"><span>{label} <span className="meta">({w} %)</span></span><strong>{r.dims[k]}</strong></div>
            <span className="bar"><i style={{ width: `${r.dims[k]}%` }} /></span>
          </div>
        ))}
        {r.malus > 0 && <p className="muted">Schrotschuss-Malus: −{r.malus}</p>}
      </section>

      <section>
        <h3>Deine Entscheidungen</h3>
        {r.actions.length === 0 && <p className="muted">Keine Diagnostik oder Therapie gewählt.</p>}
        <ul className="ampel">
          {r.actions.map((a) => (
            <li key={`${a.kind}-${a.id}`} className={`lvl-${a.level}`}>
              <div><strong>{a.name}</strong> <span className={`tag lvl-${a.level}`}>{LEVEL_LABELS[a.level]}</span></div>
              {a.explanation && <p>{a.explanation}{src(a.source)}</p>}
              {a.note && <p className="note">{a.note}</p>}
            </li>
          ))}
        </ul>
      </section>

      {r.missed.length > 0 && (
        <section>
          <h3>Verpasst</h3>
          <ul className="ampel">
            {r.missed.map((m, i) => (
              <li key={i} className="lvl-missed">
                <div><strong>{m.label}</strong> <span className="tag lvl-missed">{m.kind}</span></div>
                {m.explanation && <p>{m.explanation}{src(m.source)}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h3>Schrotschuss-Index</h3>
        <p>Du hast <strong>{s.ordered}</strong> Untersuchungen angefordert, der Musterweg brauchte <strong>{s.referenceOrdered}</strong>.</p>
        <table className="cmp">
          <thead><tr><th></th><th>Du</th><th>Musterweg</th></tr></thead>
          <tbody>
            <tr><td>Kosten</td><td>{Math.round(s.cost)} €</td><td>{Math.round(s.refCost)} €</td></tr>
            <tr><td>Zeit bis Entscheidung</td><td>{fmtMin(s.time)}</td><td>{fmtMin(s.refTime)}</td></tr>
            <tr><td>Strahlung</td><td>{de(s.radiation)} mSv</td><td>{de(s.refRadiation)} mSv</td></tr>
          </tbody>
        </table>
        {s.radiation > 0 && <p className="muted">Deine Strahlung ≈ {de(s.radiationMonths)} Monate natürliche Strahlung.</p>}
      </section>

      <section>
        <h3>Differentialdiagnosen</h3>
        <ul className="list">
          {r.dd.map((d) => (
            <li key={d.id} className="dd">
              <strong>{d.name}</strong>{" "}
              <span className={`tag ${d.considered ? "lvl-indicated" : d.mustConsider ? "lvl-harmful" : "lvl-acceptable"}`}>
                {d.considered ? (d.via === "hypothese" ? "bedacht" : "abgegrenzt") : d.mustConsider ? "übersehen (gefährlich)" : "nicht bedacht"}
              </span>
              <p className="meta">Abgrenzung durch: {d.ruledOutBy.map(nameOf).join(", ")}</p>
            </li>
          ))}
        </ul>
        <p className="muted">Enddiagnose: {diagnosisItem(ctx, ctx.case.solution.diagnosis)?.name}</p>
      </section>

      <section>
        <h3>Musterweg</h3>
        <ol className="plain">{r.referencePath.map((id) => <li key={id}>{nameOf(id)}</li>)}</ol>
      </section>

      {misses.length > 0 && (
        <section>
          <h3>Nicht verstandene Fragen</h3>
          <p>Der Patient hat <strong>{misses.length}</strong> {misses.length === 1 ? "Frage" : "Fragen"} nicht verstanden.</p>
          <button className="btn" onClick={copy}>{copied ? "Kopiert ✓" : "Liste kopieren"}</button>
        </section>
      )}

      <section><h3>Fallbesprechung</h3><Markdown text={r.debrief} /></section>

      <ModelSolutionView ctx={ctx} r={r} src={src} />

      <p className="muted small">Lernspiel. Keine Behandlungsempfehlung. Fälle sind fiktiv.</p>
      <div className="actions">
        <button className="btn" onClick={onList}>Fallauswahl</button>
        <button className="btn primary" onClick={onAgain}>Nochmal spielen</button>
      </div>
    </main>
  );
}

type Item = R["modelSolution"]["essential"][number];

function TherapyRow({ t, src }: { t: Item; src: (id?: string) => ReactNode }) {
  return (
    <li className={`lvl-${t.level}`}>
      <div>
        <strong>{t.name}</strong> <span className="tag">{THERAPY_LABELS[t.category]?.replace(" (genau eine)", "") ?? t.category}</span>
        {t.chosen && <span className="tag lvl-indicated">von dir gewählt</span>}
      </div>
      {t.explanation && <p>{t.explanation}{src(t.source)}</p>}
    </li>
  );
}

/** Vollständige Musterlösung am Ende der Auswertung: Diagnose, Therapie mit Medikamenten, Disposition. */
function ModelSolutionView({ ctx, r, src }: { ctx: Ctx; r: R; src: (id?: string) => ReactNode }) {
  const m = r.modelSolution;
  const tier = (title: string, items: Item[], hint?: string) =>
    items.length === 0 ? null : (
      <>
        <h4>{title}</h4>
        {hint && <p className="muted small">{hint}</p>}
        <ul className="ampel">{items.map((t) => <TherapyRow key={t.id} t={t} src={src} />)}</ul>
      </>
    );
  return (
    <section className="model">
      <h3>Musterlösung</h3>
      <p>
        <strong>Diagnose:</strong> {diagnosisItem(ctx, m.diagnosis)?.name}
        {m.accepted.length > 0 && <span className="muted"> (teilweise akzeptiert: {m.accepted.map((id) => diagnosisItem(ctx, id)?.name).join(", ")})</span>}
      </p>
      <h4>Therapie nach Leitlinie</h4>
      {tier("Unverzichtbar", m.essential)}
      {m.groups.map((g) => (
        <div key={g.label}>
          <h4>{g.label} <span className="muted small">(mindestens eine Option)</span></h4>
          <p className="small">{g.explanation}{src(g.source)}</p>
          <ul className="ampel">{g.options.map((t) => <TherapyRow key={t.id} t={t} src={src} />)}</ul>
        </div>
      ))}
      {tier("Zusätzlich indiziert", m.indicated)}
      {tier("Vertretbar", m.acceptable)}
      {tier("Nicht sinnvoll oder schädlich", m.avoid, "Diese Maßnahmen sind in dieser Situation nicht angezeigt oder gefährlich.")}
    </section>
  );
}
