/** SPEC §1: reine Zustandsübergänge. UI nutzt checkAction() zum Ausgrauen und applyAction() zum Ausführen. */
import { CONFIG } from "./config";
import { computeDecisionTime, resultDelay } from "./time";
import {
  diagnosisItem, diagnosticItem, examItem, anamnesisItem, isVisible, therapyItem,
} from "./resolve";
import { Action, Ctx, GameRuleError, GameState } from "./types";

export function initialState(): GameState {
  return {
    clock: 0, asked: [], examined: [], ordered: [], hypotheses: [], firstHypotheses: null,
    finished: false, finalDiagnosis: null, therapies: [], decisionTime: null, log: [],
  };
}

/** Gibt eine Fehlermeldung zurück, wenn die Aktion nicht erlaubt ist, sonst null. */
export function checkAction(state: GameState, action: Action, ctx: Ctx): string | null {
  if (state.finished) return "Der Fall ist bereits abgeschlossen.";
  switch (action.type) {
    case "ask":
      if (!anamnesisItem(ctx, action.id) || !isVisible(ctx, action.id)) return "Unbekannte Frage.";
      if (state.asked.includes(action.id)) return "Bereits gefragt.";
      return null;
    case "examine":
      if (!examItem(ctx, action.id) || !isVisible(ctx, action.id)) return "Unbekannte Untersuchung.";
      if (state.examined.includes(action.id)) return "Bereits untersucht.";
      return null;
    case "order": {
      const item = diagnosticItem(ctx, action.id);
      if (!item || !isVisible(ctx, action.id)) return "Unbekannte Diagnostik.";
      if (state.ordered.some((o) => o.id === action.id)) return "Bereits angefordert.";
      if (state.firstHypotheses === null && !item.preHypothesis)
        return "Erst Verdachtsdiagnosen festlegen. Nur Sofortdiagnostik (z. B. EKG, Blutzucker) ist vorher möglich.";
      return null;
    }
    case "hypotheses": {
      const ids = action.ids;
      if (ids.length < 1) return "Mindestens eine Verdachtsdiagnose wählen.";
      if (ids.length > ctx.case.rules.maxHypotheses) return `Höchstens ${ctx.case.rules.maxHypotheses} Verdachtsdiagnosen.`;
      if (new Set(ids).size !== ids.length) return "Verdachtsdiagnosen doppelt gewählt.";
      if (ids.some((i) => !diagnosisItem(ctx, i))) return "Unbekannte Diagnose.";
      return null;
    }
    case "finish": {
      if (state.firstHypotheses === null) return "Erst Verdachtsdiagnosen festlegen.";
      if (!diagnosisItem(ctx, action.diagnosis)) return "Bitte eine Enddiagnose wählen.";
      if (new Set(action.therapies).size !== action.therapies.length) return "Therapie doppelt gewählt.";
      const items = action.therapies.map((t) => therapyItem(ctx, t));
      if (items.some((t) => !t)) return "Unbekannte Therapie.";
      const dispo = items.filter((t) => t?.category === "disposition").length;
      if (dispo !== 1) return "Genau eine Disposition (Aufnahme/Entlassung) wählen.";
      return null;
    }
  }
}

export function applyAction(state: GameState, action: Action, ctx: Ctx): GameState {
  const err = checkAction(state, action, ctx);
  if (err) throw new GameRuleError(err);
  const s: GameState = {
    ...state, asked: [...state.asked], examined: [...state.examined], ordered: [...state.ordered],
    hypotheses: [...state.hypotheses], therapies: [...state.therapies], log: [...state.log],
  };
  switch (action.type) {
    case "ask":
      s.log.push({ kind: "ask", id: action.id, at: s.clock });
      s.asked.push(action.id);
      s.clock += CONFIG.anamnesisMin;
      break;
    case "examine":
      s.log.push({ kind: "exam", id: action.id, at: s.clock });
      s.examined.push(action.id);
      s.clock += examItem(ctx, action.id)!.durationMin;
      break;
    case "order": {
      const item = diagnosticItem(ctx, action.id)!;
      s.log.push({ kind: "order", id: action.id, at: s.clock });
      s.ordered.push({ id: action.id, orderedAt: s.clock, resultAt: s.clock + resultDelay(ctx, action.id) });
      s.clock += item.consultMin;
      break;
    }
    case "hypotheses":
      s.log.push({ kind: "hypotheses", id: action.ids.join(","), at: s.clock });
      s.hypotheses = [...action.ids];
      if (s.firstHypotheses === null) s.firstHypotheses = [...action.ids];
      s.clock += CONFIG.hypothesisMin;
      break;
    case "finish":
      s.finished = true;
      s.finalDiagnosis = action.diagnosis;
      s.therapies = [...action.therapies];
      s.decisionTime = computeDecisionTime(s);
      break;
  }
  return s;
}
