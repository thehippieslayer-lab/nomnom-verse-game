/**
 * K12: what one explorer may see of a match. The kernel works on the whole state; the table and the AI read a view.
 *
 * Hidden from the viewer:
 * - the other explorer's hand (its size shows), and both decks (sizes only; the viewer does not know their own order);
 * - before the reveal (rulebook p.06), the other explorer's starting Champion, Sectors and Boss;
 * - the other explorer's pending decision: that they are deciding shows, not what they may pick;
 * - the dice seed and roll count, from which every future roll and shuffle could be worked out;
 * - log lines naming a card only the other explorer saw (a card searched from their deck into their hand).
 *
 * A view is for reading. It is not a state to play on: `Kernel.apply` needs the whole state.
 */
import { logCount, logLine } from "./query.ts";
import type { GameState, Pending } from "./types.ts";

/** The id a view puts where a card is face down. `card(HIDDEN)` is a virtual "Face-down card". */
export const HIDDEN = "hidden";

export function view(s: GameState, who: 0 | 1): GameState {
  // The log is rebuilt line by line below, so it is not copied first (it grows all match: copying it made every view slower).
  const { log: _log, ...rest } = s;
  const v = structuredClone(rest) as GameState;
  v.seed = 0;
  v.dice = 0;
  for (const p of v.players) {
    p.deck = p.deck.map(() => HIDDEN);
    if (p.id === who) continue;
    p.hand = p.hand.map(() => HIDDEN);
    if (!s.revealed) {
      p.sectors = p.sectors.map(() => HIDDEN);
      p.bossId = HIDDEN;
      if (p.starter) p.starter = HIDDEN;
    }
  }
  if (!s.revealed) {
    for (const i of v.inst) {
      if (i.owner === who) continue;
      i.cardId = HIDDEN;
      i.gear = [];
    }
  }
  v.queue = v.queue.map((q): Pending =>
    q.who === who
      ? q
      : { who: q.who, prompt: `${s.players[q.who]!.name} is deciding.`, options: q.options.map(() => ({ label: "(hidden)", value: null })), then: { do: "hidden", ctx: {} } },
  );
  v.log = s.log.map((l) => logLine(l, who));
  // K13's events: a card face down to this viewer shows face down there too.
  if (!s.revealed && v.events) {
    v.events = v.events.map((e) => (e.type === "card" && e.card.owner !== who ? { ...e, card: { ...e.card, cardId: HIDDEN, gear: [] } } : e));
  }
  return v;
}

/** The log as `reader` may read it (`null`: everything, for the sandbox and the debug screen). */
export function logFor(s: GameState, reader: 0 | 1 | null): string[] {
  return s.log.map((l) => logLine(l, reader));
}

/**
 * The lines logged since the count stood at `since` (a `logCount` taken earlier), as `reader` may read them. The log
 * holds only its last 80 lines, so "what is new" is counted, never read off the log's length (audit 2026-12-21: the
 * online server and the sandbox did, and lost every line after the 80th). More than 80 new lines: the last 80.
 */
export function logSince(s: GameState, since: number, reader: 0 | 1 | null): string[] {
  const added = Math.max(0, Math.min(logCount(s) - since, s.log.length));
  return added ? s.log.slice(s.log.length - added).map((l) => logLine(l, reader)) : [];
}

/** The last `n` lines of the log as `reader` may read it: for screens that show only the end, without reading the whole match. */
export function logTail(s: GameState, reader: 0 | 1 | null, n: number): string[] {
  return s.log.slice(-n).map((l) => logLine(l, reader));
}
