/**
 * K13: the structured log. Each action leaves `s.events`: what happened, as data, for the table to animate and to
 * rebuild the board from. Two kinds:
 *
 * - **Narrative events**, recorded where they happen, in order: an Attack declared, a die rolled, damage dealt, a
 *   heal, a KO.
 * - **Board events**, worked out by comparing the state before and after the action: a card entering, changing or
 *   leaving play, an explorer's counts (XP, DP, hand, deck, Discard), and the turn.
 *
 * A consumer that applies every action's events in order to an empty board ends with the board of the state
 * (`replayBoard`). Events carry nothing hidden but a face-down card's id before the reveal, which a view hides.
 */
import type { GameState, GeneticId, Inst } from "./types.ts";

/** A card in play as the table draws it. */
export type CardShown = Pick<Inst, "id" | "cardId" | "owner" | "loc" | "slot" | "space" | "damage" | "level" | "resting" | "stunned" | "ap"> & {
  gear: string[];
  digging?: boolean;
};

export type GameEvent =
  | { type: "attack"; attacker: string; target: string }
  | { type: "roll"; value: number }
  | { type: "damage"; target: string; amount: number; source?: string; kind: string }
  | { type: "heal"; target: string; amount: number }
  | { type: "ko"; target: string; cardId: string; killer: 0 | 1 | null }
  /** A gene took effect on `who` (owner, 2026-12-05: a sound for each activated and triggered gene). */
  | { type: "gene"; gene: GeneticId; who: string }
  /** A card's printed line started to resolve (a trigger, an Activate, an Event), for its own sound. */
  | { type: "ability"; cardId: string; who: string; on: string }
  /** A SLAYER line triggered: `by` KO'd `target`. */
  | { type: "slayer"; by: string; target: string }
  /** A card entered play, or one in play changed (moved, was damaged, levelled, Rested, …): its whole shown state. */
  | { type: "card"; card: CardShown }
  /** A card left play (KO'd, Released, Returned, Transformed away). */
  | { type: "gone"; id: string }
  | { type: "player"; who: 0 | 1; xp: number; dpFree: number; hand: number; deck: number; discard: string[] }
  | { type: "turn"; turn: number; phase: string; active: 0 | 1; winner: 0 | 1 | null };

/** Record a narrative event on the action being applied. */
export function note(s: GameState, e: GameEvent): void {
  (s.events ??= []).push(e);
}

const IN_PLAY = new Set<Inst["loc"]>(["party", "nomster", "boss", "relic"]);

function shown(i: Inst): CardShown {
  const c: CardShown = {
    id: i.id,
    cardId: i.cardId,
    owner: i.owner,
    loc: i.loc,
    slot: i.slot,
    space: i.space,
    damage: i.damage,
    level: i.level,
    resting: i.resting,
    stunned: i.stunned,
    ap: i.ap,
    gear: i.gear.map((g) => `${g.cardId}:${g.role}`),
  };
  if (i.digging) c.digging = true;
  return c;
}

/** K14: the fields `shown` copies, compared directly. */
function sameShown(a: Inst, b: Inst): boolean {
  if (
    a.cardId !== b.cardId || a.owner !== b.owner || a.loc !== b.loc || a.slot !== b.slot || a.space !== b.space || a.damage !== b.damage ||
    a.level !== b.level || a.resting !== b.resting || a.stunned !== b.stunned || a.ap !== b.ap || !!a.digging !== !!b.digging || a.gear.length !== b.gear.length
  )
    return false;
  for (let k = 0; k < a.gear.length; k++) if (a.gear[k]!.cardId !== b.gear[k]!.cardId || a.gear[k]!.role !== b.gear[k]!.role) return false;
  return true;
}

/** The board events between two states: what entered, changed or left, the explorers' counts, the turn. */
export function boardEvents(before: GameState | null, after: GameState): GameEvent[] {
  const out: GameEvent[] = [];
  const was = new Map((before?.inst ?? []).filter((i) => IN_PLAY.has(i.loc)).map((i) => [i.id, i]));
  const now = after.inst.filter((i) => IN_PLAY.has(i.loc));
  for (const i of now) {
    const b = was.get(i.id);
    if (!b || !sameShown(b, i)) out.push({ type: "card", card: shown(i) });
  }
  const ids = new Set(now.map((i) => i.id));
  for (const id of was.keys()) if (!ids.has(id)) out.push({ type: "gone", id });
  after.players.forEach((p, n) => {
    const b = before?.players[n];
    const e = { type: "player" as const, who: p.id, xp: p.xp, dpFree: p.dpFree, hand: p.hand.length, deck: p.deck.length, discard: [...p.discard] };
    if (!b || b.xp !== e.xp || b.dpFree !== e.dpFree || b.hand.length !== e.hand || b.deck.length !== e.deck || b.discard.join() !== e.discard.join()) out.push(e);
  });
  if (!before || before.turn !== after.turn || before.phase !== after.phase || before.active !== after.active || before.winner !== after.winner) {
    out.push({ type: "turn", turn: after.turn, phase: after.phase, active: after.active, winner: after.winner });
  }
  return out;
}

/** What a table that only ever saw events knows of the board. */
export type BoardModel = {
  cards: Map<string, CardShown>;
  players: [Omit<Extract<GameEvent, { type: "player" }>, "type"> | null, Omit<Extract<GameEvent, { type: "player" }>, "type"> | null];
  turn: Omit<Extract<GameEvent, { type: "turn" }>, "type"> | null;
};

export function emptyBoard(): BoardModel {
  return { cards: new Map(), players: [null, null], turn: null };
}

/** Fold one action's events into the model. */
export function replayBoard(m: BoardModel, events: GameEvent[]): BoardModel {
  for (const e of events) {
    if (e.type === "card") m.cards.set(e.card.id, e.card);
    else if (e.type === "gone") m.cards.delete(e.id);
    else if (e.type === "player") {
      const { type: _t, ...rest } = e;
      m.players[e.who] = rest;
    } else if (e.type === "turn") {
      const { type: _t, ...rest } = e;
      m.turn = rest;
    }
  }
  return m;
}
