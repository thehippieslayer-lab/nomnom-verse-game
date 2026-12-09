/**
 * What changed on a card between two states, for the table and the replay map to animate (owner, 2026-12-06: "add an
 * animation for equipping an item and animations for stats and stat boosts"): an Item, Companion or Hex attached, a
 * stat raised or lowered (by a Sector, an aura, a gene, an Item, a level), and a Level-Up. Only cards in play in both
 * states are compared (a card entering play shows its spawn, not a boost); gear is compared on any card in play.
 */
import { readOnly, stat } from "./stats.ts";
import type { GameState, Inst, StatKey } from "./types.ts";

export type Change =
  | { kind: "equip"; target: string; cardId: string; role: "equipped" | "packed" | "companion" | "hex" }
  | { kind: "stat"; target: string; key: StatKey; delta: number; now: number }
  | { kind: "level"; target: string; level: number };

const BODY = new Set<Inst["loc"]>(["party", "nomster", "boss"]);
/** The stats a boost shows on, in the order they are drawn. */
export const STAT_KEYS: StatKey[] = ["power", "hearts", "ap", "move", "utility"];

function stats(s: GameState, i: Inst): Partial<Record<StatKey, number>> {
  const out: Partial<Record<StatKey, number>> = {};
  for (const k of STAT_KEYS) {
    try {
      out[k] = readOnly(() => stat(s, i, k));
    } catch {
      // A view may hide what a stat reads (a face-down card); that stat is not shown.
    }
  }
  return out;
}

export function changes(before: GameState | null, after: GameState): Change[] {
  if (!before) return [];
  const out: Change[] = [];
  const was = new Map(before.inst.filter((i) => BODY.has(i.loc)).map((i) => [i.id, i]));
  for (const i of after.inst) {
    if (!BODY.has(i.loc)) continue;
    const p = was.get(i.id);
    // Gear newly attached (an Item equipped or packed, a Companion, a Hex).
    const had = new Set((p?.gear ?? []).map((g) => `${g.id}:${g.role}`));
    for (const g of i.gear) if (!had.has(`${g.id}:${g.role}`)) out.push({ kind: "equip", target: i.id, cardId: g.cardId, role: g.role });
    if (!p || p.cardId !== i.cardId) continue;
    if (i.level > p.level) out.push({ kind: "level", target: i.id, level: i.level });
    const a = stats(before, p);
    const b = stats(after, i);
    for (const k of STAT_KEYS) {
      const x = a[k];
      const y = b[k];
      if (x === undefined || y === undefined || x === y) continue;
      out.push({ kind: "stat", target: i.id, key: k, delta: y - x, now: y });
    }
  }
  return out;
}
