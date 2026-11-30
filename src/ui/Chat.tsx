import { useEffect, useRef, useState } from "react";
import { anamnesisItem, answerFor, matchQuestion, type Action, type Ctx, type GameState } from "../engine";

interface Msg {
  from: "doc" | "pat";
  text: string;
  /** "verstanden als: …" über der Antwort (§9.3) */
  understood?: string[];
  asked?: boolean;
  suggestions?: string[];
}

const initialMessages = (ctx: Ctx, asked: string[]): Msg[] =>
  asked.flatMap((id): Msg[] => [
    { from: "doc", text: anamnesisItem(ctx, id)?.text ?? id },
    { from: "pat", text: answerFor(ctx, id).text },
  ]);

/** Anamnese als Chat (SPEC §9.3). Erkannte IDs laufen über die normale ask-Aktion. */
export function Chat({
  ctx, state, dispatch, onMiss,
}: { ctx: Ctx; state: GameState; dispatch: (a: Action) => string | null; onMiss: (q: string) => void }) {
  const [msgs, setMsgs] = useState<Msg[]>(() => initialMessages(ctx, state.asked));
  const [input, setInput] = useState("");
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { end.current?.scrollIntoView?.({ block: "end" }); }, [msgs.length]);

  const patient = (m: Omit<Msg, "from">) => ({ from: "pat" as const, ...m });

  /** Fragt ein Item (oder zeigt die Antwort erneut). Rückgabe: Patientenblase. */
  const ask = (id: string, alreadyAsked: boolean, showUnderstood: boolean): Msg => {
    const text = answerFor(ctx, id).text;
    if (alreadyAsked) return patient({ text, asked: true, understood: showUnderstood ? [anamnesisItem(ctx, id)?.text ?? id] : undefined });
    const err = dispatch({ type: "ask", id });
    if (err) return patient({ text: err });
    return patient({ text, understood: showUnderstood ? [anamnesisItem(ctx, id)?.text ?? id] : undefined });
  };

  const send = (raw: string) => {
    const q = raw.trim();
    if (!q) return;
    const out: Msg[] = [{ from: "doc", text: q }];
    const r = matchQuestion(q, ctx.catalogs.anamnesis, ctx.case.patient, state.asked);
    if (r.kind === "hits") {
      const seen = new Set(state.asked);
      for (const id of r.ids) { out.push(ask(id, seen.has(id), true)); seen.add(id); }
    } else if (r.kind === "tooMany") out.push(patient({ text: "Eins nach dem anderen, bitte." }));
    else if (r.kind === "notApplicable") out.push(patient({ text: "Das betrifft mich nicht." }));
    else {
      onMiss(q);
      out.push(patient({ text: "Wie meinen Sie das?", suggestions: r.suggestions }));
    }
    setMsgs((m) => [...m, ...out]);
    setInput("");
  };

  const pickSuggestion = (id: string) => {
    setMsgs((m) => [
      ...m.map((x) => (x.suggestions ? { ...x, suggestions: undefined } : x)),
      { from: "doc", text: anamnesisItem(ctx, id)?.text ?? id },
      ask(id, state.asked.includes(id), false),
    ]);
  };

  return (
    <section className="chat">
      <p className="muted small">Fragen Sie wie im echten Gespräch, am besten eine Frage pro Nachricht.</p>
      <div className="bubbles" aria-live="polite">
        {msgs.length === 0 && <p className="muted">{ctx.case.patient.displayName} sitzt vor Ihnen. Stellen Sie Ihre erste Frage.</p>}
        {msgs.map((m, i) => (
          <div key={i} className={`bubble ${m.from}`}>
            {m.understood && <div className="understood">verstanden als: {m.understood.join(" · ")}</div>}
            <div>{m.text}{m.asked && <span className="meta"> (schon gefragt)</span>}</div>
            {m.suggestions && (
              <div className="chips">
                {m.suggestions.length === 0 && <span className="muted small">Formulieren Sie die Frage anders.</span>}
                {m.suggestions.map((id) => (
                  <button key={id} className="chip" onClick={() => pickSuggestion(id)}>{anamnesisItem(ctx, id)?.text}</button>
                ))}
              </div>
            )}
          </div>
        ))}
        <div ref={end} />
      </div>
      <form className="chat-input" onSubmit={(e) => { e.preventDefault(); send(input); }}>
        <input className="input" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ihre Frage an den Patienten …"
          autoComplete="off" enterKeyHint="send" aria-label="Frage an den Patienten" />
        <button className="btn primary" type="submit" disabled={!input.trim()}>Senden</button>
      </form>
    </section>
  );
}
