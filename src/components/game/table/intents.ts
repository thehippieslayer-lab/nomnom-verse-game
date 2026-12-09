/**
 * T3: the legal actions, grouped the way a player touches the table: by the card they start from (a card in hand, a
 * card in play, a Sector) and the place they land on (a card, a space, a Party slot, a Sector). The kernel still
 * decides what is legal; this only sorts its list.
 *
 * Keys:
 * - `hand:<cardId>`: a card in hand (copies of one card act the same).
 * - `inst:<id>`: a card in play.
 * - `sector:<owner>:<index>`: a Sector.
 * - `space:<lane>:<space>`: a space on a Lane (-1 is the Entrance).
 * - `slot:party:<n>`: an empty Party slot.
 */
import { card } from "@/data/cards";
import { describeAction } from "@/engine/debug";
import type { GameAction, GameState } from "@/engine/types";

export type Intent = {
  action: GameAction;
  /** Where the action starts: the card the player taps first. Null for the phase-level ones (pass, roll, choose). */
  source: string | null;
  /** Where it lands, when it lands somewhere: the player taps it second. */
  target: string | null;
  /** The engine's own words for it. */
  label: string;
  /** A short verb for a button on the selected card ("Attack", "Rest", "Play"). */
  verb: string;
};

export function intentOf(s: GameState, a: GameAction): Intent {
  const label = describeAction(s, a);
  const it = (source: string | null, target: string | null, verb: string): Intent => ({ action: a, source, target, label, verb });
  switch (a.type) {
    case "call":
      if (a.returnAlly) return it(`hand:${a.cardId}`, `inst:${a.returnAlly}`, "Call, returning");
      if (a.dest === "party") return it(`hand:${a.cardId}`, `slot:party:${a.slot}`, "Call");
      return it(`hand:${a.cardId}`, a.space != null ? `space:${(s.active ^ 1) as 0 | 1}:${a.space}` : null, "Call");
    case "attach":
      return it(`hand:${a.cardId}`, `inst:${a.targetId}`, "Attach");
    case "transform":
      return it(`hand:${a.cardId}`, `inst:${a.targetId}`, "Transform");
    case "call_event":
      return it(`hand:${a.cardId}`, null, "Play");
    case "call_relic":
      return it(`hand:${a.cardId}`, `sector:${a.sectorOwner}:${a.index}`, "Call under");
    case "choose_starter":
      return it(`hand:${a.cardId}`, null, "Start with this");
    case "move":
    case "warp": {
      const i = s.inst.find((x) => x.id === a.instId);
      const lane = i ? (i.loc === "party" ? i.owner : ((i.owner ^ 1) as 0 | 1)) : 0;
      return it(`inst:${a.instId}`, `space:${lane}:${a.space}`, a.type === "warp" ? "Warp" : "Move");
    }
    case "attack":
      return it(`inst:${a.instId}`, `inst:${a.targetId}`, "Attack");
    case "tame":
      return it(`inst:${a.instId}`, `inst:${a.targetId}`, "Tame");
    case "declare_move":
      return it(`inst:${a.instId}`, null, "Move");
    case "end_move":
      return it(`inst:${a.instId}`, null, "Stop here");
    case "activate":
      return it(`inst:${a.instId}`, null, a.name ?? "Activate");
    case "rest":
      return it(`inst:${a.instId}`, null, "Rest");
    case "dig":
      return it(`inst:${a.instId}`, null, "Dig");
    case "level_up":
      return it(`inst:${a.instId}`, null, "Level up");
    case "swap":
      return it(`inst:${a.instId}`, null, `Swap for ${card(a.with).label ?? card(a.with).name}`);
    case "release":
      return it(`inst:${a.instId}`, null, a.cardId ? "Release item" : "Release");
    case "sector_activate":
      return it(`sector:${a.sectorOwner}:${a.index}`, null, "Use");
    default:
      return it(null, null, label);
  }
}

export type Intents = {
  all: Intent[];
  /** Phase-level actions: pass, roll, keep, choose, Responses with no card to start from. */
  general: Intent[];
  /** Every key that starts at least one action. */
  sources: Set<string>;
  bySource: Map<string, Intent[]>;
};

export function intents(s: GameState, legal: GameAction[]): Intents {
  const all = legal.map((a) => intentOf(s, a));
  const bySource = new Map<string, Intent[]>();
  const general: Intent[] = [];
  for (const i of all) {
    if (!i.source) {
      general.push(i);
      continue;
    }
    const list = bySource.get(i.source) ?? [];
    list.push(i);
    bySource.set(i.source, list);
  }
  return { all, general, sources: new Set(bySource.keys()), bySource };
}

/** The targets a selected source can land on, each with the actions that land there. */
export function targetsOf(list: Intent[]): Map<string, Intent[]> {
  const out = new Map<string, Intent[]>();
  for (const i of list) {
    if (!i.target) continue;
    const l = out.get(i.target) ?? [];
    l.push(i);
    out.set(i.target, l);
  }
  return out;
}
