import type { GameAction, GameState } from "./types.ts";

/**
 * What plays itself for the person at the table (owner, 2026-12-04): a card at 0 AP that has acted Rests (rulebook p.14:
 * at 0 AP the card must Rest), when it has nothing else it could do; and a phase with nothing to do in it is passed (a
 * Release of your own card is always offered and never needed, so it does not count).
 */
export function autoStep(s: GameState, legal: GameAction[]): GameAction | null {
  if (s.queue.length || s.window || s.combat || s.moving || s.stack.length) return null;
  const me = s.active;
  for (const i of s.inst) {
    if (i.owner !== me || i.resting || i.ap > 0 || !i.actedThisTurn) continue;
    const rest = legal.find((a) => a.type === "rest" && a.instId === i.id);
    if (!rest) continue;
    const other = legal.some((a) => "instId" in a && a.instId === i.id && a.type !== "rest" && a.type !== "release" && a.type !== "level_up");
    if (!other) return rest;
  }
  const pass = legal.find((a) => a.type === "pass_phase");
  if (pass && legal.every((a) => a.type === "pass_phase" || a.type === "release")) return pass;
  return null;
}
