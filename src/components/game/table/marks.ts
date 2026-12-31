// The marks an action's events leave on the board. One list for the table, the card sandbox and an online match
// (broad handlers: the online table kept a copy of this list, which had fallen behind in nothing yet, and would have).
import type { GameEvent } from "../../../engine/journal.ts";
import type { StatKey } from "../../../engine/types.ts";

/** A floating mark on the board from one event: damage, a heal, a KO, a die. */
/** `equip`, `stat` and `level`: an Item attached, a stat raised or lowered, a Level-Up (engine/changes.ts). */
/** `ability`: a card's own printed line resolving (`on`: its trigger, as the face prints it; `cardId`: the card the
 *  line is printed on, which may be an Item on the target or the Sector it stands in). */
export type Fx = { key: number; kind: "damage" | "heal" | "ko" | "roll" | "attack" | "gene" | "slayer" | "equip" | "stat" | "level" | "ability"; target?: string; amount?: number; by?: string; cardId?: string; gene?: string; stat?: StatKey; role?: string; on?: string };

/**
 * One mark per event that has one. An `ability` event (audit 2026-12-21: "has a sound and no mark on the card") is
 * marked on the card it belongs to; a played Event card is left out, since it is already shown large over the board.
 */
export function eventMarks(events: readonly GameEvent[], nextKey: () => number): Fx[] {
  return events.flatMap((e): Fx[] => {
    const key = nextKey();
    if (e.type === "damage") return [{ key, kind: "damage", target: e.target, amount: e.amount }];
    if (e.type === "heal") return [{ key, kind: "heal", target: e.target, amount: e.amount }];
    if (e.type === "ko") return [{ key, kind: "ko", target: e.target, cardId: e.cardId }];
    if (e.type === "roll") return [{ key, kind: "roll", amount: e.value }];
    if (e.type === "attack") return [{ key, kind: "attack", target: e.target, by: e.attacker }];
    if (e.type === "gene") return [{ key, kind: "gene", target: e.who, gene: e.gene }];
    if (e.type === "slayer") return [{ key, kind: "slayer", target: e.target, by: e.by }];
    if (e.type === "ability" && e.on !== "EVENT") return [{ key, kind: "ability", target: e.who, cardId: e.cardId, on: e.on }];
    return [];
  });
}
