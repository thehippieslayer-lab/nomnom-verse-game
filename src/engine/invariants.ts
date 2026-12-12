/**
 * The kernel's invariants (ENGINE_BLUEPRINT §11), checked on random games. Used by the fast run in
 * `invariants.test.ts` (part of `npm run check`) and by `scripts/kernel-invariants.ts` (1,000 games).
 */
import { card, CARDS } from "../data/cards.ts";
import { STARTERS } from "../data/decks.ts";
import { Kernel } from "./kernel.ts";
import { heartsLeft } from "./query.ts";
import { MAX_DP_IN_PLAY, MAX_XP, type GameAction, type GameState, type Inst, type MatchSetup } from "./types.ts";

export type Violation = { rule: string; detail: string };

/** A small seeded random source for picking actions; the kernel's own dice are separate. */
function rng(seed: number): () => number {
  let x = seed | 0 || 1;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return (x >>> 0) / 4294967296;
  };
}

/** A match for game `g`: the two starter decks, or ("all") 40 random cards from the whole set, random Sectors and Bosses. */
export function randomSetup(g: number, mode: "starter" | "all"): MatchSetup {
  const r = rng(g * 7919 + 13);
  if (mode === "starter") return { seed: g + 1, names: ["A", "B"], decks: STARTERS.decks(), sectors: STARTERS.sectors(), bosses: STARTERS.bosses };
  const pool = CARDS.filter((c) => ["champion", "nomster", "item", "event", "relic", "transformation"].includes(c.type));
  const secs = CARDS.filter((c) => c.type === "sector").map((c) => c.id);
  const bosses = CARDS.filter((c) => c.type === "boss" && c.hearts && c.baseAP != null).map((c) => c.id);
  const deck = () => Array.from({ length: 40 }, () => pool[Math.floor(r() * pool.length)]!.id);
  const five = () => [...secs].sort(() => r() - 0.5).slice(0, 5);
  return { seed: g + 1, names: ["A", "B"], decks: [deck(), deck()], sectors: [five(), five()], bosses: [bosses[Math.floor(r() * bosses.length)]!, bosses[Math.floor(r() * bosses.length)]!] };
}

/** Cards a player owns, wherever they are (Bosses aside): the total must never change. */
export function cardCount(s: GameState): number {
  let n = 0;
  for (const p of s.players) n += p.deck.length + p.hand.length + p.discard.length;
  // Cards revealed and waiting on a decision ("place up to 1 … and the rest back in any order") are held in it.
  const held = (v: unknown) => (typeof v === "string" && v ? v.split(",").length : 0);
  for (const q of s.queue) n += q.then.do === "reveal-order" ? held(q.then.ctx.rest) + held(q.then.ctx.placed) : held(q.then.ctx.cards);
  // A Called card waiting on its Response window (owner ruling 2026-12-05): paid for, not placed yet.
  if (s.window?.action.type === "call") n += 1;
  // An Event on the stack, resolving: it goes to the Discard after (owner ruling 2026-12-05).
  for (const j of s.stack) if (j.event === "EVENT") n += 1;
  // A Token (The Poji King's) is not a card.
  for (const i of s.inst) if (i.loc !== "boss") n += (card(i.cardId).virtual ? 0 : 1) + i.gear.length + (i.under?.length ?? 0);
  return n;
}

/** Every invariant that holds after each action. `a` is the action just applied, for the report. */
export function checkState(s: GameState, total: number, a?: GameAction): Violation[] {
  const out: Violation[] = [];
  const bad = (rule: string, detail: string) => out.push({ rule, detail: `${detail}${a ? ` after ${JSON.stringify(a)}` : ""}` });
  const settled = s.winner === null && !s.combat && !s.queue.length && !s.stack.length;
  const count = cardCount(s);
  if (count !== total) bad("card count conserved", `${count} cards, started with ${total}`);
  for (const p of s.players) {
    if (p.xp < 0 || p.xp > MAX_XP) bad("XP within 0..5", `${p.name} has ${p.xp}`);
    const max = p.dpMax ?? MAX_DP_IN_PLAY;
    // Below 0 only while they are choosing which Nomsters to Release (Maximum DP fell; owner ruling 2026-12-02).
    const releasing = s.queue.some((q) => q.who === p.id && q.then.do === "release-over-dp");
    if ((p.dpFree < 0 && !releasing) || p.dpFree > max) bad("DP within 0..Maximum", `${p.name} has ${p.dpFree} free of ${max}`);
    const w = s.window?.action;
    const waiting = w?.type === "call" && w.dest === "nomster" && s.window!.actor === p.id ? (card(w.cardId).dp ?? card(w.cardId).callingCost ?? 0) : 0;
    const held = waiting + s.inst.filter((i) => i.owner === p.id && i.loc === "nomster").reduce((t, i) => t + (card(i.cardId).dp ?? card(i.cardId).callingCost ?? 0), 0);
    const transformed = s.inst.some((i) => i.loc === "nomster" && (i.under ?? []).length);
    if (!transformed && held + p.dpFree !== max) bad("DP held + free = Maximum", `${p.name}: ${held} held + ${p.dpFree} free, Maximum ${max}`);
  }
  for (const i of s.inst) {
    const name = card(i.cardId).name;
    // Below 0 only as hearts healed above the maximum by an effect that allows it (owner, 2026-12-10).
    if (i.damage < 0 && !i.healedAbove) bad("damage never negative, unless healed above the maximum", name);
    if (i.ap < 0) bad("AP never negative", name);
    if (settled && heartsLeft(s, i) <= 0) bad("a body at 0 hearts never survives", name);
    // A Dino Döka the Wild takes as a Companion is its own text's, not a Utility slot.
    const tames = (card(i.cardId).abilities ?? []).some((a) => a.kind === "tame");
    const used = i.gear.filter((g) => g.role !== "packed" && !(tames && g.role === "companion")).length;
    // Owner ruling 2026-12-03: over Utility after a Transformation, its explorer is choosing which Items to Release.
    const releasing = s.queue.some((q) => q.then.do === "release-over-utility" && q.then.ctx.body === i.id);
    if (used > (card(i.cardId).utility ?? 0) && !releasing) bad("attached within Utility", `${name} holds ${used}`);
    if (i.loc === "nomster" && i.gear.some((g) => g.role === "equipped" && card(g.cardId).type === "item")) bad("Nomsters equip no Items", name);
    if (card(i.cardId).unique && i.loc !== "boss" && s.inst.filter((o) => o.owner === i.owner && o.cardId === i.cardId && o.loc !== "boss").length > 1) bad("one Key card of a name in play", name);
    // Mid-walk, stopped on the first step into a Sector while its ENTER lines resolve, a Nomster may stand on an Ally's
    // space it is passing through (owner rulings 2026-12-06); it never ends a Move there.
    const walking = (x: Inst) => s.stack.some((j) => j.self === x.id && j.effects.some((e) => e.do === "walk-on"));
    if (i.loc === "nomster" && s.inst.filter((o) => o.loc === "nomster" && o.owner === i.owner && o.space === i.space && !walking(o)).length > 1) bad("Nomsters never share a space", name);
  }
  for (const e of s.effects) {
    if (e.until !== "permanent" && !s.inst.some((i) => i.id === e.target)) bad("timed effects belong to a card in play", `${e.label ?? "effect"} on ${e.target}`);
  }
  const legal = Kernel.legal(s);
  if (s.winner === null && !legal.length) bad("legal actions while the game goes on", `phase ${s.phase}, turn ${s.turn}`);
  for (const x of legal) {
    if (!("cardId" in x) || !x.cardId || !["call", "attach", "call_relic", "transform"].includes(x.type)) continue;
    const c = card(x.cardId);
    const body = ["champion", "nomster", "relic", "transformation"].includes(c.type);
    const unset = c.callingCost == null || (body && c.hearts == null && !c.xStats?.includes("hearts")) || ((c.type === "champion" || c.type === "nomster") && c.baseAP == null);
    if (unset) bad("no card with an unset stat is Callable", c.name);
  }
  return out;
}

/**
 * Rules over one action, before and after (2026-12-10, rules from the owner's rulings, checked independently of the
 * legal list so a wrong offer is caught): a Party goes from members to none only through KOs, or a member's own printed
 * line Releasing it (owner rulings 2026-12-05: releasing your last Party member is not allowed, found broken by the
 * keyboard playtest through Cosmic Banishment; 2026-12-10: Sir Nameless's "REST: Release this card" still happens).
 */
export function checkStep(before: GameState, after: GameState, a: GameAction): Violation[] {
  const out: Violation[] = [];
  const settled = !after.queue.length && !after.stack.length;
  for (const p of [0, 1] as const) {
    const was = before.inst.filter((i) => i.owner === p && i.loc === "party").length;
    const now = after.inst.filter((i) => i.owner === p && i.loc === "party").length;
    if (!settled || was === 0 || now > 0) continue;
    const kos = (after.events ?? []).some((e) => e.type === "ko" && before.inst.some((i) => i.id === e.target && i.owner === p && i.loc === "party"));
    // A member's own printed line may Release it even when it is the last (owner ruling 2026-12-10: Sir Nameless, "REST:
    // Release this card", is Released and his explorer loses); another card's cost may not (Cosmic Banishment).
    const gone = before.inst.filter((i) => i.owner === p && i.loc === "party" && !after.inst.some((x) => x.id === i.id && x.loc === "party"));
    // Its own line used in this action, or still resolving from an earlier one (The Poji King's Inspiration asks where
    // to place the Token first; its "if 1, Release this card" comes as that choice is answered).
    const ownLine =
      (after.events ?? []).some((e) => e.type === "ability" && gone.some((i) => i.id === e.who)) ||
      before.stack.some((j) => gone.some((i) => i.id === j.self));
    if (!kos && !ownLine) out.push({ rule: "a Party is emptied only by KOs", detail: `${after.players[p]!.name} after ${JSON.stringify(a)}` });
  }
  return out;
}

/** Play one random game, checking every invariant after every action. */
export function playChecked(setup: MatchSetup, maxSteps: number, seed: number): { violations: Violation[]; finished: boolean; steps: number; actions: Record<string, number> } {
  const r = rng(seed);
  const violations: Violation[] = [];
  const actions: Record<string, number> = {};
  const acts: GameAction[] = [];
  let s = Kernel.create(setup);
  const total = cardCount(s);
  // §11: an illegal action returns the same state object.
  if (Kernel.apply(s, { type: "attack", instId: "no-such-card", targetId: "none" }) !== s) violations.push({ rule: "illegal apply returns the same state", detail: "attack by a missing card" });
  let steps = 0;
  try {
    while (s.winner === null && steps < maxSteps) {
      const legal = Kernel.legal(s);
      if (!legal.length) break;
      // Mostly progress, sometimes anything; rarely Release a body or mulligan (they end games early).
      let a = legal[Math.floor(r() * legal.length)]!;
      if (r() < 0.25) a = legal.find((x) => x.type === "pass_phase" || x.type === "pass_combat") ?? a;
      if (a.type === "release" && r() < 0.97) a = legal.find((x) => x.type !== "release") ?? a;
      if (a.type === "mulligan" && legal.length > 1 && r() < 0.9) a = legal.find((x) => x.type !== "mulligan") ?? a;
      actions[a.type] = (actions[a.type] ?? 0) + 1;
      const n = Kernel.apply(s, a);
      if (n === s) {
        violations.push({ rule: "every legal action is accepted", detail: JSON.stringify(a) });
        break;
      }
      acts.push(a);
      violations.push(...checkStep(s, n, a));
      s = n;
      steps++;
      violations.push(...checkState(s, total, a));
      if (violations.length > 20) break;
    }
    // §11: replay(setup, actions) gives the same hash.
    if (Kernel.hash(Kernel.replay(setup, acts)) !== Kernel.hash(s)) violations.push({ rule: "replay gives the same hash", detail: `${acts.length} actions` });
  } catch (e) {
    violations.push({ rule: "no exception", detail: `${(e as Error).message} after ${JSON.stringify(acts[acts.length - 1])}` });
  }
  return { violations, finished: s.winner !== null, steps, actions };
}
