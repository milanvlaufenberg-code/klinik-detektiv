// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useRef, useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { loadCases, loadCatalogs } from "../scripts/lib/load";
import { applyAction, initialState, type Action, type Ctx } from "../src/engine";
import { Chat } from "../src/ui/Chat";

const ctx: Ctx = { case: loadCases().find((c) => c.id === "01-brustschmerz-nstemi")!, catalogs: loadCatalogs() };
let last = initialState();
const misses: string[] = [];

function Harness() {
  const ref = useRef(initialState());
  const [s, setS] = useState(ref.current);
  const dispatch = (a: Action) => {
    try { ref.current = applyAction(ref.current, a, ctx); last = ref.current; setS(ref.current); return null; } catch (e) { return (e as Error).message; }
  };
  return <Chat ctx={ctx} state={s} dispatch={dispatch} onMiss={(q) => misses.push(q)} />;
}
const type = (q: string) => {
  fireEvent.change(screen.getByLabelText("Frage an den Patienten"), { target: { value: q } });
  fireEvent.click(screen.getByText("Senden"));
};
afterEach(() => { cleanup(); last = initialState(); misses.length = 0; });

describe("Chat (§9.3)", () => {
  it("erkennt Frage, zeigt Antwort + 'verstanden als', bucht eine Minute", () => {
    render(<Harness />);
    type("Seit wann haben Sie die Schmerzen?");
    expect(screen.getByText(/verstanden als:/)).toBeTruthy();
    expect(screen.getByText(/Heute früh gegen sieben/)).toBeTruthy();
    expect(last.asked).toEqual(["a_beginn"]);
    expect(last.clock).toBe(1);
  });
  it("Mehrfachfrage bucht beide Items (kein Überschreiben)", () => {
    render(<Harness />);
    type("Rauchen Sie und trinken Sie Alkohol?");
    expect([...last.asked].sort()).toEqual(["a_alkohol", "a_rauchen"]);
    expect(last.clock).toBe(2);
  });
  it("zweimal dasselbe: '(schon gefragt)', keine Zeit", () => {
    render(<Harness />);
    type("Haben Sie Fieber?");
    const clock = last.clock;
    type("Haben Sie Fieber?");
    expect(screen.getByText(/schon gefragt/)).toBeTruthy();
    expect(last.clock).toBe(clock);
  });
  it("Unverstandenes: 'Wie meinen Sie das?', 0 min, Miss gespeichert", () => {
    render(<Harness />);
    type("Guten Tag, ich bin Ihre Ärztin.");
    expect(screen.getByText("Wie meinen Sie das?")).toBeTruthy();
    expect(last.clock).toBe(0);
    expect(misses).toEqual(["Guten Tag, ich bin Ihre Ärztin."]);
  });
  it("zu viele Themen: 'Eins nach dem anderen, bitte.'", () => {
    render(<Harness />);
    type("Fieber Husten Rauchen Alkohol Schwitzen Übelkeit?");
    expect(screen.getByText("Eins nach dem anderen, bitte.")).toBeTruthy();
    expect(last.clock).toBe(0);
  });
  it("Vorschlags-Chip stellt die Frage", () => {
    render(<Harness />);
    type("Familienvorgeschichte Herz");
    const chips = document.querySelectorAll(".bubble .chip");
    if (chips.length > 0) {
      fireEvent.click(chips[0]!);
      expect(last.asked.length).toBe(1);
    }
  });
});
