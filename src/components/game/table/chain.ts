/**
 * The resolution chain as the table shows it (owner rulings 2026-12-01): the action being responded to (an Attack, a
 * Move, an Activate), the Responses made to it, which resolve last in, first out, all in one go, and the triggers
 * waiting on the stack. Everything here is public: a Response is played face up, a trigger is printed on a card.
 */
import { card } from "@/data/cards";
import { describeAction } from "@/engine/debug";
import type { GameState, Job } from "@/engine/types";

export type Link = {
  who: 0 | 1;
  /** The card the link comes from, for its face. */
  cardId?: string;
  /** The card in play it comes from, to point at on the board. */
  instId?: string;
  text: string;
};

export type Chain = {
  /** What is being responded to, and the step it is at. */
  root: (Link & { step: string; targetId?: string }) | null;
  /** Responses in the order they were made; the last resolves first. */
  responses: Link[];
  /** Triggers waiting to resolve, front first. */
  triggers: Link[];
  /** Whose chance it is to respond now, while a window is open. */
  priority: 0 | 1 | null;
};

const STEP: Record<string, string> = {
  response: "Response window",
  defense: "DEFENSE triggers",
  resolve: "Damage",
  attack_trig: "ATTACK triggers",
};

const EVENT: Partial<Record<Job["event"], string>> = { ACTIVATE: "Activate", EVENT: "Event", RELEASE: "Released" };

function link(s: GameState, j: Job): Link {
  const name = card(j.cardId).label ?? card(j.cardId).name;
  const at = s.inst.find((i) => i.id === j.self);
  const on = j.target ? s.inst.find((i) => i.id === j.target) : undefined;
  const what = EVENT[j.event] ?? j.event;
  return {
    who: j.owner,
    cardId: j.cardId,
    instId: at ? at.id : undefined,
    text: `${name}: ${what}${on ? ` on ${card(on.cardId).name}` : ""}${j.prompt ? ` (${j.prompt})` : ""}`,
  };
}

export function chainOf(s: GameState): Chain {
  let root: Chain["root"] = null;
  let pending: Job[][] = [];
  let priority: 0 | 1 | null = null;
  if (s.combat) {
    const a = s.inst.find((i) => i.id === s.combat!.attackerId);
    const t = s.inst.find((i) => i.id === s.combat!.targetId);
    root = {
      who: a?.owner ?? s.active,
      cardId: a?.cardId,
      instId: a?.id,
      targetId: t?.id,
      text: `${a ? card(a.cardId).name : "A card"} Attacks ${t ? card(t.cardId).name : "a card"}`,
      step: STEP[s.combat.step] ?? s.combat.step,
    };
    pending = s.combat.pending ?? [];
    if (s.combat.step === "response" && !s.combat.closed) priority = s.combat.priority ?? null;
  } else if (s.window) {
    const act = s.window.action;
    const i = "instId" in act ? s.inst.find((x) => x.id === act.instId) : undefined;
    root = { who: s.window.actor, cardId: i?.cardId ?? ("cardId" in act ? act.cardId : undefined), instId: i?.id, text: describeAction(s, s.window.action), step: "Response window" };
    pending = s.window.pending ?? [];
    priority = s.window.priority;
  }
  const responses = pending.filter((g) => g.length).map((g) => link(s, g[0]!));
  const triggers = s.stack.map((j) => link(s, j));
  return { root, responses, triggers, priority };
}

/**
 * Whose turn it is. While a Response window or a decision is open the kernel hands play to whoever answers; the turn
 * still belongs to the explorer whose action started it.
 */
export function turnOwner(s: GameState): 0 | 1 {
  if (s.combat) return s.combat.resume ?? s.inst.find((i) => i.id === s.combat!.attackerId)?.owner ?? s.active;
  if (s.window) return s.window.actor;
  if (s.queue.length && s.queueResume !== null) return s.queueResume;
  return s.active;
}

/** Nothing is being responded to and nothing waits. */
export function emptyChain(c: Chain): boolean {
  return !c.root && !c.responses.length && !c.triggers.length;
}
