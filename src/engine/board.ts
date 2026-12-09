/**
 * The Dungeon (rulebook pp.5–6, 8, vi–vii).
 *
 * The two Dungeon Maps sit end to end: ten Sectors in a line, with a Lane down each side.
 * Lane L is the Lane explorer L's Party walks. It starts at L's Entrance, runs through L's own
 * five Sectors (Final Sector first), then the other explorer's five, and ends in their Final
 * Sector, where their Boss waits. The other explorer's Nomsters stand on Lane L, inside their
 * own five Sectors only. So a Party only ever meets enemy Nomsters and the enemy Boss.
 *
 * `Inst.space` counts spaces along the card's Lane in walking order. -1 is the Entrance.
 */
import { card, quietSector } from "../data/cards.ts";
import type { GameState, Inst } from "./types.ts";

/** Spaces per side when the Sector's face has not been read into its record yet. */
export const UNREAD_SECTOR_SPACES = 1;

export type LaneSector = {
  /** 0–9 in walking order along the Lane. */
  k: number;
  /** Whose Sector this is. */
  owner: 0 | 1;
  /** Index in that explorer's `sectors`. 0 is S1 (centre of the table), the last is the Final Sector. */
  index: number;
  cardId: string;
  /** First space of this Sector on the Lane. */
  first: number;
  spaces: number;
};

type Board = Pick<GameState, "players">;

/** A Party walks its own Lane. Nomsters and the Boss stand on the Lane the enemy Party walks. */
export function laneOf(i: Pick<Inst, "owner" | "loc">): 0 | 1 {
  return i.loc === "party" ? i.owner : ((i.owner ^ 1) as 0 | 1);
}

/**
 * K14: a Lane's layout depends only on the ten Sector cards, so it is worked out once for a pair of Sector lists (by
 * identity, then checked by content, so a list edited in place is laid out again).
 */
const layouts = new WeakMap<string[], { other: string[]; seen: string[]; lanes: [LaneSector[] | null, LaneSector[] | null] }>();

export function laneSectors(s: Board, lane: 0 | 1): LaneSector[] {
  const a = s.players[0]!.sectors;
  const b = s.players[1]!.sectors;
  let hit = layouts.get(a);
  const same = (x: string[], y: string[], off: number) => {
    for (let k = 0; k < x.length; k++) if (x[k] !== y[off + k]) return false;
    return true;
  };
  if (!hit || hit.other !== b || hit.seen.length !== a.length + b.length || !same(a, hit.seen, 0) || !same(b, hit.seen, a.length)) {
    hit = { other: b, seen: [...a, ...b], lanes: [null, null] };
    layouts.set(a, hit);
  }
  return (hit.lanes[lane] ??= buildLane(s, lane));
}

function buildLane(s: Board, lane: 0 | 1): LaneSector[] {
  const other = (lane ^ 1) as 0 | 1;
  const own = s.players[lane]!.sectors;
  const theirs = s.players[other]!.sectors;
  const order: { owner: 0 | 1; index: number; cardId: string }[] = [
    ...own.map((cardId, index) => ({ owner: lane, index, cardId })).reverse(),
    ...theirs.map((cardId, index) => ({ owner: other, index, cardId })),
  ];
  let first = 0;
  return order.map((o, k) => {
    const spaces = card(o.cardId).spaces ?? UNREAD_SECTOR_SPACES;
    const sec = { k, ...o, first, spaces };
    first += spaces;
    return sec;
  });
}

export function laneLength(s: Board, lane: 0 | 1): number {
  const secs = laneSectors(s, lane);
  const last = secs[secs.length - 1];
  return last ? last.first + last.spaces : 0;
}

export function sectorAt(s: Board, lane: 0 | 1, space: number): LaneSector | undefined {
  if (space < 0) return undefined;
  return laneSectors(s, lane).find((x) => space >= x.first && space < x.first + x.spaces);
}

export function sectorOf(s: Board, i: Pick<Inst, "owner" | "loc" | "space">): LaneSector | undefined {
  return sectorAt(s, laneOf(i), i.space);
}

/** The spaces of an explorer's Nomster Lane: their own five Sectors, on the Lane the enemy Party walks. */
export function homeSpaces(s: Board, owner: 0 | 1): number[] {
  const out: number[] = [];
  for (const sec of laneSectors(s, (owner ^ 1) as 0 | 1)) {
    if (sec.owner !== owner) continue;
    for (let n = 0; n < sec.spaces; n++) out.push(sec.first + n);
  }
  return out;
}

/** A Boss stands at the far end of the enemy Party's Lane, in its own Final Sector. */
export function bossSpace(s: Board, owner: 0 | 1): number {
  return laneLength(s, (owner ^ 1) as 0 | 1) - 1;
}

type Spot = { owner: 0 | 1; index: number };

/** The Sector card a card stands in, or a Relic lies under. */
function spot(s: Board, i: Inst): Spot | undefined {
  if (i.loc === "relic") return i.sector;
  const sec = sectorOf(s, i);
  return sec && { owner: sec.owner, index: sec.index };
}

/** A Sector's place, 0–9, in the line of ten. Two Sectors are the same distance apart on either Lane. */
function along(s: Board, p: Spot): number {
  return laneSectors(s, 0).find((x) => x.owner === p.owner && x.index === p.index)?.k ?? -1;
}

/**
 * Local (rulebook p.vi): same Lane and same Sector. A Relic lies under the whole Sector, so it is Local
 * to the cards of both Lanes there (owner rulings 2026-11-30).
 */
export function local(s: Board, a: Inst, b: Inst): boolean {
  if (a.loc === "relic" || b.loc === "relic") {
    const pa = spot(s, a);
    const pb = spot(s, b);
    return !!pa && !!pb && pa.owner === pb.owner && pa.index === pb.index;
  }
  if (laneOf(a) !== laneOf(b)) return false;
  const sa = sectorOf(s, a);
  const sb = sectorOf(s, b);
  return sa != null && sb != null && sa.k === sb.k;
}

/** How many Sectors apart on one Lane. Undefined across Lanes or off the map. */
export function sectorsApart(s: Board, a: Inst, b: Inst): number | undefined {
  if (a.loc === "relic" || b.loc === "relic") {
    const pa = spot(s, a);
    const pb = spot(s, b);
    return pa && pb ? Math.abs(along(s, pa) - along(s, pb)) : undefined;
  }
  if (laneOf(a) !== laneOf(b)) return undefined;
  const sa = sectorOf(s, a);
  const sb = sectorOf(s, b);
  if (!sa || !sb) return undefined;
  return Math.abs(sa.k - sb.k);
}

/** "Amos S3", "Amos S3 space 2", or "Entrance". */
export function describeSpace(s: Board, lane: 0 | 1, space: number): string {
  if (space < 0) return "Entrance";
  const sec = sectorAt(s, lane, space);
  if (!sec) return `space ${space}`;
  const name = `${s.players[sec.owner]!.name} S${sec.index + 1}`;
  return sec.spaces > 1 ? `${name} space ${space - sec.first + 1}` : name;
}

/** The same Sector, whichever Lane each card stands on ("while [this card] is in the same Sector"). */
export function sameSector(s: Board, a: Inst, b: Inst): boolean {
  const x = spot(s, a), y = spot(s, b);
  return !!x && !!y && x.owner === y.owner && x.index === y.index;
}

/**
 * The card whose rules a Sector has now: its own, or what rewrote it for a while (Tsunomigator). Its spaces are
 * always its own card's (laneSectors).
 */
export function sectorRules(s: Pick<GameState, "players" | "rewrites" | "stage">, owner: 0 | 1, index: number): string {
  // Basics (stage 1): no Sector effects. The Sector keeps its name, Region and spaces, and none of its text.
  if (s.stage === 1) return quietSector(s.players[owner]!.sectors[index]!);
  const r = s.rewrites?.find((x) => x.owner === owner && x.index === index);
  return r ? r.cardId : s.players[owner]!.sectors[index]!;
}
