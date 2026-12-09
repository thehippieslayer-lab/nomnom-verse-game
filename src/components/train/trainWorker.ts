// Training off the page (owner, 2026-12-04): finding the decisions in the games, fitting the weights, and testing the
// trained AI against the hand-set one, with progress reports so the page can show how far along it is.
import { DEFAULT_WEIGHTS, decider, pickAi, setWeights, type Weights } from "@/engine/ai";
import { Kernel } from "@/engine/kernel";
import { examplesFrom, train, type Example, type TrainingGame } from "@/engine/train";
import type { RulesStage } from "@/engine/types";
import { STARTER_DECKS } from "@/data/deckbook";

export type TrainRequest =
  | { kind: "train"; stage: RulesStage; games: TrainingGame[]; base?: Weights }
  | { kind: "test"; stage: RulesStage; weights: Weights; games: number };
export type TrainReply =
  | { kind: "progress"; text: string; done: number; of: number }
  | { kind: "trained"; weights: Weights; before: number; after: number; decisions: number }
  | { kind: "tested"; trained: number; handSet: number; unfinished: number; games: number }
  | { kind: "error"; text: string };

const post = (m: TrainReply) => (self as unknown as Worker).postMessage(m);

self.onmessage = (e: MessageEvent<TrainRequest>) => {
  const r = e.data;
  try {
    if (r.kind === "train") {
      const examples: Example[] = [];
      r.games.forEach((g, k) => {
        post({ kind: "progress", text: `Reading game ${k + 1} of ${r.games.length}…`, done: k, of: r.games.length });
        examples.push(...examplesFrom(g, 20));
      });
      if (!examples.length) return post({ kind: "error", text: "No decisions to learn from in these games (a decision is a move in the Party, Nomster or Last Call phase with more than one choice)." });
      const res = train(examples, r.base ?? DEFAULT_WEIGHTS, { onProgress: (k, of) => k % 10 === 0 && post({ kind: "progress", text: `Training on ${examples.length} decisions…`, done: k, of }) });
      return post({ kind: "trained", ...res });
    }
    // Test: the trained AI against the hand-set one, starter decks, seats and decks swapped every game.
    const [a, b] = STARTER_DECKS;
    let trained = 0;
    let handSet = 0;
    let unfinished = 0;
    for (let g = 0; g < r.games; g++) {
      post({ kind: "progress", text: `Test game ${g + 1} of ${r.games}: trained ${trained}, hand-set ${handSet}`, done: g, of: r.games });
      const decks = g % 2 ? [b!, a!] : [a!, b!];
      const trainedSeat = ((g >> 1) % 2) as 0 | 1;
      let s = Kernel.create({ ...(r.stage < 3 ? { stage: r.stage } : {}), seed: 31000 + g, names: ["A", "B"], decks: [[...decks[0]!.cards], [...decks[1]!.cards]], sectors: [[...decks[0]!.sectors], [...decks[1]!.sectors]], bosses: [decks[0]!.boss, decks[1]!.boss] });
      for (let n = 0; n < 2500 && s.winner === null; n++) {
        setWeights(r.stage, decider(s) === trainedSeat ? r.weights : null);
        const act = pickAi(s);
        if (!act) break;
        s = Kernel.apply(s, act);
      }
      if (s.winner === null) unfinished++;
      else if (s.winner === trainedSeat) trained++;
      else handSet++;
    }
    setWeights(r.stage, null);
    post({ kind: "tested", trained, handSet, unfinished, games: r.games });
  } catch (err) {
    post({ kind: "error", text: String((err as Error)?.message ?? err) });
  }
};
