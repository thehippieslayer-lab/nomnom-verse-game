// Reading the state: card definitions, genes, stats, who is where, and the log. No rules decisions.
// Split out of engine.ts in K10 with no change in behaviour.
import { card } from "../data/cards.ts";
import { homeSpaces, local, sectorAt, sectorOf } from "./board.ts";
import { d6 } from "./rng.ts";
import { note } from "./journal.ts";
import { carried, fits, gateOpen, genes as statGenes, hearts as statHearts, inReach, stat } from "./stats.ts";
import type { Ability, CardDef, Gear, GameState, Inst, Player } from "./types.ts";
import { nomsterOn } from "./reach.ts";

/**
 * A deep copy of plain game data (objects, arrays, strings, numbers, booleans, null). K14: faster than
 * structuredClone for the many small objects of a state.
 */
export function clone<T>(x: T): T {
  if (x === null || typeof x !== "object") return x;
  if (Array.isArray(x)) {
    const n = x.length;
    const a = new Array(n);
    for (let k = 0; k < n; k++) a[k] = clone(x[k]);
    return a as T;
  }
  const o: Record<string, unknown> = {};
  for (const k in x) o[k] = clone((x as Record<string, unknown>)[k]);
  return o as T;
}

export function defOf(inst: Inst): CardDef {
  return card(inst.cardId);
}

export function genesOf(s: GameState, inst: Inst): string[] {
  return statGenes(s, inst);
}

/** Attack Power when `vs` is given; plain power otherwise. */
export function powerOf(s: GameState, inst: Inst, vs?: Inst): number {
  return stat(s, inst, "power", vs);
}

export type Ab<K extends Ability["kind"]> = Extract<Ability, { kind: K }>;

/** The open lines of one kind this card (and what it has equipped) carries. */
export function lines<K extends Ability["kind"]>(
  s: GameState,
  i: Inst,
  kind: K,
): { cardId: string; a: Ab<K>; attached: boolean; gear?: Gear }[] {
  return carried(i, s)
    .filter((x) => x.a.kind === kind && gateOpen(s, i, x))
    .map((x) => ({ cardId: x.from.id, a: x.a as Ab<K>, attached: x.attached, ...(x.gear ? { gear: x.gear } : {}) }));
}

export function warpLine(s: GameState, i: Inst): Ab<"warp"> | undefined {
  return lines(s, i, "warp")[0]?.a;
}

/** Spaces a "may Warp to that Sector" line reaches: the Sector of each card its scope names. */
export function warpSpaces(s: GameState, inst: Inst): number[] {
  const w = warpLine(s, inst);
  if (!w || inst.ap < w.cost.ap) return [];
  const spaces = new Set<number>();
  for (const other of s.inst) {
    if (other.id === inst.id || currentHearts(s, other) <= 0) continue;
    if (other.loc !== "party" && other.loc !== "nomster" && other.loc !== "boss") continue;
    if (w.to.who === "allies" && other.owner !== inst.owner) continue;
    if (w.to.who === "enemies" && other.owner === inst.owner) continue;
    if (!fits(w.to, other) || !inReach(s, inst, other, w.to.where)) continue;
    spaces.add(other.space);
  }
  return [...spaces];
}

export function moveOf(s: GameState, inst: Inst): number {
  return stat(s, inst, "move");
}

export function partyOf(s: GameState, p: 0 | 1): Inst[] {
  return s.inst.filter((i) => i.owner === p && i.loc === "party");
}

export function nomsOf(s: GameState, p: 0 | 1): Inst[] {
  return s.inst.filter((i) => i.owner === p && i.loc === "nomster");
}

export function bossOf(s: GameState, p: 0 | 1): Inst | undefined {
  return s.inst.find((i) => i.owner === p && i.loc === "boss");
}

/** A Champion, or a Transformation whose class line makes it one ("Transform: Champion"). */
export function isChampion(c: CardDef): boolean {
  return c.type === "champion" || (c.type === "transformation" && c.classTypes.includes("champion"));
}

export function isPathfinder(c: CardDef): boolean {
  return c.pathfinder === true;
}

export function canStart(c: CardDef): boolean {
  return (c.type === "champion" || isPathfinder(c)) && hasBody(c);
}

export function needsBody(c: CardDef): boolean {
  return c.type === "champion" || c.type === "nomster" || c.type === "boss";
}

export function hasBody(c: CardDef): boolean {
  return (c.hearts != null && c.hearts > 0) || (c.xStats?.includes("hearts") ?? false);
}

export function freeNomsterSpaces(s: GameState, who: 0 | 1): number[] {
  return homeSpaces(s, who).filter((sp) => !nomsterOn(s, who, sp));
}

/** Key cards (rulebook p.vi): only one copy under your control at a time. */
export function keyTaken(s: GameState, who: 0 | 1, c: CardDef): boolean {
  // "You may only have 1 card named 'Game Ghost' under your control."
  const lim = (c.abilities ?? []).find((a) => a.kind === "limit");
  if (lim?.kind === "limit" && s.inst.some((i) => i.owner === who && card(i.cardId).name.includes(lim.named))) return true;
  // All Relics are Unique, key printed or not (owner ruling 2026-12-05; rulebook p.11).
  if (!c.unique && c.type !== "relic") return false;
  return s.inst.some(
    (i) =>
      (i.owner === who && (i.cardId === c.id || (i.under ?? []).includes(c.id))) ||
      i.gear.some((g) => g.owner === who && g.cardId === c.id),
  );
}

/**
 * One d6 from the match's single dice stream (ENGINE_BLUEPRINT §8): roll number `s.dice` of this seed.
 * Nothing else salts it, so a replay reproduces every roll.
 */
export function roll(s: GameState): number {
  const r = d6(s.seed, s.dice);
  s.dice += 1;
  note(s, { type: "roll", value: r });
  return r;
}

export function heartsLeft(s: GameState, i: Inst): number {
  return currentHearts(s, i);
}

export function currentHearts(s: GameState, i: Inst): number {
  return statHearts(s, i);
}

/** A log line only one explorer may read in full; the other reads `others` (K12). */
export const PRIVATE = "\u0001";

/**
 * Add a line to the log. `secret`: the line names something only `who` may see (a card searched into their hand);
 * every other reader gets `others` instead. `logLine` decodes it for a reader.
 */
export function log(s: GameState, msg: string, secret?: { who: 0 | 1; others: string }) {
  const line = secret ? `${PRIVATE}${secret.who}${PRIVATE}${msg}${PRIVATE}${secret.others}` : msg;
  s.log = [...s.log, line].slice(-80);
}

/** A log line as `reader` may read it; `null` reads everything (a developer's view). */
export function logLine(line: string, reader: 0 | 1 | null): string {
  if (!line.startsWith(PRIVATE)) return line;
  const [, who, full, others] = line.split(PRIVATE);
  return reader === null || Number(who) === reader ? full! : others!;
}

export function unique(ids: string[]): string[] {
  return [...new Set(ids)];
}

export function rival(p: 0 | 1): 0 | 1 {
  return (p ^ 1) as 0 | 1;
}

export function otherLocals(s: GameState, at: Inst, exclude: string): Inst[] {
  return s.inst.filter(
    (i) =>
      i.id !== exclude &&
      local(s, i, at) &&
      // A Relic counts as a Local of its Sector for damage (owner ruling 2026-11-30).
      (i.loc === "party" || i.loc === "nomster" || i.loc === "boss" || i.loc === "relic") &&
      currentHearts(s, i) > 0,
  );
}


export const ON_BOARD = new Set<Inst["loc"]>(["party", "nomster", "boss"]);

export function takeFromHand(p: Player, id: string) {
  const ix = p.hand.indexOf(id);
  if (ix >= 0) p.hand.splice(ix, 1);
}

export function mustInst(s: GameState, id: string): Inst {
  const i = s.inst.find((x) => x.id === id);
  if (!i) throw new Error("missing inst " + id);
  return i;
}

/** Two printed names for one card: spaces, apostrophes and case aside (owner ruling 2026-11-20: Sword Head / Swordhead). */
export function sameName(a: string, b: string): boolean {
  const k = (x: string) => x.toLowerCase().replace(/[\s'’”"]/g, "");
  return k(a) === k(b);
}

/** Does this Sector hold a card named `name`: the Sector card, a Relic under it, or a card standing in it? */
export function sectorHolds(s: GameState, spot: { owner: 0 | 1; index: number }, name: string): boolean {
  const sec = s.players[spot.owner]!.sectors[spot.index];
  if (sec && sameName(card(sec).name, name)) return true;
  return s.inst.some((i) => {
    if (!sameName(defOf(i).name, name) || currentHearts(s, i) <= 0) return false;
    if (i.loc === "relic") return i.sector?.owner === spot.owner && i.sector.index === spot.index;
    if (!ON_BOARD.has(i.loc)) return false;
    const at = sectorOf(s, i);
    return !!at && at.owner === spot.owner && at.index === spot.index;
  });
}

/** Free Nomster spaces a card may be Called into: "Can only be Called into Sectors containing …" narrows them. */
export function callSpaces(s: GameState, who: 0 | 1, cardId: string): number[] {
  const need = (card(cardId).abilities ?? []).filter((a) => a.kind === "call-into").map((a) => (a as { contains: string }).contains);
  return freeNomsterSpaces(s, who).filter((sp) => {
    if (!need.length) return true;
    const sec = sectorAt(s, (who ^ 1) as 0 | 1, sp);
    return !!sec && need.every((n) => sectorHolds(s, { owner: sec.owner, index: sec.index }, n));
  });
}

/** The Activate line an action names: by card, and by name where the card prints more than one. */
export function activateLine(s: GameState, i: Inst, a: { cardId: string; name?: string }) {
  return lines(s, i, "activate").find((x) => x.cardId === a.cardId && (a.name == null || x.a.name === a.name));
}
