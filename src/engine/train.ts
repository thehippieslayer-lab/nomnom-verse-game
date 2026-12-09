/**
 * Training the AI from the owner's games (owner, 2026-12-04: "I'll have to train the bot myself with gameplay info").
 *
 * A game is replayed from its start. At each decision the teacher made (a main-phase move with a real choice), every
 * option they had is played forward in the rules engine from what they could see (their view), and the board each
 * option leads to is read as the things the AI's weights multiply (`evaluate`'s features). Training then moves the
 * weights so that the option the teacher chose scores highest as often as possible (a softmax over the options),
 * while a pull back toward the hand-set weights keeps a handful of games from undoing everything else the AI knows.
 *
 * Pure and deterministic: it runs in node (scripts) and in a Web Worker on the /train page.
 */
import { DEFAULT_WEIGHTS, decider, evaluate, settle, type Weights } from "./ai.ts";
import { Kernel } from "./kernel.ts";
import type { GameAction, GameState } from "./types.ts";

/** A game to learn from: where it began, every action, and the seat (or seats) of the teacher. */
export type TrainingGame = { title?: string; start: GameState; actions: GameAction[]; seats: (0 | 1)[] };

type Feats = Partial<Record<keyof Weights, number>>;
/** One decision: the features of the board after each option, and which one the teacher chose. */
export type Example = { turn: number; options: Feats[]; chosen: number; labels: string[] };

const MAIN = new Set(["party", "nomster", "last_call"]);
const KEYS = Object.keys(DEFAULT_WEIGHTS) as (keyof Weights)[];

/** The decisions in one game, as examples. Options are capped (the chosen one is always kept). */
export function examplesFrom(game: TrainingGame, maxOptions = 24, label?: (s: GameState, a: GameAction) => string): Example[] {
  const out: Example[] = [];
  let s = game.start;
  for (const a of game.actions) {
    const who = decider(s);
    const quiet = !s.queue.length && !s.window && !s.combat && !s.moving && !s.stack.length;
    if (game.seats.includes(who) && quiet && s.active === who && MAIN.has(s.phase) && s.winner === null) {
      const legal = Kernel.legal(s);
      const want = JSON.stringify(a);
      const chosenAt = legal.findIndex((x) => JSON.stringify(x) === want);
      if (legal.length >= 2 && chosenAt >= 0) {
        // The chosen option first, then the others in order, up to the cap.
        const picks = [chosenAt, ...legal.map((_, k) => k).filter((k) => k !== chosenAt)].slice(0, maxOptions);
        const view = Kernel.view(s, who);
        const options: Feats[] = [];
        const labels: string[] = [];
        let ok = true;
        for (const k of picks) {
          let next: GameState;
          try {
            next = Kernel.apply({ ...view, seed: s.seed }, legal[k]!);
          } catch {
            ok = false;
            break;
          }
          const end = settle(next, who, 0);
          // A move that ends the match tells nothing about the weights.
          if (end.winner !== null) {
            ok = false;
            break;
          }
          const f: Feats = {};
          evaluate(end, who, undefined, f);
          options.push(f);
          labels.push(label ? label(s, legal[k]!) : legal[k]!.type);
        }
        if (ok && options.length >= 2) out.push({ turn: s.turn, options, chosen: 0, labels });
      }
    }
    try {
      s = Kernel.apply(s, a);
    } catch {
      break;
    }
  }
  return out;
}

const dot = (w: Weights, f: Feats) => {
  let v = 0;
  for (const k of KEYS) v += (w[k] ?? 0) * (f[k] ?? 0);
  return v;
};

/** How often the teacher's choice is the AI's first choice (ties count as agreeing). */
export function agreement(examples: Example[], w: Weights): number {
  if (!examples.length) return 0;
  let hit = 0;
  for (const e of examples) {
    const scores = e.options.map((f) => dot(w, f));
    if (scores[e.chosen]! >= Math.max(...scores) - 1e-9) hit++;
  }
  return hit / examples.length;
}

export type TrainResult = { weights: Weights; before: number; after: number; decisions: number };

/**
 * Fit the weights. Each weight is the hand-set one times a factor (exp θ, θ kept within ±`range`, so a weight keeps
 * its sign and stays within about 0.2× to 5×); θ is pulled toward 0 (`hold`). Unless given, both follow how much there
 * is to learn from: with a few dozen decisions a weight moves by a few tenths at most, with hundreds it may move far
 * (one game of 15 decisions once moved a weight +177%).
 */
export function train(examples: Example[], base: Weights = DEFAULT_WEIGHTS, opts: { epochs?: number; rate?: number; hold?: number; range?: number; temperature?: number; onProgress?: (k: number, of: number) => void } = {}): TrainResult {
  const n = Math.max(1, examples.length);
  const { epochs = 150, rate = 0.05, hold = Math.max(0.02, 4 / n), range = Math.min(1.6, n / 120), temperature = 2 } = opts;
  const theta: Record<string, number> = Object.fromEntries(KEYS.map((k) => [k, 0]));
  const weights = (): Weights => Object.fromEntries(KEYS.map((k) => [k, base[k] * Math.exp(theta[k]!)])) as Weights;
  const before = agreement(examples, base);
  for (let ep = 0; ep < epochs && examples.length; ep++) {
    const w = weights();
    const grad: Record<string, number> = Object.fromEntries(KEYS.map((k) => [k, 0]));
    for (const e of examples) {
      const scores = e.options.map((f) => dot(w, f) / temperature);
      const top = Math.max(...scores);
      const ex = scores.map((x) => Math.exp(x - top));
      const sum = ex.reduce((a, b) => a + b, 0);
      for (const k of KEYS) {
        // d(−log p_chosen)/dW_k = (E_p[f_k] − f_chosen,k) / T
        let mean = 0;
        e.options.forEach((f, j) => (mean += (ex[j]! / sum) * (f[k] ?? 0)));
        grad[k]! += (mean - (e.options[e.chosen]![k] ?? 0)) / temperature;
      }
    }
    for (const k of KEYS) {
      const g = (grad[k]! / examples.length) * w[k] + hold * theta[k]!;
      theta[k] = Math.max(-range, Math.min(range, theta[k]! - rate * g));
    }
    opts.onProgress?.(ep + 1, epochs);
  }
  const out = weights();
  return { weights: out, before, after: agreement(examples, out), decisions: examples.length };
}

