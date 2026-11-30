import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CatalogsT } from "../../schema/index";
import { CONFIG, applyAction, initialState, score, type Action, type Ctx, type GameState } from "../engine";
import { CaseList } from "./CaseList";
import { DraftBanner, Footer, Vitals } from "./Common";
import { Finish } from "./Finish";
import { Play } from "./Play";
import { Report } from "./Report";
import { loadCase, loadCatalogs, loadIndex, type CaseIndexEntry } from "./data";
import { SETTING_LABELS } from "./labels";
import { addMiss, clearGame, getSavedGame, saveBest, saveGame } from "./storage";

type Screen = "list" | "start" | "play" | "finish" | "report";

export function App() {
  const [index, setIndex] = useState<CaseIndexEntry[] | null>(null);
  const [catalogs, setCatalogs] = useState<CatalogsT | null>(null);
  const [ctx, setCtx] = useState<Ctx | null>(null);
  const [state, setState] = useState<GameState>(initialState);
  const [screen, setScreen] = useState<Screen>("list");
  const [error, setError] = useState<string | null>(null);
  const [misses, setMisses] = useState<string[]>([]);
  // Aktueller Zustand synchron: mehrere Aktionen in einem Tick (Mehrfachfragen im Chat) dürfen sich nicht überschreiben.
  const stateRef = useRef(state);

  useEffect(() => {
    Promise.all([loadIndex(), loadCatalogs()]).then(([i, c]) => { setIndex(i); setCatalogs(c); }).catch((e: Error) => setError(e.message));
  }, []);

  const visible = useMemo(
    () => (index ?? []).filter((c) => c.status === "reviewed" || CONFIG.SHOW_DRAFTS || import.meta.env.DEV),
    [index],
  );

  const pick = useCallback(async (id: string) => {
    try {
      const c = await loadCase(id);
      setCtx({ case: c, catalogs: catalogs! });
      stateRef.current = initialState();
      setState(stateRef.current);
      setMisses([]);
      setScreen("start");
    } catch (e) { setError((e as Error).message); }
  }, [catalogs]);

  const dispatch = useCallback((a: Action): string | null => {
    if (!ctx) return "Kein Fall geladen.";
    try {
      const next = applyAction(stateRef.current, a, ctx);
      stateRef.current = next;
      setState(next);
      if (next.finished) { clearGame(ctx.case.id); setScreen("report"); }
      else saveGame(ctx.case.id, next);
      return null;
    } catch (e) { return (e as Error).message; }
  }, [ctx]);

  const onMiss = useCallback((q: string) => {
    setMisses((m) => [...m, q]);
    if (ctx) addMiss(ctx.case.id, q);
  }, [ctx]);

  const report = useMemo(() => (ctx && state.finished ? score(state, ctx) : null), [ctx, state]);
  useEffect(() => { if (ctx && report) saveBest(ctx.case.id, report.total); }, [ctx, report]);

  if (error) return <main className="screen"><p className="err">Fehler: {error}</p></main>;
  if (!index || !catalogs) return <main className="screen"><p className="muted">Lädt …</p></main>;

  const saved = ctx ? getSavedGame(ctx.case.id) : null;
  const reset = () => { stateRef.current = initialState(); setState(stateRef.current); setMisses([]); };
  const restart = () => { if (ctx) { clearGame(ctx.case.id); reset(); setScreen("start"); } };

  return (
    <div className="app">
      {ctx && screen !== "list" && <DraftBanner status={ctx.case.status} />}
      {screen === "list" && <CaseList cases={visible} onPick={pick} />}

      {screen === "start" && ctx && (
        <main className="screen">
          <button className="link" onClick={() => setScreen("list")}>← Fallauswahl</button>
          <h1>{ctx.case.meta.title}</h1>
          <p className="muted">{SETTING_LABELS[ctx.case.meta.setting]}</p>
          <div className="patient">
            <strong>{ctx.case.patient.displayName}, {ctx.case.patient.age} J.</strong>
            <p className="quote">„{ctx.case.patient.chiefComplaint}“</p>
            <p>{ctx.case.patient.intro}</p>
            <Vitals v={ctx.case.patient.vitals} />
          </div>
          <div className="actions">
            {saved && !saved.finished && (
              <button className="btn" onClick={() => { stateRef.current = saved; setState(saved); setMisses([]); setScreen("play"); }}>Fortsetzen ({saved.clock} min)</button>
            )}
            <button className="btn primary" onClick={() => { clearGame(ctx.case.id); reset(); setScreen("play"); }}>
              {saved && !saved.finished ? "Neu starten" : "Fall starten"}
            </button>
          </div>
        </main>
      )}

      {screen === "play" && ctx && <Play ctx={ctx} state={state} dispatch={dispatch} onFinish={() => setScreen("finish")} onMiss={onMiss} />}
      {screen === "finish" && ctx && <Finish ctx={ctx} dispatch={dispatch} onBack={() => setScreen("play")} />}
      {screen === "report" && ctx && report && (
        <Report ctx={ctx} report={report} misses={misses} onAgain={restart} onList={() => setScreen("list")} />
      )}
      <Footer />
    </div>
  );
}
