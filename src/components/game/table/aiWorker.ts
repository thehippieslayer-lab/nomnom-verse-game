// A3: the AI thinking off the page, so the table never freezes while Hard (A2) looks ahead. It sends back its move and
// why (the AI log).
import { decide, setWeights, type AiNote, type Level, type Weights } from "@/engine/ai";
import type { GameAction, GameState } from "@/engine/types";

self.onmessage = (e: MessageEvent<{ id: number; level: Level; state: GameState; budgetMs?: number; weights?: Partial<Record<1 | 2 | 3, Weights>> }>) => {
  const { id, level, state, budgetMs, weights } = e.data;
  // The weights trained on the /train page, per rules stage (none: the defaults).
  for (const st of [1, 2, 3] as const) setWeights(st, weights?.[st] ?? null);
  let action: GameAction | null = null;
  let note: AiNote | null = null;
  try {
    ({ action, note } = decide(level, state, budgetMs));
  } catch {
    action = null;
  }
  (self as unknown as Worker).postMessage({ id, action, note });
};
