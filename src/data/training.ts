/**
 * Training the AI (owner, 2026-12-04): the games it learns from and the weights it has learned, kept on this device.
 * A game is recorded when a match against the AI ends (the person's seat is the teacher), or when a saved match file is
 * added on the /train page. Weights are kept per rules stage; the AI plays by them in every match at that stage.
 */
import type { Weights } from "@/engine/ai";
import type { TrainingGame } from "@/engine/train";
import type { GameAction, GameState, RulesStage } from "@/engine/types";

export type StoredGame = TrainingGame & { savedAt: string; title: string };

const GAMES = "nn-training";
const WEIGHTS = "nn-weights";
/** How many games are kept (the oldest go first): each holds its start and every action. */
export const KEEP = 25;

export function trainingGames(): StoredGame[] {
  try {
    const v = JSON.parse(localStorage.getItem(GAMES) ?? "[]");
    return Array.isArray(v) ? v.filter((g) => g && typeof g.start === "object" && Array.isArray(g.actions) && Array.isArray(g.seats)) : [];
  } catch {
    return [];
  }
}

function keep(list: StoredGame[]): boolean {
  try {
    localStorage.setItem(GAMES, JSON.stringify(list.slice(0, KEEP)));
    return true;
  } catch {
    return false;
  }
}

/** Record a game to learn from. False when the browser will not keep it (a private window, or full). */
export function addTrainingGame(start: GameState, actions: GameAction[], seats: (0 | 1)[], title: string): boolean {
  if (actions.length < 10) return false;
  return keep([{ start, actions, seats, title, savedAt: new Date().toISOString() }, ...trainingGames()]);
}

export function removeTrainingGame(savedAt: string): boolean {
  return keep(trainingGames().filter((g) => g.savedAt !== savedAt));
}

export function stageOf(g: { start: GameState }): RulesStage {
  return g.start.stage ?? 3;
}

/** The trained weights, per rules stage (a stage with none plays by the defaults). */
export function trainedWeights(): Partial<Record<RulesStage, Weights>> {
  try {
    const v = JSON.parse(localStorage.getItem(WEIGHTS) ?? "{}");
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}

export function saveWeights(stage: RulesStage, w: Weights | null): boolean {
  try {
    const all = trainedWeights();
    if (w) all[stage] = w;
    else delete all[stage];
    localStorage.setItem(WEIGHTS, JSON.stringify(all));
    return true;
  } catch {
    return false;
  }
}
