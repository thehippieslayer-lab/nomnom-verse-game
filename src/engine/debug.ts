import { logFor } from "./view.ts";
import { card } from "../data/cards.ts";
import { describeSpace, laneOf } from "./board.ts";
import { heartsLeft } from "./engine.ts";
import type { GameAction, GameState, Inst } from "./types.ts";

function where(s: GameState, instId: string, space: number): string {
  const i = s.inst.find((x) => x.id === instId);
  return i ? describeSpace(s, laneOf(i), space) : `space ${space}`;
}

function body(s: GameState, id: string): string {
  const i = s.inst.find((x) => x.id === id);
  return i ? card(i.cardId).name : id;
}

/** One line a person can read. Every action type is named here. */
export function describeAction(s: GameState, a: GameAction): string {
  switch (a.type) {
    case "roll_order":
      return "Roll for turn order";
    case "choose_first":
      return `${s.players[a.player]!.name} goes first`;
    case "mulligan":
      return "Mulligan";
    case "keep_hand":
      return "Keep hand";
    case "choose_starter":
      return `Start ${card(a.cardId).name}`;
    case "ack_reveal":
      return "Reveal dungeon";
    case "pass_phase":
      return "Pass phase";
    case "call":
      return a.returnAlly
        ? `Call ${card(a.cardId).name} onto ${body(s, a.returnAlly)}'s sector, returning them`
        : a.space != null
          ? `Call ${card(a.cardId).name} onto ${describeSpace(s, (s.active ^ 1) as 0 | 1, a.space)}`
          : `Call ${card(a.cardId).name} into ${a.dest} slot ${a.slot + 1}`;
    case "attach":
      return `Attach ${card(a.cardId).name} to ${body(s, a.targetId)}`;
    case "transform":
      return `Transform ${body(s, a.targetId)} into ${card(a.cardId).name}`;
    case "call_event":
      return `Play ${card(a.cardId).name}`;
    case "call_relic":
      return `Call ${card(a.cardId).name} under ${s.players[a.sectorOwner]!.name} S${a.index + 1}`;
    case "move":
      return `Move ${body(s, a.instId)} to ${where(s, a.instId, a.space)}`;
    case "warp":
      return `Warp ${body(s, a.instId)} to ${where(s, a.instId, a.space)}`;
    case "attack":
      return `Attack ${body(s, a.targetId)} with ${body(s, a.instId)}`;
    case "pass_combat":
      return "Pass combat";
    case "pass_response":
      return "Pass (no Response)";
    case "declare_move":
      return `Declare a Move with ${body(s, a.instId)}`;
    case "end_move":
      return `Stop ${body(s, a.instId)} here`;
    case "tame":
      return `${body(s, a.instId)} takes ${body(s, a.targetId)} as a Companion`;
    case "activate":
      return `Activate ${a.name ?? card(a.cardId).name} on ${body(s, a.instId)}`;
    case "rest":
      return `Rest ${body(s, a.instId)}`;
    case "dig":
      return `Dig with ${body(s, a.instId)}`;
    case "sector_activate":
      return `Use ${card(s.players[a.sectorOwner]!.sectors[a.index]!).name} (${s.players[a.sectorOwner]!.name} S${a.index + 1})`;
    case "level_up":
      return `Level up ${body(s, a.instId)}`;
    case "swap":
      return `Swap ${card(a.cardId).name} for ${card(a.with).name} on ${body(s, a.instId)}`;
    case "release":
      return a.cardId
        ? `Release ${card(a.cardId).name} from ${body(s, a.instId)}`
        : `Release ${body(s, a.instId)}`;
    case "choose":
      return s.queue[0]?.options[a.index]?.label ?? `Choose option ${a.index + 1}`;
    default: {
      const _never: never = a;
      return String(_never);
    }
  }
}

export function describeInst(s: GameState, i: Inst): string {
  const c = card(i.cardId);
  const hp = heartsLeft(s, i);
  const flags = [
    i.resting ? "resting" : "",
    i.stunned ? "stunned" : "",
    i.enteredThisTurn ? "entrance" : "",
  ].filter(Boolean);
  return [
    i.id,
    c.name,
    `p${i.owner}`,
    i.loc,
    `lane${laneOf(i)} sp${i.space}`,
    `${hp}/${i.hearts}hp`,
    `ap${i.ap}`,
    `lv${i.level}`,
    flags.join(","),
    i.under?.length ? `on:${i.under.map((id) => card(id).name).join(",")}` : "",
    ...(["equipped", "packed", "companion", "hex"] as const).map((role) => {
      const ids = i.gear.filter((g) => g.role === role).map((g) => card(g.cardId).name);
      return ids.length ? `${{ equipped: "eq", packed: "pk", companion: "co", hex: "hex" }[role]}:${ids.join(",")}` : "";
    }),
  ]
    .filter(Boolean)
    .join("  ");
}

/** The whole state, as text. No rules. */
export function snapshot(s: GameState): string {
  const lines = [
    `seed ${s.seed}  phase ${s.phase}  turn ${s.turn}  active ${s.players[s.active]!.name}  winner ${s.winner === null ? "-" : s.players[s.winner]!.name}`,
    `combat ${s.combat ? `${s.combat.step} ${body(s, s.combat.attackerId)} -> ${body(s, s.combat.targetId)}` : "-"}  asking ${s.queue[0] ? `${s.players[s.queue[0].who]!.name}: ${s.queue[0].prompt}` : "-"}  ally ${s.activeAlly ? body(s, s.activeAlly) : "-"}`,
  ];
  for (const p of s.players) {
    lines.push(
      `${p.name}  xp ${p.xp}  dp ${p.dpFree}  hand ${p.hand.length}  deck ${p.deck.length}  discard ${p.discard.length}`,
    );
  }
  if (s.inst.length === 0) lines.push("(no bodies)");
  for (const i of s.inst) lines.push(describeInst(s, i));
  const tail = logFor(s, null).slice(-8);
  if (tail.length) {
    lines.push("---");
    lines.push(...tail);
  }
  return lines.join("\n");
}
