/**
 * The table companion for paper play (owner, 2026-12-21; the idea from the Riftbound Chronicle comparison,
 * RIFTBOUND_COMPARE.md §5). Set the sandbox's board from a physical game; the companion says what the AI would play for
 * whoever decides now, and why: its reasons (the AI log's own, ai.ts decide), the move it means to make next, and the
 * best moves it passed over. The engine checks legality, so a suggestion is always a legal move; the AI reads the
 * deciding explorer's view, so the opponent's hand stays hidden from it as it would at the table.
 */
import { decide, decider, type Level } from "./ai.ts";
import { describeAction } from "./debug.ts";
import type { GameAction, GameState } from "./types.ts";

export type Suggestion = {
  /** Who the suggestion is for: the explorer who decides now. */
  who: string;
  level: Level;
  action: GameAction;
  /** The move as a person reads it. */
  did: string;
  /** Why, biggest reason first. */
  why: string[];
  /** The move it means to make next, when its plan has two steps. */
  next?: string;
  /** The best moves it did not make, and how much lower it scored each (Hard: lower over its played-out games). */
  passed: { did: string; by: number }[];
  /** How many legal moves there were. */
  options: number;
};

/** What the AI at `level` would play now, with its reasons. Null when nobody can act (the game is over). */
export function suggest(s: GameState, level: Level = "normal", budgetMs = 1500): Suggestion | null {
  const { action, note } = decide(level, s, budgetMs);
  if (!action) return null;
  return {
    who: s.players[decider(s)]!.name,
    level,
    action,
    did: note?.did ?? describeAction(s, action),
    why: note?.why ?? [],
    ...(note?.next ? { next: note.next } : {}),
    passed: note?.passed ?? [],
    options: note?.options ?? 1,
  };
}
