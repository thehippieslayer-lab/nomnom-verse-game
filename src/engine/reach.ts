// Movement and range on the Dungeon Map: blocking Nomsters, Passing, the Entrance, and who can Attack whom.
// Split out of engine.ts in K10 with no change in behaviour.
import { laneOf, local, sectorsApart } from "./board.ts";
import { longRange, mayHitFlying } from "./genes.ts";
import { hasKeyword } from "./stats.ts";
import type { GameState, Inst } from "./types.ts";
import { currentHearts, genesOf } from "./query.ts";

export function nomsterOn(s: GameState, owner: 0 | 1, space: number, ignoreId?: string): boolean {
  return s.inst.some(
    (i) =>
      i.loc === "nomster" &&
      i.owner === owner &&
      i.space === space &&
      i.id !== ignoreId &&
      currentHearts(s, i) > 0,
  );
}

export function mayPass(s: GameState, mover: Inst, blocker: Inst): boolean {
  // Digger (p.23): while Digging it "may Pass Enemies and be Passed by Enemies".
  if (mover.digging || blocker.digging) return true;
  // Restful Bonfire: "Local Enemies may be Passed without Combat."
  if (hasKeyword(s, blocker, "may-be-passed")) return true;
  if (hasKeyword(s, blocker, "cannot-be-passed")) return false;
  if (blocker.attackedThisTurn) return true;
  // "Out of range": the mover could not Attack it even as a Local (Flying, without a way to reach it).
  return !canHit(s, mover, blocker);
}

export function pathBlocked(s: GameState, mover: Inst, dest: number): boolean {
  const from = mover.space < 0 ? -1 : mover.space;
  for (const b of s.inst) {
    if (b.loc !== "nomster" || b.owner === mover.owner) continue;
    if (laneOf(b) !== laneOf(mover)) continue;
    if (currentHearts(s, b) <= 0) continue;
    const inWay = dest > from ? from <= b.space && dest > b.space : b.space < from && b.space > dest;
    if (!inWay) continue;
    if (!mayPass(s, mover, b)) return true;
  }
  return false;
}

/** Could `a` Attack `t` if it were in range? Flying needs Flying, Reach or Long Range. */
export function canHit(s: GameState, a: Inst, t: Inst): boolean {
  if (!genesOf(s, t).includes("flying")) return true;
  return mayHitFlying(genesOf(s, a));
}

/**
 * Range is the attacker's own Sector on its Lane (a Local, rulebook p.vi). Long Range adds the
 * adjacent Sectors of that Lane (p.iv). Nothing reaches across to the other Lane.
 */
export function targets(s: GameState, a: Inst): Inst[] {
  const enemy: 0 | 1 = a.owner === 0 ? 1 : 0;
  const mine = genesOf(s, a);
  const pool = s.inst.filter((t) => {
    // A Relic is neither Ally nor Enemy: either side may Attack it (p.11).
    if (t.loc === "relic") {
      const apart = sectorsApart(s, a, t);
      return currentHearts(s, t) > 0 && apart != null && (apart === 0 || longRange(mine, apart));
    }
    if (t.owner !== enemy) return false;
    if (t.loc !== "party" && t.loc !== "nomster" && t.loc !== "boss") return false;
    // Owner ruling 2026-11-29: Nomsters cannot Attack the enemy Boss.
    if (a.loc === "nomster" && t.loc === "boss") return false;
    if (currentHearts(s, t) <= 0) return false;
    // Digger (p.23): a Digging card cannot be Attacked.
    if (t.digging) return false;
    const apart = sectorsApart(s, a, t);
    if (apart == null) return false;
    // Northstar Barrier: "Locals cannot be targeted by Long Range Attacks" (an Attack from another Sector).
    if (apart !== 0 && hasKeyword(s, t, "no-long-range-target")) return false;
    return apart === 0 || longRange(mine, apart);
  }).filter((t) => canHit(s, a, t));
  const taunt = pool.filter((t) => local(s, a, t) && hasKeyword(s, t, "must-be-targeted"));
  return taunt.length ? taunt : pool;
}


/**
 * Owner ruling 2026-11-30: Quick Reflex only triggers when the Attacker is within the defending card's
 * range (its own Sector; the adjacent one too if it has Long Range), unless the card says otherwise.
 * Owner ruling 2026-12-01: "within range" means the defending card could Attack the Attacker, so a
 * Flying Attacker needs a defender with Flying, Reach or Long Range.
 */
export function reflexInRange(s: GameState, atk: Inst, def: Inst): boolean {
  if (hasKeyword(s, def, "reflex-any-range")) return true;
  if (!canHit(s, def, atk)) return false;
  const apart = sectorsApart(s, def, atk);
  return apart === 0 || (apart != null && longRange(genesOf(s, def), apart));
}

/**
 * Why `a` cannot Attack `t`, in a player's words, for the table to show on a card that is near but not a target; null
 * when `t` is a target, is not an Enemy body (or a Relic), or is too far away to be worth a note (beyond the next Sector).
 * The reasons follow `targets()` check for check.
 */
export function whyNotTarget(s: GameState, a: Inst, t: Inst): string | null {
  const isRelic = t.loc === "relic";
  if (!isRelic && (t.owner === a.owner || (t.loc !== "party" && t.loc !== "nomster" && t.loc !== "boss"))) return null;
  if (currentHearts(s, t) <= 0) return null;
  const apart = sectorsApart(s, a, t);
  if (apart == null || apart > 1) return null;
  if (targets(s, a).some((x) => x.id === t.id)) return null;
  const mine = genesOf(s, a);
  if (!isRelic) {
    if (a.loc === "nomster" && t.loc === "boss") return "Nomsters can't Attack a Boss";
    if (t.digging) return "Digging: can't be Attacked (it can be Passed)";
    if (apart !== 0 && hasKeyword(s, t, "no-long-range-target")) return "Can't be hit from another Sector";
  }
  if (apart !== 0 && !longRange(mine, apart)) return "Out of range: needs Long Range";
  if (!isRelic && !canHit(s, a, t)) return "Flying: needs Flying, Reach or Long Range";
  return "Another Enemy here must be Attacked first";
}
