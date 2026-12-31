/**
 * The rules answer (owner, 2026-12-21, after comparing with Riftbound Chronicle's rules assistant): for any board and
 * any action, what happens and why. The action is played out on a copy of the board by the engine itself, so the
 * answer is the engine's play, not a reading of the rules; beside it, the card lines, the rulebook terms and pages and
 * the owner's rulings it rests on, what it had to assume (dice, Responses not played, a choice still to make), and how
 * sure it is. Read by the sandbox's RULES ANSWER panel; not part of the table's bundle.
 */
import { card } from "../data/cards.ts";
import { CARD_RULINGS } from "../data/rulings.ts";
import { GENE_RULINGS, TERMS, type TermRuling } from "../data/terms.ts";
import { applyAction, sameAction } from "./actions.ts";
import { describeSpace, laneOf } from "./board.ts";
import { describeAction } from "./debug.ts";
import type { GameEvent } from "./journal.ts";
import { getLegalActions } from "./legal.ts";
import { clone, heartsLeft, logLine, ON_BOARD, powerOf } from "./query.ts";
import type { GameAction, GameState, Inst } from "./types.ts";

export type AnswerCard = { cardId: string; name: string; lines: string[]; rulings: TermRuling[] };
export type AnswerTerm = { id: string; name: string; page: string | null; text: string; rulings: TermRuling[] };

export type Answer = {
  /** The action as a person reads it. */
  action: string;
  legal: boolean;
  /** What happens, in order: the engine's own log lines for the action and everything it set off. */
  steps: string[];
  /** The board as the action found it: the cards it touches. */
  facts: string[];
  /** What the answer had to take as given. */
  assumes: string[];
  /** Where play stops for a choice the answer cannot make for the explorer. */
  decision?: { who: string; prompt: string; options: string[] };
  basis: { cards: AnswerCard[]; terms: AnswerTerm[]; genes: { gene: string; rulings: TermRuling[] }[]; pages: string[] };
  confidence: "high" | "medium" | "low";
  why: string;
  /** The board after the answer's play (unset when the action is not legal). */
  after?: GameState;
};

/** The rulebook terms each kind of action rests on, whatever its log says. */
const TERMS_BY_ACTION: Partial<Record<GameAction["type"], string[]>> = {
  attack: ["attack", "combat", "attack-power"],
  move: ["move", "spaces"],
  declare_move: ["move", "spaces"],
  end_move: ["move"],
  warp: ["move", "spaces"],
  call: ["call", "calling-cost", "dp"],
  call_event: ["event", "calling-cost"],
  call_relic: ["relic", "calling-cost"],
  attach: ["equip", "items"],
  transform: ["transformation"],
  activate: ["ability", "card-actions"],
  sector_activate: ["sector", "regional-effects"],
  rest: ["rest"],
  level_up: ["level-up", "xp"],
  dig: ["dig"],
  release: ["release"],
  swap: ["items"],
  pass_phase: ["phases"],
  pass_response: ["respond"],
  pass_combat: ["combat"],
};

/** Most passes the answer plays for the explorers before it stops (a window that never closes would be a kernel bug). */
const MAX_PASSES = 60;

function where(s: GameState, i: Inst): string {
  if (!ON_BOARD.has(i.loc)) return i.loc;
  return describeSpace(s, laneOf(i), i.space);
}

/** One line of board fact for a card in play. */
function fact(s: GameState, i: Inst): string {
  const c = card(i.cardId);
  const bits = [`${c.name} (${s.players[i.owner]!.name}, ${where(s, i)})`, `${heartsLeft(s, i)} hearts left`, `power ${powerOf(s, i)}`];
  if (i.level) bits.push(`Lvl.${i.level}`);
  if (i.resting) bits.push("Resting");
  if (i.stunned) bits.push("Stunned");
  if (s.effects.some((e) => e.target === i.id && e.flag === "shield")) bits.push("shield raised");
  return bits.join(", ");
}

/** The instance and card ids an action names. */
function named(a: GameAction): { insts: string[]; cards: string[] } {
  const insts: string[] = [];
  const cards: string[] = [];
  if ("instId" in a) insts.push(a.instId);
  if ("targetId" in a) insts.push(a.targetId);
  if ("cardId" in a && a.cardId) cards.push(a.cardId);
  if (a.type === "swap") cards.push(a.with);
  if (a.type === "call" && a.returnAlly) insts.push(a.returnAlly);
  return { insts, cards };
}

/** The instances an event touches. */
function touched(e: GameEvent): string[] {
  switch (e.type) {
    case "attack":
      return [e.attacker, e.target];
    case "damage":
      return e.source ? [e.target, e.source] : [e.target];
    case "heal":
      return [e.target];
    case "ko":
      return [e.target];
    case "slayer":
      return [e.by, e.target];
    case "gene":
    case "ability":
      return [e.who];
    default:
      return [];
  }
}

/** The card's printed words (cards.ts, checked against the face sheet by `npm run faces`), a line per level or label. */
function faceLines(cardId: string): string[] {
  return card(cardId)
    .text.split(/\s(?=(?:Lvl\.\d|[A-Z][A-Z ]{2,}):)/)
    .map((l) => l.trim())
    .filter(Boolean);
}

/**
 * Answer "what happens if this is done here?". `a` is one of `getLegalActions(s)`; any other action is answered as not
 * legal now. Responses are taken as not played (each explorer passes); the first choice an explorer must make stops
 * the play there and is reported.
 */
export function answer(s: GameState, a: GameAction): Answer {
  const action = describeAction(s, a);
  const legal = getLegalActions(s).some((x) => sameAction(x, a));
  const { insts, cards } = named(a);
  const factsOf = (ids: string[]) => {
    const out = [`${s.players[s.active]!.name}'s turn, ${s.phase} phase${s.stage && s.stage < 3 ? `, rules stage ${s.stage}` : ""}`];
    for (const id of new Set(ids)) {
      const i = s.inst.find((x) => x.id === id);
      if (i && ON_BOARD.has(i.loc)) out.push(fact(s, i));
    }
    return out;
  };
  const facts = factsOf(insts);
  if (!legal) {
    return {
      action,
      legal,
      steps: [],
      facts,
      assumes: [],
      basis: basisFor(s, a, [], [], cards, insts),
      confidence: "low",
      why: "The engine does not offer this action on this board, so it cannot be done now.",
    };
  }

  // The working copy: its own log, so every line it gains is this action's.
  const start = { ...clone(s), log: [] as string[] };
  let w = applyAction(start, a);
  const events: GameEvent[] = [...(w.events ?? [])];
  const assumes: string[] = [];
  let responsesPassed = 0;
  let passes = 0;
  while (passes < MAX_PASSES && !w.queue.length && w.winner === null && (w.window || w.combat)) {
    const offer = getLegalActions(w);
    const pass = offer.find((x) => x.type === "pass_response" || x.type === "pass_combat");
    if (!pass) break;
    if (offer.length > 1 && (w.window || w.combat?.step === "response")) responsesPassed++;
    w = applyAction(w, pass);
    events.push(...(w.events ?? []));
    passes++;
  }
  if (responsesPassed) assumes.push("Neither explorer plays a Response when they could (each passes).");
  const rolls = events.filter((e): e is Extract<GameEvent, { type: "roll" }> => e.type === "roll").map((e) => e.value);
  if (rolls.length) assumes.push(`The die rolls ${rolls.join(", then ")}: the next die${rolls.length > 1 ? "s" : ""} on this board (pin dice in the sandbox to try another).`);

  let decision: Answer["decision"];
  if (w.queue.length) {
    const q = w.queue[0]!;
    decision = { who: w.players[q.who]!.name, prompt: q.prompt, options: q.options.map((o) => o.label) };
  } else if (w.moving && (a.type === "declare_move" || a.type === "move")) {
    const m = w.inst.find((i) => i.id === w.moving);
    decision = { who: w.players[w.active]!.name, prompt: `Where ${m ? card(m.cardId).name : "the card"} goes: its move points are spent a space at a time`, options: getLegalActions(w).map((x) => describeAction(w, x)) };
  }

  const steps = w.log.map((l) => logLine(l, null));
  const allInsts = [...insts, ...events.flatMap(touched)];
  const eventCards = events.flatMap((e) => (e.type === "ability" || e.type === "ko" ? [e.cardId] : []));
  const genes = [...new Set(events.flatMap((e) => (e.type === "gene" ? [e.gene] : [])))];
  const basis = basisFor(s, a, steps, genes, [...cards, ...eventCards], allInsts, w, new Set([...cards, ...eventCards, "instId" in a ? s.inst.find((i) => i.id === a.instId)?.cardId : undefined]));

  const unsure: string[] = [];
  if (rolls.length) unsure.push("it rests on a die");
  if (responsesPassed) unsure.push("it takes no Response as played");
  if (decision) unsure.push("a choice is still to be made");
  if (passes >= MAX_PASSES) unsure.push("play did not settle");
  return {
    action,
    legal,
    steps,
    facts: factsOf(allInsts),
    assumes,
    decision,
    basis,
    confidence: unsure.length ? "medium" : "high",
    why: unsure.length
      ? `Played out by the engine, but ${unsure.length > 1 ? `${unsure.slice(0, -1).join(", ")} and ${unsure.at(-1)}` : unsure[0]}.`
      : "Played out by the engine from the printed text and the owner's rulings, with nothing left to chance or choice.",
    after: w,
  };
}

/**
 * The cards, terms, genes and pages an answer rests on. Every card the play touched is cited with its lines and rulings;
 * terms are found in the steps and in the lines of the cards that act (`acting`: the card doing the action, the card
 * played, and those whose lines resolved), so a target's or bystander's unrelated line does not bring in its terms.
 */
function basisFor(
  s: GameState,
  a: GameAction,
  steps: string[],
  genes: string[],
  cardIds: string[],
  instIds: string[],
  after?: GameState,
  acting: Set<string | undefined> = new Set(cardIds),
): Answer["basis"] {
  const find = (id: string) => s.inst.find((i) => i.id === id) ?? after?.inst.find((i) => i.id === id);
  const ids = [...new Set([...cardIds, ...instIds.map((id) => find(id)?.cardId).filter((x): x is string => !!x)])];
  const cards = ids.map((cardId) => ({ cardId, name: card(cardId).name, lines: faceLines(cardId), rulings: CARD_RULINGS[cardId] ?? [] }));
  const text = [...steps, ...cards.filter((c) => acting.has(c.cardId)).flatMap((c) => c.lines)].join("\n");
  const wanted = new Set(TERMS_BY_ACTION[a.type] ?? []);
  const terms = TERMS.filter((t) => wanted.has(t.id) || (t.match && new RegExp(t.match).test(text))).map((t) => ({ id: t.id, name: t.name, page: t.page, text: t.text, rulings: t.rulings }));
  const pages = [...new Set(terms.map((t) => t.page).filter((p): p is string => !!p))].sort();
  return { cards, terms, genes: genes.map((gene) => ({ gene, rulings: GENE_RULINGS[gene] ?? [] })), pages };
}
