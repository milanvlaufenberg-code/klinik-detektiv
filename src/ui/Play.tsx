import { useState } from "react";
import {
  anamnesisItem, answerFor, checkAction, diagnosisItem, diagnosticItem, diagnosticFor, examItem, findingFor,
  isVisible, type Action, type Ctx, type GameState,
} from "../engine";
import { Chat } from "./Chat";
import { SearchPicker } from "./Search";
import { getListMode, setListMode } from "./storage";
import { Vitals } from "./Common";
import { ANAMNESIS_LABELS, DIAG_LABELS, REGION_LABELS, fmtMin } from "./labels";

type Tab = "anamnese" | "untersuchung" | "diagnostik" | "akte";
const TABS: [Tab, string][] = [["anamnese", "Anamnese"], ["untersuchung", "Untersuchung"], ["diagnostik", "Diagnostik"], ["akte", "Akte"]];

const groupBy = <T,>(list: T[], key: (t: T) => string) => {
  const m = new Map<string, T[]>();
  for (const i of list) m.set(key(i), [...(m.get(key(i)) ?? []), i]);
  return [...m.entries()];
};

export function Play({
  ctx, state, dispatch, onFinish, onMiss,
}: { ctx: Ctx; state: GameState; dispatch: (a: Action) => string | null; onFinish: () => void; onMiss: (q: string) => void }) {
  const [tab, setTab] = useState<Tab>("anamnese");
  const [listMode, setListModeState] = useState(getListMode);
  const [hypOpen, setHypOpen] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const c = ctx.case;
  const act = (a: Action) => setMsg(dispatch(a));
  const budget = c.rules.timeBudgetMin;
  const hasHyp = state.firstHypotheses !== null;

  return (
    <main className="screen play">
      <header className="topbar">
        <div className="clock">
          <span>⏱ {fmtMin(state.clock)}</span>
          {budget !== undefined && (
            <span className={`bar ${state.clock > budget ? "over" : ""}`} aria-label={`Zeitbudget ${budget} Minuten`}>
              <i style={{ width: `${Math.min(100, (100 * state.clock) / budget)}%` }} />
            </span>
          )}
          {budget !== undefined && <span className="muted">/ {fmtMin(budget)}</span>}
        </div>
        <button className="btn" onClick={() => setHypOpen(true)}>
          {hasHyp ? "Verdachtsdiagnosen ändern" : "Verdachtsdiagnosen festlegen"}
        </button>
      </header>

      {hasHyp && (
        <p className="hyp-line">Verdacht: {state.hypotheses.map((id) => diagnosisItem(ctx, id)?.name ?? id).join(" · ")}</p>
      )}
      {msg && <p className="err" role="alert">{msg}</p>}

      {hypOpen ? (
        <HypothesisPanel ctx={ctx} initial={state.hypotheses} onCancel={() => setHypOpen(false)}
          onSave={(ids) => { const e = dispatch({ type: "hypotheses", ids }); setMsg(e); if (!e) setHypOpen(false); }} />
      ) : (
        <>
          <nav className="tabs" role="tablist">
            {TABS.map(([k, label]) => (
              <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>{label}</button>
            ))}
          </nav>

          {tab === "anamnese" && (
            <>
              <label className="check small">
                <input type="checkbox" checked={listMode} onChange={(e) => { setListMode(e.target.checked); setListModeState(e.target.checked); }} />
                Fragenliste anzeigen
              </label>
              {listMode ? (
                <AnamnesisList ctx={ctx} state={state} act={act} />
              ) : (
                <Chat ctx={ctx} state={state} dispatch={dispatch} onMiss={onMiss} />
              )}
            </>
          )}

          {tab === "untersuchung" && (
            <section>
              {groupBy(ctx.catalogs.exam.filter((i) => isVisible(ctx, i.id)), (i) => i.region).map(([region, items]) => (
                <div key={region} className="group">
                  <h3>{REGION_LABELS[region] ?? region}</h3>
                  <ul className="list">
                    {items.map((i) => {
                      const done = state.examined.includes(i.id);
                      return (
                        <li key={i.id}>
                          <button className={`row ${done ? "done" : ""}`} disabled={done} onClick={() => act({ type: "examine", id: i.id })}>
                            {i.text} <span className="meta">{i.durationMin} min</span>
                          </button>
                          {done && <p className="answer">{findingFor(ctx, i.id).text}</p>}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </section>
          )}

          {tab === "diagnostik" && (
            <section>
              {!hasHyp && <p className="hint">Bitte zuerst Verdachtsdiagnosen festlegen. Nur Sofortdiagnostik (✓) ist vorher möglich.</p>}
              {groupBy(ctx.catalogs.diagnostics.filter((i) => isVisible(ctx, i.id)), (i) => i.category).map(([cat, items]) => (
                <div key={cat} className="group">
                  <h3>{DIAG_LABELS[cat] ?? cat}</h3>
                  <ul className="list">
                    {items.map((i) => {
                      const rec = state.ordered.find((o) => o.id === i.id);
                      const locked = !rec && checkAction(state, { type: "order", id: i.id }, ctx) !== null;
                      const delay = rec ? rec.resultAt - rec.orderedAt : 0;
                      return (
                        <li key={i.id}>
                          <button className={`row ${rec ? "done" : ""} ${locked ? "locked" : ""}`} disabled={!!rec || locked}
                            onClick={() => act({ type: "order", id: i.id })}>
                            <span>{i.preHypothesis && !hasHyp ? "✓ " : ""}{i.name}</span>
                            <span className="meta">{i.costEur} € · {i.consultMin} min{i.radiationMSv > 0 ? ` · ${i.radiationMSv} mSv` : ""}</span>
                          </button>
                          {rec && (
                            <p className="answer">{diagnosticFor(ctx, i.id).result}{" "}
                              <span className="meta">(Ergebnis nach {fmtMin(delay)})</span></p>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </section>
          )}

          {tab === "akte" && <Akte ctx={ctx} state={state} />}

          <button className="btn primary sticky" disabled={!hasHyp} onClick={onFinish}>
            {hasHyp ? "Fall abschließen →" : "Abschluss erst nach Verdachtsdiagnosen"}
          </button>
        </>
      )}
    </main>
  );
}

function AnamnesisList({ ctx, state, act }: { ctx: Ctx; state: GameState; act: (a: Action) => void }) {
  return (
    <section>
      {groupBy(ctx.catalogs.anamnesis.filter((i) => isVisible(ctx, i.id)), (i) => i.category).map(([cat, items]) => (
        <div key={cat} className="group">
          <h3>{ANAMNESIS_LABELS[cat] ?? cat}</h3>
          <ul className="list">
            {items.map((i) => {
              const asked = state.asked.includes(i.id);
              return (
                <li key={i.id}>
                  <button className={`row ${asked ? "done" : ""}`} disabled={asked} onClick={() => act({ type: "ask", id: i.id })}>{i.text}</button>
                  {asked && <p className="answer">„{answerFor(ctx, i.id).text}“</p>}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </section>
          
  );
}

function HypothesisPanel({ ctx, initial, onSave, onCancel }: { ctx: Ctx; initial: string[]; onSave: (ids: string[]) => void; onCancel: () => void }) {
  const [sel, setSel] = useState<string[]>(initial);
  const max = ctx.case.rules.maxHypotheses;
  return (
    <section className="panel">
      <h2>Verdachtsdiagnosen</h2>
      <p className="muted">Bis zu {max} wählen. Das <strong>erste</strong> abgegebene Set zählt für die Bewertung.</p>
      <SearchPicker items={ctx.catalogs.diagnoses} selected={sel} max={max} onChange={setSel} placeholder="Diagnose suchen …" />
      <div className="actions">
        <button className="btn" onClick={onCancel}>Abbrechen</button>
        <button className="btn primary" disabled={sel.length === 0} onClick={() => onSave(sel)}>Festlegen (+1 min)</button>
      </div>
    </section>
  );
}

function Akte({ ctx, state }: { ctx: Ctx; state: GameState }) {
  const p = ctx.case.patient;
  return (
    <section>
      <div className="patient">
        <strong>{p.displayName}, {p.age} J., {p.sex === "w" ? "weiblich" : "männlich"}</strong>
        <p className="quote">„{p.chiefComplaint}“</p>
        <p>{p.intro}</p>
        <Vitals v={p.vitals} />
      </div>
      {state.log.length === 0 && <p className="muted">Noch keine Einträge.</p>}
      <ol className="log">
        {state.log.map((e, i) => {
          let title = "";
          let body = "";
          if (e.kind === "ask") { title = anamnesisItem(ctx, e.id)?.text ?? e.id; body = answerFor(ctx, e.id).text; }
          if (e.kind === "exam") { title = examItem(ctx, e.id)?.text ?? e.id; body = findingFor(ctx, e.id).text; }
          if (e.kind === "order") {
            const rec = state.ordered.find((o) => o.id === e.id)!;
            title = diagnosticItem(ctx, e.id)?.name ?? e.id;
            body = `${diagnosticFor(ctx, e.id).result} (Ergebnis nach ${fmtMin(rec.resultAt - rec.orderedAt)})`;
          }
          if (e.kind === "hypotheses") { title = "Verdachtsdiagnosen"; body = e.id.split(",").map((id) => diagnosisItem(ctx, id)?.name ?? id).join(" · "); }
          return (
            <li key={i}><span className="t">{fmtMin(e.at)}</span><div><strong>{title}</strong><p>{body}</p></div></li>
          );
        })}
      </ol>
    </section>
  );
}
