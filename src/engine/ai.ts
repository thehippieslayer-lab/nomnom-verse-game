/**
 * A1: the heuristic player. It reads only its view (K12): its own hand, the board, the counts, never the other hand,
 * the decks' order or the dice seed.
 *
 * For each legal action it plays the action forward on a copy of its view, with dice of its own (a seed it makes up,
 * so the real rolls stay unknown), until the position is quiet again: the Attack resolved, the Response window shut,
 * the "may" answered. Then it scores the position (`evaluate`) and takes the best. Inside that play-forward, its own
 * further decisions are made the same way one level down; the other explorer passes and takes the first option.
 *
 * The score: a won or lost match; each card in play, for its Power, hearts left, level and gear; a Party member's
 * progress toward the enemy Boss (worth more as the match goes on, so two careful players do not stand off for ever);
 * the Bosses' hearts; XP, free DP and cards in hand; and the risk of standing where an enemy can Attack.
 *
 * Tuned against the first AI (`pickBasic`) with `scripts/ai-match.ts`. Simpler scores beat cleverer ones there: a
 * version that counted each enemy's AP and valued damage as a share of hearts lost more games, not fewer.
 */
import { bossSpace, sectorOf, sectorsApart } from "./board.ts";
import { Kernel } from "./kernel.ts";
import { card, CARDS } from "../data/cards.ts";
import { currentHearts, genesOf, isChampion, logCount, powerOf, rival } from "./query.ts";
import { canHit, reflexInRange, targets } from "./reach.ts";
import { readOnly, stat } from "./stats.ts";
import { PARTY_SLOTS, type GameAction, type GameState, type Inst } from "./types.ts";
import { HIDDEN } from "./view.ts";
import { deckContents, mechanicsOf, sheetOf, type Family } from "./know.ts";
import { dealGuess } from "./guess.ts";
import { STARTER_DECKS } from "../data/deckbook.ts";
import { describeAction } from "./debug.ts";

/** Who answers the next action: the front decision's explorer, else the active one (Response windows pass it). */
export function decider(s: GameState): 0 | 1 {
  return s.queue.length ? s.queue[0]!.who : s.active;
}

const BODY = new Set<Inst["loc"]>(["party", "nomster", "boss"]);

/** Nothing is half done: no decision, window, Attack, Move or trigger waiting. */
function quiet(s: GameState): boolean {
  return !s.queue.length && !s.window && !s.combat && !s.moving && !s.stack.length;
}

/** What walking the whole Lane to the enemy Boss is worth to a Party member. */
const PROGRESS = 6;
/** Turns over which the worth of progress doubles. */
const URGENCY = 20;

/**
 * Cards in hand: a card it knows is worth a little more than an unknown one (a card drawn in the play-forward, or the
 * other hand), and a Champion more while the Party has room for it.
 */
function handValue(s: GameState, who: 0 | 1, hand: string[]): number {
  const room = s.inst.filter((i) => i.owner === who && i.loc === "party").length < PARTY_SLOTS;
  let v = 0;
  for (const id of hand) v += id === HIDDEN ? 0.9 : TUNE.holdTag && swapsIn(id) ? TAG_HOLD : room && isChampion(card(id)) ? 1.6 : 1.1;
  return v;
}

/**
 * A Tag Team in hand is a free Call waiting for its moment (owner, 2026-12-04: a Champion in range of the Boss, then
 * Tag Team for a fresh one, is a killer play). The 2026-12-05 game log showed the AI spending its second Tag Team on a
 * swap worth next to nothing, pulling a Champion back home: kept, the card is worth this much.
 */
const TAG_HOLD = 4;
const swapCache = new Map<string, boolean>();
function swapsIn(id: string): boolean {
  let v = swapCache.get(id);
  if (v === undefined) {
    v = (card(id).abilities ?? []).some((a) => a.kind === "event" && JSON.stringify(a).includes('"tag-team"'));
    swapCache.set(id, v);
  }
  return v;
}

/** Switches for measuring one version of the AI against another (scripts/ai-match.ts); play uses the defaults. */
export const TUNE = { gearByCost: true, plan: true, lasting: true, reachThreat: true, wipeGuard: true, ambush: true, enabled: false, bait: false, restThreat: true, clear: true, bold: true, style: true, reflex: true, chain: true, holdTag: true, urgent: false, phaseAhead: true, fullThreat: false, bossReach: false, ambushAll: true, xpWorth: false, walkStops: false, restBonus: false, relics: true, knowDeck: true, xpBuys: true, gearMechs: true, backline: true, builtPush: false, spare: true, guessOpp: false, plan5: true, smartReply: false };

/**
 * How the AI's own deck wins (the owner, 2026-12-04: "the Amos deck has tankier, slower Champions and fast Nomsters;
 * the Ralph deck has strong, fast Champions and weaker Nomsters"). Read from the decks that carry a style: the one
 * holding most of the cards the AI has seen of its own (its Boss, hand, cards in play and in its Discard). Set at the
 * top of each decision, for that decision's evaluations.
 */
let deckStyle: ["champions" | "nomsters" | null, "champions" | "nomsters" | null] = [null, null];
export function styleOf(s: GameState, me: 0 | 1): "champions" | "nomsters" | null {
  if (!TUNE.style || s.stage !== 1) return null;
  const mine = [...s.inst.filter((i) => i.owner === me && i.loc !== "deck").map((i) => i.cardId), ...s.players[me]!.hand, ...s.players[me]!.discard].filter((id) => id !== HIDDEN);
  let best: { style: "champions" | "nomsters"; hits: number } | null = null;
  for (const d of STARTER_DECKS) {
    if (!d.style) continue;
    const pool = new Set([...d.cards, d.boss]);
    const hits = mine.filter((id) => pool.has(id)).length;
    if (!best || hits > best.hits) best = { style: d.style, hits };
  }
  return best && best.hits >= Math.max(2, mine.length / 2) ? best.style : null;
}

/**
 * The owner (2026-12-04): "The AI has to make calculated risks, no risk no reward. If you're not bold playing NomNom you
 * won't win." In Basics the danger to its own cards counts at this share (a likely cost, not a sure loss), and the
 * road to the enemy Boss at BOLD_PUSH times its worth.
 */
const BOLD_RISK = 0.55;
const BOLD_PUSH = 1.6;
const BUILT_PUSH = 3;

/**
 * What a Nomster Called next to a card can deal it at once, by the DP its explorer has free: 1 DP buys about a Bugadon
 * (1 power, 2 AP), 2 a Voltaraptor (2 power, 2 AP, and 1 AP back after two Attacks on one target: 6), 3 or more a
 * Beta 3 or Cactuarnasaur. The owner (2026-12-04): an ambush is very likely; Voltaraptor ambushes lose games.
 */
const AMBUSH = [0, 2, 6, 8];

/**
 * What a card's Items are worth to it. An Item's printed lines often pay later (a heal on Rest, a Food's Release), which
 * one move of looking ahead cannot see: so an equipped Item counts for a little more than the XP it cost. Then calling
 * it is worth doing, and a Food is Released only when what it gives beats that.
 */
function gearWorth(i: Inst): number {
  if (!TUNE.gearByCost) return 2 * i.gear.length;
  let v = 0;
  // A second copy of the same Item on one card adds nothing unless the Item gives stats, which stack (owner,
  // 2026-12-11: "you only need one med kit on a party member at a time"); Hard put both Med-kits on Zoe, whose Genius
  // makes them cheaper, until a copy was worth next to nothing.
  const had = new Set<string>();
  for (const g of i.gear) {
    if (g.cardId === HIDDEN) {
      v += 2;
      continue;
    }
    const again = had.has(g.cardId) && !mechanicsOf(g.cardId).some((m) => m.family === "stats");
    had.add(g.cardId);
    v += again ? 0.3 : 1.3 + 1.25 * (card(g.cardId).callingCost ?? 0);
  }
  // What its Items do later, each mechanic once: a second Med-kit gives the same heal, nothing more, and neither does
  // one on a card that has that line already (the owner, 2026-12-10: "Ralph's level 3 is basically a med kit").
  if (TUNE.gearMechs) v += laterWorth(i.gear.map((g) => g.cardId), i.cardId, i.level);
  return v;
}

const XP_BUYS_SHARE = 0.6;
/** The best a Level-Up `xp` can pay for brings, beyond the XP it costs (0 if none). */
function xpOption(s: GameState, me: 0 | 1, xp: number, W: Readonly<Weights>): number {
  let best = 0;
  for (const i of s.inst) {
    if (i.owner !== me || i.loc !== "party" || i.level >= 3) continue;
    const c = card(i.cardId);
    const cost = c.callingCost ?? 99;
    if (cost > xp) continue;
    const gain = levelWorth(i.cardId, i.level + 1, W, s.players[me]!.deck) - W.xp * cost;
    if (gain > best) best = gain;
  }
  return best;
}
/** A card a Search brings, by its mechanics: an Item as gear (its cost) and the stats it gives; any other by its cost. */
function cardWorth(name: string, W: Readonly<Weights>): number {
  const c = CARDS_BY_NAME.get(name);
  if (!c) return 0;
  let v = W.gear * (1.3 + 1.25 * (c.callingCost ?? 0));
  for (const m of mechanicsOf(c.id)) if (m.family === "stats" && /power\+/.test(m.tag)) v += W.partyPower * Number(/(\d+)/.exec(m.says)?.[1] ?? 1);
  return v;
}
const CARDS_BY_NAME = new Map(CARDS.map((c) => [c.name, c] as const));
/** What reaching `level` is worth to a card, from the mechanics that level brings (know.ts): one table, by family. */
const levelCache = new Map<string, number>();
function levelWorth(cardId: string, level: number, W: Readonly<Weights>, deck: string[]): number {
  // Worked out once per card, level and weights, and whether the card a Search names is still in the deck.
  const brings = mechanicsOf(cardId).find((m) => m.level === level && m.brings)?.brings;
  const key = `${cardId}:${level}:${W.level},${W.partyPower},${W.partyHearts},${W.hand}:${brings ? deck.some((id) => id !== HIDDEN && card(id).name === brings) : ""}`;
  const hit = levelCache.get(key);
  if (hit !== undefined) return hit;
  const v = levelWorthNow(cardId, level, W, deck);
  levelCache.set(key, v);
  return v;
}
function levelWorthNow(cardId: string, level: number, W: Readonly<Weights>, deck: string[]): number {
  const mechs = mechanicsOf(cardId).filter((m) => m.level === level);
  if (!mechs.length && !(card(cardId).abilities ?? []).some((a) => a.level === level)) return 0;
  let v = W.level;
  for (const m of mechs) {
    const n = Number(/([+-]?\d+)/.exec(m.says)?.[1] ?? 1);
    v += m.family === "stats" ? (/power/.test(m.tag) ? W.partyPower : /hearts/.test(m.tag) ? W.partyHearts : 0.8) * Math.abs(n)
      : m.family === "search" ? (m.brings ? (deck.some((id) => id !== HIDDEN && card(id).name === m.brings) ? cardWorth(m.brings, W) : 0) : 4)
      : m.family === "draw" ? W.hand * Math.abs(n)
      : m.family === "heal" ? 2
      : m.family === "protect" ? 3
      : 1.5;
  }
  return v;
}

/**
 * What a card's mechanics are worth beyond what a play-forward sees (owner, 2026-12-10: the AI must know what each card
 * does; a Med-kit on Vincen and Zoe before the push, so they recover along the way). Stats show in the score already, and
 * a turn's play shows what is used now; a heal, a protection, more reach or cards pay off on later turns. One worth per
 * family, worked out once per card from its mechanics (know.ts). `TUNE.gearMechs`.
 */
const LATER: Partial<Record<Family, number>> = { heal: 2.5, protect: 2, reach: 1.5, draw: 1, search: 1.5, xp: 1.5, control: 1 };
const laterCache = new Map<string, number>();
/** Two lines do the same when they are the same mechanic at the same time ("heal" as a 1 AP action). */
const sameLine = (m: { tag: string; when: string }) => `${m.tag}@${m.when.replace("while equipped", "always")}`;
function laterWorth(cardIds: string[], bearer: string, level: number): number {
  if (!cardIds.length) return 0;
  const key = `${bearer}:${level}:${cardIds.length === 1 ? cardIds[0]! : [...cardIds].sort().join("|")}`;
  const hit = laterCache.get(key);
  if (hit !== undefined) return hit;
  let v = 0;
  // What the bearer does already, at its level.
  const seen = new Set<string>(bearer === HIDDEN ? [] : mechanicsOf(bearer).filter((m) => (m.level ?? 0) <= level).map(sameLine));
  for (const id of cardIds) {
    if (id === HIDDEN) continue;
    for (const m of mechanicsOf(id)) {
      // A line that works as the Item leaves (a Food's RELEASE) is used once, when the play-forward plays it: not later.
      if (m.when === "on RELEASE" || seen.has(sameLine(m))) continue;
      seen.add(sameLine(m));
      v += LATER[m.family] ?? 0;
    }
  }
  laterCache.set(key, v);
  return v;
}

const BACKLINE_HOLD = 0.25;
const backlineCache = new Map<string, boolean>();
/** A card whose heal reaches the Party, or any Ally, from wherever it stands (not as it leaves play): the support. */
function isBackline(cardId: string): boolean {
  let b = backlineCache.get(cardId);
  if (b === undefined) {
    b = cardId !== HIDDEN && mechanicsOf(cardId).some((m) => m.family === "heal" && (m.who === "party" || m.who === "any-ally") && !/on (KO|RELEASE|RETURN)/.test(m.when));
    backlineCache.set(cardId, b);
  }
  return b;
}

/**
 * Normal's and Hard's nerve (owner, 2026-12-11: "Normal is too easy to beat, it is overly cautious and doesn't move in to
 * end the game … holds back all it's party members most of the time, relies on Nomsters to win games"): the road to the
 * enemy Boss counts `push` times, the danger to its own cards `risk` times. Easy is left as it is.
 */
// Measured 2026-12-11 against Easy, 30 starter games each (Normal's wins, turns a game): risk 1: 15, 47.8; push 2: 20,
// 44.9; risk 0.5: 27, 31.7; push 2 risk 0.5: 23, 32.0; push 3 risk 0.5: 23, 34.7; risk 0.5 with TUNE.builtPush: 23, 33.5;
// risk 0.3: 27, 24.1. Boards at risk 0.5 and 0.3: 100 of 100.
export const NERVE = { push: 1, risk: 0.3 };

const SPARE_LOSS = 0.35;
/** Another card of the same name in its owner's hand (as that explorer sees it). */
function spareInHand(s: GameState, i: Inst): boolean {
  const name = card(i.cardId).name;
  return s.players[i.owner]!.hand.some((id) => id !== HIDDEN && card(id).name === name);
}

/** Each explorer's carry: the Party member with the most put into it (levels, Items, Power), if any has some. */
function carryOf(s: GameState): [string | null, string | null] {
  const best: [string | null, string | null] = [null, null];
  const top = [0, 0];
  for (const i of s.inst) {
    if (i.loc !== "party") continue;
    const w = 3 * i.level + gearWorth(i);
    if (w > top[i.owner]!) {
      top[i.owner] = w;
      best[i.owner] = i.id;
    }
  }
  return best;
}

/**
 * The weights the AI judges a board by (training, owner 2026-12-04: "I'll train the bot myself with gameplay info").
 * Each is the worth of one thing on the board; the defaults are the hand-set ones. A set can be trained per rules stage
 * from the owner's own games (train.ts, the /train page), and the trained set is what the AI then plays by.
 */
export type Weights = {
  /** A Party member, for being there. */
  partyBase: number;
  /** Each of its levels. */
  level: number;
  /** Each point of its Power. */
  partyPower: number;
  /** Each heart it has left. */
  partyHearts: number;
  /** Its Items (by what they cost). */
  gear: number;
  /** The road to the enemy Boss (all of it, for a card at the far end). */
  progress: number;
  /** Resting (it acts no more this turn). */
  restingCost: number;
  /** Each heart the Boss has left. */
  bossHearts: number;
  /** A Nomster, for being there; its Power; its hearts; its attachments. */
  nomBase: number;
  nomPower: number;
  nomHearts: number;
  nomGear: number;
  /** Each XP, each DP free, the hand. */
  xp: number;
  dp: number;
  hand: number;
  /** The danger its own cards are in, and the danger it puts the enemy's in. */
  riskMine: number;
  riskTheirs: number;
  /** A small Party (Basics: a wipe loses). */
  smallParty: number;
};
export const DEFAULT_WEIGHTS: Readonly<Weights> = Object.freeze({
  partyBase: 14,
  level: 3,
  partyPower: 1.5,
  partyHearts: 1.2,
  gear: 1,
  progress: PROGRESS,
  restingCost: 0.5,
  bossHearts: 4,
  nomBase: 5,
  nomPower: 1.2,
  nomHearts: 0.8,
  nomGear: 1,
  xp: 1.2,
  dp: 0.6,
  hand: 1,
  riskMine: 1,
  riskTheirs: 1,
  smallParty: 1,
});
/** What each weight is, in a player's words (the /train page). */
export const WEIGHT_NAMES: Record<keyof Weights, string> = {
  partyBase: "A Party member, for being there",
  level: "Each level",
  partyPower: "Each point of a Champion's Power",
  partyHearts: "Each heart a Champion has left",
  gear: "Items on a Champion",
  progress: "Moving toward the enemy Boss",
  restingCost: "The cost of Resting",
  bossHearts: "Each heart of a Boss",
  nomBase: "A Nomster, for being there",
  nomPower: "Each point of a Nomster's Power",
  nomHearts: "Each heart a Nomster has left",
  nomGear: "Cards attached to a Nomster",
  xp: "Each XP",
  dp: "Each DP free",
  hand: "Cards in hand",
  riskMine: "Danger to its own cards",
  riskTheirs: "Danger it puts the enemy in",
  smallParty: "A small Party",
};
/** The weights in use, per rules stage (unset: the defaults). */
const inUse: Partial<Record<1 | 2 | 3, Weights>> = {};
export function setWeights(stage: 1 | 2 | 3, w: Weights | null) {
  if (w) inUse[stage] = { ...DEFAULT_WEIGHTS, ...w };
  else delete inUse[stage];
}
/**
 * Weights learned by self-play (owner, 2026-12-05: "train the AI to play with these decks also"): the AI against itself
 * on every built-in deck, full rules (scripts/ai-selfplay.ts, record in docs/nomnom/selfplay.json). Used for a stage
 * when nothing else is set there, and only once they beat the hand-set weights. Weights the owner trains on /train win.
 */
export const SELF_PLAY_WEIGHTS: Partial<Record<1 | 2 | 3, Readonly<Weights>>> = {};
export function weightsFor(stage: 1 | 2 | 3 | undefined): Readonly<Weights> {
  return inUse[stage ?? 3] ?? SELF_PLAY_WEIGHTS[stage ?? 3] ?? DEFAULT_WEIGHTS;
}

/** The position as `me` sees it: higher is better for `me`. */
/**
 * `parts`, when given, receives the score in pieces, for explaining a move (explainMove): `card:<id>` (what a card in
 * play is worth to `me`, signed), `risk:<id>` (what the danger it is in costs), `xp:`, `dp:`, `hand:` (per explorer),
 * `party:` (a small Party). Left out in play, where only the total is needed.
 */
export function evaluate(s: GameState, me: 0 | 1, parts?: Map<string, number>, feats?: Partial<Record<keyof Weights, number>>): number {
  // Only reads the position: every stat it asks for twice (a card's hearts, its power against each Enemy) is worked out once.
  return readOnly(() => evaluateNow(s, me, parts, feats));
}

function evaluateNow(s: GameState, me: 0 | 1, parts?: Map<string, number>, feats?: Partial<Record<keyof Weights, number>>): number {
  const base = weightsFor(s.stage);
  const W = easyEye
    ? { ...base, riskMine: 0, riskTheirs: 0 }
    : NERVE.push !== 1 || NERVE.risk !== 1
      ? { ...base, progress: base.progress * NERVE.push, riskMine: base.riskMine * NERVE.risk }
      : base;
  // `feats`, when given, receives the board as the things the weights multiply (score = the sum of weight × feature):
  // what training fits.
  const fa = feats ? (k: keyof Weights, v: number) => (feats[k] = (feats[k] ?? 0) + v) : null;
  if (s.winner !== null) {
    parts?.set("win", s.winner === me ? 1e5 : -1e5);
    return s.winner === me ? 1e5 : -1e5;
  }
  let score = 0;
  const add = parts ? (k: string, v: number) => parts.set(k, (parts.get(k) ?? 0) + v) : null;
  // The board without what ends with the turn: "+3 power until the end of turn" is worth what is done with it this turn
  // (an Attack, which the play-forward makes), not a stronger card. Counting it as one had the AI spend AP on Charge Up
  // and then Rest.
  const fleeting = TUNE.lasting && s.effects.some((e) => e.until === "end-of-turn" || e.until === "this-attack");
  const calm = fleeting ? { ...s, effects: s.effects.filter((e) => e.until !== "end-of-turn" && e.until !== "this-attack") } : s;
  const value = new Map<string, number>();
  // The owner's strategy (2026-12-04): losing a Party member is not the end of the world. Send an expendable one in to
  // bait out the ambush, build another up with Items and levels, and push it to the Boss; once a Voltaraptor is in the
  // open, a strong Champion takes it down. So (Basics): a Party member is worth what has been put into it (its cost,
  // levels and Items) more than a flat sum for being there, and the strongest one, the carry, counts its build twice.
  // Off for now (TUNE.bait): half-way measured 2026-12-04 it won 7 of 20 as Ralph against the first AI (10 before) and
  // 7-5 head-to-head with 8 of 20 games unfinished (stalls). To work on: it needs the push to the Boss as well.
  const baitPlan = s.stage === 1 && TUNE.bait;
  // Party members that are not the support, per explorer (TUNE.backline).
  const pushers = [0, 0];
  if (TUNE.backline) for (const i of s.inst) if (i.loc === "party" && !isBackline(i.cardId)) pushers[i.owner]!++;
  const carry = baitPlan ? carryOf(s) : [null, null];
  for (const i of s.inst) {
    // `TUNE.relics` (2026-12-10, the owner: the AI must know what all its cards do): a Relic in play is worth what an
    // Item is (by its Calling Cost), while it stands. Before, only the XP spent on it counted, so the AI never Called one
    // (scripts/ai-cards.ts: every Item and Nomster played, no Relic). What it does beyond that the play-forward sees.
    if (i.loc === "relic" && TUNE.relics) {
      const sign = i.owner === me ? 1 : -1;
      const v = currentHearts(s, i) > 0 ? W.gear * (1.3 + 1.25 * (card(i.cardId).callingCost ?? 0)) : 0;
      fa?.("gear", sign * (v / W.gear));
      score += sign * v;
      add?.(`card:${i.id}`, sign * v);
      continue;
    }
    if (!BODY.has(i.loc)) continue;
    const sign = i.owner === me ? 1 : -1;
    const hl = Math.max(0, currentHearts(s, i));
    let v: number;
    if (i.loc === "boss") {
      v = W.bossHearts * hl;
      fa?.("bossHearts", sign * hl);
    } else if (i.loc === "party") {
      const pw = powerOf(calm, i);
      const gw = gearWorth(i);
      v = baitPlan
        ? 6 + 2.5 * (card(i.cardId).callingCost ?? 0) + 4 * i.level + 1.5 * pw + 1.2 * hl + 1.4 * gw
        : W.partyBase + W.level * i.level + W.partyPower * pw + W.partyHearts * hl + W.gear * gw;
      if (fa && !baitPlan) {
        fa("partyBase", sign);
        fa("level", sign * i.level);
        fa("partyPower", sign * pw);
        fa("partyHearts", sign * hl);
        fa("gear", sign * gw);
      }
      // The carry: its build counts again (so Items and levels go on one card, not spread thin).
      if (baitPlan && carry[i.owner] === i.id) v += 4 * i.level + 1.4 * gearWorth(i);
      const end = bossSpace(s, rival(i.owner));
      // It counts for more as the match goes on, so a standoff breaks.
      // Bold pushes a built-up Champion (the owner: build one up with gear and levels, then push it to the Boss): the extra
      // push grows with what is in it (levels and Items), in full from about level 3 or a level and a good Item. Pushing
      // unbuilt Champions had them arrive one at a time and fall (scripts/ai-why.ts, 2026-12-04).
      const built = Math.min(1, (3 * i.level + gw) / 9);
      // A deck of strong, fast Champions pushes with them early; one of tanky, slow Champions lets them come on steadily.
      const style = deckStyle[i.owner];
      const ready = style === "champions" ? Math.max(0.5, built) : style === "nomsters" ? built * 0.5 : built;
      // `TUNE.builtPush` (owner, 2026-12-11: "It should push the boss once its party is leveled and equipped, that's when
      // the real fighting happens"): in every stage a Party member's road counts up to BUILT_PUSH times as it is built.
      const push = s.stage === 1 && TUNE.bold ? 1 + (BOLD_PUSH - 1) * ready : TUNE.builtPush && !easyEye ? 1 + (BUILT_PUSH - 1) * built : 1;
      // The road grows in worth as the match goes on, up to 3× (unbounded, by turn 100 every Move outweighed a level or a
      // Rest, and stalled games never ended; scripts/ai-why.ts, 2026-12-04).
      // Urgent (owner, 2026-12-05: a Basics game at the table runs 10 to 30 turns; the AI's ran 70 as Ralph, its Party
      // camped a step short of the enemy Nomsters Resting for XP it could not hold): the road gains worth faster, to 6×.
      const late = TUNE.bold && s.stage === 1 ? (TUNE.urgent ? Math.min(6, 1 + s.turn / 10) : Math.min(3, 1 + s.turn / URGENCY)) : 1 + s.turn / URGENCY;
      // `TUNE.backline` (owner, 2026-12-10, the Amos deck: "push with Gordon and Amos while holding Chikinhead back for
      // the Party heal"): a Party member whose heal reaches the Party or any Ally from where it stands (know.ts) is the
      // support. While two others can push, its own road counts for a quarter: it stays behind the pushers. With one other
      // it pushes too (the owner, 2026-12-11: "chicken head is a good pusher with amos if gordon isn't drawn").
      const hold = TUNE.backline && pushers[i.owner]! >= 2 && isBackline(i.cardId) ? BACKLINE_HOLD : 1;
      v += (hold * push * W.progress * late * (i.space + 1)) / Math.max(1, end + 1);
      fa?.("progress", (sign * hold * push * late * (i.space + 1)) / Math.max(1, end + 1));
      if (i.resting) {
        v -= W.restingCost;
        fa?.("restingCost", -sign);
      }
    } else {
      const pw = powerOf(calm, i);
      v = W.nomBase + W.nomPower * pw + W.nomHearts * hl + W.nomGear * i.gear.length;
      if (fa) {
        fa("nomBase", sign);
        fa("nomPower", sign * pw);
        fa("nomHearts", sign * hl);
        fa("nomGear", sign * i.gear.length);
      }
    }
    value.set(i.id, v);
    score += sign * v;
    add?.(`card:${i.id}`, sign * v);
  }
  for (const p of s.players) {
    const sign = p.id === me ? 1 : -1;
    const hv = handValue(s, p.id, p.hand);
    // `TUNE.xpWorth` (2026-12-10, the owner: "Getting 4 XP for one rest gives you a lot of resources"): XP is what Levels
    // and Calls are bought with, worth half again as much (an extra XP at a Sector's Rest outweighs a few spaces more).
    score += sign * ((TUNE.xpWorth ? 1.5 : 1) * W.xp * p.xp + W.dp * p.dpFree + W.hand * hv);
    // `TUNE.xpBuys` (2026-12-10): XP held is worth what it can buy, a share of the best Level-Up it pays for (read from
    // the card's next-level mechanics, know.ts), so XP made now counts for the Level-Up it brings next turn.
    if (TUNE.xpBuys && p.id === me) score += sign * XP_BUYS_SHARE * xpOption(s, me, p.xp, W);
    fa?.("xp", sign * p.xp);
    fa?.("dp", sign * p.dpFree);
    fa?.("hand", sign * hv);
    add?.(`xp:${p.id}`, sign * W.xp * p.xp);
    add?.(`dp:${p.id}`, sign * W.dp * p.dpFree);
    add?.(`hand:${p.id}`, sign * hv);
  }
  // Threat: the Power each card could bring on what it can Attack from where it stands. A card that would be KO'd counts
  // as half lost. The explorer who moves next weighs more: the other side's threat on `me` most while it is their turn.
  const threat = new Map<string, number>();
  // In Basics (rules stage 1: no Genetics, no Sector effects) a card's damage is its Power on each Attack, so the danger
  // a card is in can be counted that way: every AP an enemy will have, a step from the next Sector, an ambush, a small
  // Party. With Genetics on (Tough Skin, Quick Reflex, Defense Mechanism, Long Range…) that count misleads, and with
  // Sector effects it did not help: those stages keep the simple one (measured 2026-12-04: 7 of 32 against it in the
  // full game, 14 of 31 with Sectors).
  // `TUNE.fullThreat` (2026-12-10): the same count in every stage, re-measured after its fixes of 2026-12-04 (losses
  // as Ralph in the full game: a Champion Rested beside the Boss, another ambushed by a Bugadon Called next to it).
  const plain = s.stage === 1 || TUNE.fullThreat;
  const reachThreat = plain && TUNE.reachThreat;
  const wipeGuard = plain && TUNE.wipeGuard;
  // `TUNE.ambushAll` (2026-12-10): the ambush alone in every stage (a Bugadon Called next to Zoe lost a full game).
  const ambush = (plain || TUNE.ambushAll) && TUNE.ambush;
  const partySize = [0, 0];
  for (const i of s.inst) if (i.loc === "party" && currentHearts(s, i) > 0) partySize[i.owner]!++;
  // What the explorer playing now can still deal each enemy this turn, with the AP its cards have left. An enemy that
  // will be KO'd before its turn comes is little danger (the owner, 2026-12-04: once a Voltaraptor is in the open, a
  // strong Champion takes it down), so a strong Party pushes through a wall it can clear.
  const canDeal = new Map<string, number>();
  // Only cards that can still act in this phase (the Party in the Party phase, Nomsters in the Nomster phase; a Boss in
  // either): AP left after the phase has moved on can KO nobody. (Counting it made enemies look half-dead when nothing
  // could finish them, and the AI stopped pulling hurt Champions back; found by scripts/ai-why.ts, 2026-12-04.)
  // In the Party phase the Nomsters still have their phase to come this turn: they count too. (Leaving them out made
  // passing the Party phase look like it made the Nomsters safer, so a Party with all its AP passed and camped: the
  // owner's 2026-12-05 Basics games ran 70+ turns as Ralph; found with scripts/ai-diag.ts.)
  const acts = (c: Inst) =>
    s.phase === "party"
      ? c.loc === "party" || c.loc === "boss" || (TUNE.phaseAhead && c.loc === "nomster")
      : s.phase === "nomster"
        ? c.loc === "nomster" || c.loc === "boss"
        : false;
  if (reachThreat && TUNE.clear)
    for (const c of s.inst) {
      if (c.owner !== s.active || !BODY.has(c.loc) || !acts(c) || c.resting || c.ap <= 0 || c.digging || currentHearts(s, c) <= 0) continue;
      for (const t of targets(s, c)) if (BODY.has(t.loc)) canDeal.set(t.id, (canDeal.get(t.id) ?? 0) + c.ap * powerOf(s, c, t));
    }
  // Spent cards (Rested, or out of AP, on the side playing now) are counted last: their threat is for their next turn,
  // which comes only after the enemy's, so it counts only if the danger they are in now leaves them standing.
  const order = reachThreat && TUNE.restThreat ? [...s.inst].sort((a, b) => Number(a.owner === s.active && (a.resting || a.ap <= 0)) - Number(b.owner === s.active && (b.resting || b.ap <= 0))) : s.inst;
  for (const e of order) {
    if ((e.loc !== "party" && e.loc !== "nomster" && e.loc !== "boss") || currentHearts(s, e) <= 0 || e.digging) continue;
    // This turn's bonuses count only for a card that can still Attack this turn.
    const now = e.owner === s.active && e.ap > 0 && !e.resting ? s : calm;
    if (!reachThreat) {
      for (const t of targets(now, e)) {
        if (!BODY.has(t.loc)) continue;
        // `TUNE.bossReach` (2026-12-10): a Boss Attacks once for each AP it has (Ralph Rested beside Asterex, 2 AP and 6
        // Power, and fell to two Attacks: the simple count had it as one).
        const times = TUNE.bossReach && e.loc === "boss" ? Math.max(1, stat(calm, e, "ap")) : 1;
        threat.set(t.id, (threat.get(t.id) ?? 0) + times * powerOf(now, e, t));
        // Quick Reflex (the owner, 2026-12-04: "Ralph has Quick Reflexes, he's a threat even if he just stands within
        // range"): whoever Attacks a card with it from within its range is struck first on an even roll, so a card that
        // could Attack it is in danger too, half the defender's Power.
        if (TUNE.reflex && genesOf(s, t).includes("quick-reflexes") && reflexInRange(s, e, t)) threat.set(e.id, (threat.get(e.id) ?? 0) + 0.5 * powerOf(now, t, e));
      }
      continue;
    }
    // What it can really bring next: an Attack for each AP it will have (all of it, Woken, if its turn comes next; what
    // is left if its turn is now), from where it stands, or after one step from the next Sector (a Move costs 1 AP).
    // A Resting card wakes on its own turn. One whose turn is now and that has Rested (or spent its AP) does nothing more
    // this turn, but is back, with all its AP, on its next: it still counts. (Counting it as nothing made every Rest look
    // like giving up a threat: the AI stopped Resting, had no XP to Call Champions with, and stalled; 2026-12-04.)
    // First measured worse with TUNE.clear (3-9 head-to-head, 4 unfinished); scripts/ai-why.ts showed why (hurt
    // Champions Resting in enemy Sectors; AP counted after the phase had moved on). With both fixed: 10-6, none
    // unfinished, on the same games.
    const itsTurnNext = e.owner !== s.active;
    const spent = !itsTurnNext && (e.resting || e.ap <= 0);
    if (spent && !TUNE.restThreat) continue;
    // A Resting card the enemy can KO before its next turn threatens nothing. (Without this the AI Rested hurt Champions
    // deep in enemy Sectors and lost them there; found by scripts/ai-why.ts, 2026-12-04.)
    if (spent && (threat.get(e.id) ?? 0) >= currentHearts(s, e)) continue;
    const ap = itsTurnNext || spent ? stat(calm, e, "ap") : e.ap;
    if (ap <= 0 || stat(calm, e, "power") <= 0) continue;
    const here = new Set(targets(now, e).map((t) => t.id));
    const steps = stat(calm, e, "move") > 0 && e.loc !== "boss";
    for (const t of s.inst) {
      if (!BODY.has(t.loc) || t.owner === e.owner || currentHearts(s, t) <= 0) continue;
      let hits = 0;
      if (here.has(t.id)) hits = ap;
      else if (steps && ap > 1 && !t.digging && sectorsApart(s, e, t) === 1 && canHit(now, e, t) && !(e.loc === "nomster" && t.loc === "boss")) hits = ap - 1;
      // An enemy the explorer playing now can KO before it acts brings a third of its danger.
      const doomed = e.owner !== s.active && (canDeal.get(e.id) ?? 0) >= currentHearts(s, e);
      if (hits) threat.set(t.id, (threat.get(t.id) ?? 0) + hits * powerOf(now, e, t) * (doomed ? 0.35 : 1));
    }
  }
  // The ambush: whoever plays next may Call a Nomster (DP free, a card in hand) onto a free space of their own Sector,
  // next to a Party member standing there, and Attack with it at once. The hand is hidden; its size is not.
  if (ambush) {
    const amb = (s.active ^ 1) as 0 | 1;
    const p = s.players[amb]!;
    if (p.dpFree >= 1 && p.hand.length > 0) {
      const taken = new Set(s.inst.filter((i) => i.loc === "nomster" && i.owner === amb && currentHearts(s, i) > 0).map((i) => i.space));
      // One Nomster a turn (rulebook p.9): the ambush falls on one card, the one it would hurt most (KO'd first, then
      // the fewest hearts left).
      const hit = AMBUSH[Math.min(3, p.dpFree)]!;
      let worst: Inst | null = null;
      let worstLeft = Infinity;
      for (const t of s.inst) {
        if (t.loc !== "party" || t.owner === amb || t.space < 0 || t.digging || currentHearts(s, t) <= 0) continue;
        const sec = sectorOf(s, t);
        if (!sec || sec.owner !== amb) continue;
        let free = false;
        for (let k = 0; k < sec.spaces && !free; k++) if (!taken.has(sec.first + k)) free = true;
        if (!free) continue;
        const left = currentHearts(s, t) - (threat.get(t.id) ?? 0) - hit;
        if (left < worstLeft) {
          worst = t;
          worstLeft = left;
        }
      }
      if (worst) threat.set(worst.id, (threat.get(worst.id) ?? 0) + hit);
    }
  }
  for (const [id, thr] of threat) {
    const t = s.inst.find((x) => x.id === id)!;
    const hl = currentHearts(s, t);
    const mine = t.owner === me;
    const w = mine ? (s.active === me ? 0.8 : 1) : s.active === me ? 0.5 : 0.3;
    let lost = t.loc === "boss" ? Math.min(thr, hl) * 4 : thr >= hl ? 0.5 * (value.get(id) ?? 0) : 0.4 * thr;
    // `TUNE.spare` (owner, 2026-12-11: "your first Vincen is about to get KO'd, but you have another Vincen in hand it
    // doesn't matter that much"; Resting the Party makes the XP to Level the new one back up fast): a Party member of
    // `me`'s with another copy in `me`'s hand is a smaller loss. Only its own hand: the other one is not seen.
    if (TUNE.spare && t.loc === "party" && t.owner === me && spareInHand(s, t)) lost *= SPARE_LOSS;
    // The whole Party KO'd loses the match (rulebook p.6): a Party member in danger counts for more the fewer there are.
    if (wipeGuard && t.loc === "party" && thr >= hl) lost *= baitPlan ? (partySize[t.owner] === 1 ? 2 : 1) : 1 + 1.5 / Math.max(1, partySize[t.owner]!);
    // Bold is for the Party pushing to the Boss. Nomsters keep their caution: a bold Nomster walked out into the open
    // and was picked off, and none stayed home to guard or ambush (scripts/ai-why.ts, 2026-12-04).
    // And a Resting Champion is no calculated risk: it cannot act, so its danger counts in full.
    if (mine && plain && TUNE.bold && t.loc === "party" && !t.resting) lost *= BOLD_RISK;
    // Fast Nomsters (a "nomsters" deck) hunt: theirs is a calculated risk too. Weaker ones keep their caution.
    if (mine && plain && TUNE.bold && t.loc === "nomster" && deckStyle[t.owner] === "nomsters" && !t.resting) lost *= BOLD_RISK;
    score -= (mine ? 1 : -1) * w * lost * (mine ? W.riskMine : W.riskTheirs);
    fa?.(mine ? "riskMine" : "riskTheirs", -(mine ? 1 : -1) * w * lost);
    add?.(`risk:${id}`, -(mine ? 1 : -1) * w * lost * (mine ? W.riskMine : W.riskTheirs));
  }
  // And a small Party is a risk in itself, a whole match away or not.
  if (wipeGuard)
    for (const p of [0, 1] as const) {
      const v = (p === me ? 1 : -1) * (partySize[p] === 1 ? 6 : partySize[p] === 2 && !baitPlan ? 2 : 0);
      score -= v * W.smallParty;
      fa?.("smallParty", -v);
      add?.(`party:${p}`, -v * W.smallParty);
    }
  return score;
}

type Rng = () => number;

function rngFrom(seed: number): Rng {
  let x = seed | 0 || 1;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return (x >>> 0) / 4294967296;
  };
}

function tryApply(s: GameState, a: GameAction): GameState | null {
  try {
    return Kernel.apply(s, a);
  } catch {
    return null;
  }
}

/** Play on until the position is quiet; `me` decides with `depth` more levels of look, the other passes. */
export function settle(s: GameState, me: 0 | 1, depth: number): GameState {
  for (let n = 0; n < 40; n++) {
    if (s.winner !== null || quiet(s)) return s;
    // A decision the view hides (the other explorer's, pending before this one): stop here.
    if (s.queue.length && s.queue[0]!.then.do === "hidden") return s;
    let legal: GameAction[];
    try {
      legal = Kernel.legal(s);
    } catch {
      return s;
    }
    if (!legal.length) return s;
    let a: GameAction | undefined = legal.find((x) => x.type === "pass_combat" || x.type === "pass_response");
    if (decider(s) === me && depth > 0 && (s.queue.length || s.moving)) a = best(s, legal, me, depth - 1, null).action;
    // A declared Move with no look left: walk on toward the far end while that gets somewhere, then stop.
    else if (s.moving && decider(s) === me) a = legal.find((x) => x.type === "move" && advances(s, x)) ?? legal.find((x) => x.type === "end_move");
    const next = tryApply(s, a ?? legal[0]!);
    if (!next || next === s) return s;
    s = next;
  }
  return s;
}

/** Actions whose result rides on a die, sampled more than once. */
const DICE_RUNS = 6;
const DICE_FOLLOW_RUNS = 4;
function dicey(a: GameAction): boolean {
  return a.type === "attack" || a.type === "activate" || a.type === "sector_activate" || a.type === "call_event";
}

/**
 * A card that acts can still Rest afterwards (Rest is an explorer ability, p.15): a Move or an Attack is worth at least
 * what it is worth followed by that card's Rest. Without this the AI compared "Move" with "Rest now" and Rested in
 * place, stopping short of an Enemy it could walk past (owner, 2026-12-03: a Digging Nomster never holds it up).
 */
function restAfter(s: GameState, a: GameAction, me: 0 | 1): number {
  if (!("instId" in a) || a.type === "rest" || s.winner !== null || !quiet(s) || decider(s) !== me) return -Infinity;
  let legal: GameAction[];
  try {
    legal = Kernel.legal(s);
  } catch {
    return -Infinity;
  }
  const rest = legal.find((x) => x.type === "rest" && x.instId === a.instId);
  const next = rest && tryApply(s, rest);
  if (!next) return -Infinity;
  return evaluate(settle(next, me, 0), me) + restBonusWorth(s, next, a.instId, me);
}

/** How much more than plain XP each extra XP of a Rest is worth (TUNE.restBonus). */
const REST_BONUS = 1.5;

/**
 * A Rest that earns more XP than the card's own (its Calling Cost): a Sector's or an Item's bonus (owner, 2026-12-10:
 * Level Ralph up and Rest him in Hunger's Edge Lumber Co. rather than push on; "getting 4 XP for one rest gives you a
 * lot of resources"). The extra XP counts again, REST_BONUS times, on top of what the position gives it.
 */
function restBonusWorth(before: GameState, after: GameState, id: string, me: 0 | 1): number {
  if (!TUNE.restBonus) return 0;
  const i = before.inst.find((x) => x.id === id);
  if (!i || i.owner !== me || i.loc !== "party") return 0;
  const made = after.players[me]!.xp - before.players[me]!.xp;
  const extra = made - (card(i.cardId).callingCost ?? 0);
  return extra > 0 ? REST_BONUS * weightsFor(before.stage).xp * extra : 0;
}

/**
 * A declared Move weighed at every space it could stop on, each followed by that card's Rest if that is better (owner,
 * 2026-12-10: Level Ralph up, then walk into Hunger's Edge Lumber Co. and Rest there; with the Move pool a Move is
 * declare, steps, stop, and walking to the far end of it hid every Sector on the way). `s` is the position after the
 * declaration; the best stop's worth comes back, or -Infinity when it cannot be weighed.
 */
function walkStops(s: GameState, a: GameAction, me: 0 | 1): number {
  if (!("instId" in a) || s.moving !== a.instId) return -Infinity;
  let top = -Infinity;
  let at: GameState = s;
  for (let k = 0; k < 8 && at.moving === a.instId && decider(at) === me; k++) {
    let legal: GameAction[];
    try {
      legal = Kernel.legal(at);
    } catch {
      break;
    }
    const stop = legal.find((x) => x.type === "end_move");
    const stopped = stop && tryApply(at, stop);
    if (stopped) {
      const end = settle(stopped, me, 0);
      top = Math.max(top, evaluate(end, me), restAfter(end, a, me));
    }
    const step = legal.find((x) => x.type === "move" && x.instId === a.instId && advances(at, x));
    const on = step && tryApply(at, step);
    if (!on) break;
    at = on;
  }
  return top;
}

/** A small cost on doing something rather than moving on, so equal positions end the phase instead of churning. */
const BUSY = 0.05;

function best(s: GameState, legal: GameAction[], me: 0 | 1, depth: number, rng: Rng | null): { action: GameAction; score: number } {
  let top: { action: GameAction; score: number } | null = null;
  for (const { action, score } of scored(s, legal, me, depth, rng)) if (!top || score > top.score) top = { action, score };
  return top ?? { action: legal[0]!, score: -Infinity };
}

function scored(s: GameState, legal: GameAction[], me: 0 | 1, depth: number, rng: Rng | null): { action: GameAction; score: number }[] {
  const out: { action: GameAction; score: number; after: GameState | null; base: number; then?: GameAction }[] = [];
  const plan = !!rng && TUNE.plan;
  for (const a of legal) {
    // Six rolls of a move that rides on a die (owner, 2026-12-11: most rolls are 50:50 or 1 in 3, "if evens", "on a 1
    // or 6"): with three, a 50:50 came out all one way a quarter of the time.
    const runs = rng && dicey(a) ? DICE_RUNS : 1;
    let sum = 0;
    let ok = 0;
    let after: GameState | null = null;
    let base = 0;
    for (let r = 0; r < runs; r++) {
      let from = s;
      if (rng) {
        from = { ...s, seed: Math.floor(rng() * 2 ** 31) };
      }
      const next = tryApply(from, a);
      if (!next) continue;
      const end = settle(next, me, depth);
      // Whatever a card does, it can Rest after: every line of play is weighed as if it ends that way. A Move, at every
      // space it could stop on (TUNE.walkStops).
      const e = Math.max(evaluate(end, me), restAfter(end, a, me), TUNE.walkStops && a.type === "declare_move" ? walkStops(next, a, me) : -Infinity);
      if (!after) {
        after = end;
        base = e;
      }
      sum += e;
      ok++;
    }
    if (!ok) continue;
    out.push({ action: a, score: sum / ok - (a.type === "pass_phase" ? 0 : BUSY), after, base });
  }
  if (plan) {
    // The second step, for the moves worth it: the best few as they stand, and every move that sets another up.
    const order = out.filter((o) => o.action.type !== "pass_phase" && o.score > -1e4).sort((x, y) => y.score - x.score);
    // What could be done before any move: a second move that was not among these was made possible by the first (a
    // Call the XP of a Rest paid for), and counts whichever card makes it. Off (TUNE.enabled): measured 2026-12-04 it
    // lost 6 of 16 in the full game and did worse in Basics; kept to try again.
    const before = new Set(legal.map((x) => JSON.stringify(x)));
    const chosen = new Set(order.slice(0, PLAN_TOP));
    for (const o of order) if (chosen.size < PLAN_MAX && SETUP.has(o.action.type)) chosen.add(o);
    for (const o of chosen) {
      if (!o.after || o.action.type === "pass_phase") continue;
      const follow = bestFollow(o.after, o.action, me, rng!, before);
      // What the follow-up adds to the position this move led to (the same roll of the dice for both).
      // A step that only comes before another has to earn its place: otherwise a pointless first step (an Item swapped
      // to packed and back) borrows the worth of the move after it.
      if (follow.score - PLAN_STEP > o.base) {
        o.score += follow.score - PLAN_STEP - o.base;
        o.then = follow.action;
      }
    }
  }
  return out;
}

/** How many of the best first moves get a second step, and how many moves in all (the set-up moves fill the rest). */
const PLAN_TOP = 5;
const PLAN_MAX = 10;
/** What a two-step plan must beat its first step by. */
const PLAN_STEP = 0.3;
/** Moves that do little by themselves and much for the move after: an Item, a Food Released, a level, a place to stand. */
const SETUP = new Set<GameAction["type"]>(["attach", "release", "activate", "sector_activate", "call_event", "level_up", "transform", "swap", "dig", "move", "warp"]);

/**
 * A turn is a plan, not one move: the worth of a move includes the best move it sets up. A Food Released for its Power
 * and then the Attack, an Item called and then the Rest its line answers, a Move and then the Attack from there, an
 * Attack and then the Rest. The rules engine plays both steps, so this reads what the cards do from the cards.
 * Returns the best position a second move reaches, or -Infinity when there is none to make.
 */
function bestFollow(s: GameState, first: GameAction, me: 0 | 1, rng: Rng, before?: Set<string>): { score: number; action?: GameAction } {
  const none = { score: -Infinity };
  if (s.winner !== null || !quiet(s) || decider(s) !== me || s.active !== me) return none;
  let legal: GameAction[];
  try {
    legal = Kernel.legal(s);
  } catch {
    return none;
  }
  const mover = "instId" in first ? first.instId : null;
  // The card the first move was about: only its own next move counts. Anything another card could do is there whatever
  // comes first, and counting it would favour short plans (Rest, then the Boss's move) over long ones (Move, Rest, …).
  const subject = first.type === "attach" || first.type === "transform" ? first.targetId : mover;
  let top = -Infinity;
  let topAction: GameAction | undefined;
  let n = 0;
  // Attacks first, then the rest: the count is capped, and an Attack is what most set-ups are for.
  const ordered = [...legal.filter((b) => b.type === "attack"), ...legal.filter((b) => b.type !== "attack")];
  for (const b of ordered) {
    if (b.type === "pass_phase" || (b.type === "release" && !b.cardId)) continue;
    const opened = TUNE.enabled && !!before && !before.has(JSON.stringify(b));
    if (subject && !("instId" in b && b.instId === subject) && !opened) continue;
    // A second Move by the card that just Moved is the same Move made longer: the first step already weighed those.
    if ((b.type === "move" || b.type === "warp") && (first.type === "move" || first.type === "warp") && b.instId === mover) continue;
    if (++n > 16) break;
    const runs = dicey(b) ? DICE_FOLLOW_RUNS : 1;
    let sum = 0;
    let ok = 0;
    for (let r = 0; r < runs; r++) {
      const next = tryApply({ ...s, seed: Math.floor(rng() * 2 ** 31) }, b);
      if (!next) continue;
      // A Move after the first step, at every space it could stop on (TUNE.walkStops): Level up, then Move, then Rest.
      if (TUNE.walkStops && b.type === "declare_move") {
        const w = walkStops(next, b, me);
        if (w > -Infinity) {
          sum += w;
          ok++;
          continue;
        }
      }
      let end = settle(next, me, 0);
      // An Attack plan is the same Attack again while the card has AP and the target stands (the owner's Tag Team play:
      // a fresh Champion beside the Boss Attacks with all its AP, not once).
      if (TUNE.chain && b.type === "attack")
        for (let k = 0; k < 3 && end.winner === null && decider(end) === me && quiet(end); k++) {
          let again: GameAction | undefined;
          try {
            again = Kernel.legal(end).find((x) => x.type === "attack" && x.instId === b.instId && x.targetId === b.targetId);
          } catch {
            again = undefined;
          }
          const more = again && tryApply(end, again);
          if (!more) break;
          end = settle(more, me, 0);
        }
      sum += Math.max(evaluate(end, me), restAfter(end, b, me));
      ok++;
    }
    if (ok && sum / ok - BUSY > top) {
      top = sum / ok - BUSY;
      topAction = b;
    }
  }
  return { score: top, action: topAction };
}

/** The heuristic player's action for whoever decides now, or null when nobody can act. */
export function pickAi(s: GameState): GameAction | null {
  const legal = Kernel.legal(s);
  if (!legal.length) return null;
  if (legal.length === 1) return legal[0]!;
  const me = decider(s);
  const keep = legal.find((a) => a.type === "keep_hand");
  if (keep) return keep;
  if (s.phase === "choose_first" && !s.queue.length) return { type: "choose_first", player: me };
  return scoreActions(s, legal)[0]!.action;
}


/**
 * What `me` plays forward on: its view, with its own deck's contents known (owner, 2026-12-10: the AI players "need to
 * know all the cards in their decks"). An explorer built their deck and has seen every card that left it, so they know
 * what is left in it, never its order: the contents go in sorted, and a play-forward that draws gets a guess. Before
 * (`TUNE.knowDeck` off) the deck was all face down, and a Search from the deck (Ralph's Lvl.1 Search & Call, New
 * Discovery) could not be planned for.
 */
export function mind(s: GameState, me: 0 | 1): GameState {
  const v = Kernel.view(s, me);
  if (TUNE.knowDeck) {
    // Shuffled with the AI's own dice (never the real order): a draw in a play-forward is a fair pick of what is left.
    // (Sorted, every draw was the first card by number, Ralph Branch: draws looked like free Champions.)
    const deck = deckContents(s, me);
    const rng = rngFrom((s.turn * 2654435761) ^ (logCount(s) * 40503) ^ (me + 7));
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [deck[i], deck[j]] = [deck[j]!, deck[i]!];
    }
    v.players[me]!.deck = deck;
  }
  return v;
}

/** Every legal action with the score A1 gives it, best first (for the sandbox and for tuning). */
export function scoreActions(s: GameState, legal = Kernel.legal(s)): { action: GameAction; score: number; then?: GameAction }[] {
  const me = decider(s);
  // Each seat's deck, from what this seat can see (the other's: its Boss and the cards it has shown).
  const v0 = Kernel.view(s, me);
  deckStyle = [styleOf(v0, 0), styleOf(v0, 1)];
  // Everything it weighs comes from its view. The view hides the seed; its dice are its own.
  const v = mind(s, me);
  const rng = rngFrom((s.turn * 7919) ^ (logCount(s) * 104729) ^ (me + 1));
  v.seed = Math.floor(rng() * 2 ** 31);
  // The actions are the real state's; the view offers the same ones to `me`.
  return scored(v, legal, me, 1, rng).sort((a, b) => b.score - a.score);
}

// ---- A2: look-ahead ----

const MAIN = new Set(["party", "nomster", "last_call"]);
const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());

/** One fast move in a play-forward: A1's score at one level, one roll each. */
function quick(s: GameState): GameAction | null {
  let legal: GameAction[];
  try {
    legal = Kernel.legal(s);
  } catch {
    return null;
  }
  if (!legal.length) return null;
  if (legal.length === 1) return legal[0]!;
  const pass = legal.find((a) => a.type === "pass_combat" || a.type === "pass_response");
  if (pass && !s.queue.length) return pass;
  // Both sides as A1 really plays (TUNE.smartReply): its two-step plans and its dice weighed, so Hard tests a move
  // against the reply it will meet, not a weaker one (owner, 2026-12-11: Hard "needs to be smarter than normal, not just
  // braver ... able to out play normal"). Off: one move deep, one roll.
  if (TUNE.smartReply && MAIN.has(s.phase) && quiet(s)) return best(s, legal, decider(s), 0, rngFrom(s.seed ^ (logCount(s) * 2654435761))).action;
  return best(s, legal, decider(s), 0, null).action;
}

/** Play on from `s` with quick moves for both sides, to the end of the other explorer's next turn, then score it. */
function playout(s: GameState, me: 0 | 1, cap = 120): number {
  const startTurn = s.turn;
  for (let n = 0; n < cap && s.winner === null; n++) {
    // Done once the other explorer's turn after this one is over and play is back with `me`.
    if (s.turn >= startTurn + 2 && s.active === me && quiet(s)) break;
    if (s.queue.length && s.queue[0]!.then.do === "hidden") break;
    const a = quick(s);
    if (!a) break;
    const next = tryApply(s, a);
    if (!next || next === s) break;
    s = next;
  }
  return evaluate(s, me);
}

/**
 * A2, the Hard AI. At a decision of its own turn's main phases it takes A1's best few actions and, for each, plays the
 * match forward (quick moves for both sides, its own dice) to the end of the other explorer's next turn, as many times
 * as the time budget allows, and picks the best average. Elsewhere (a Response, a pick, setup) it plays as A1. Like A1
 * it reads only its view: the other hand stays unknown in the play-forward, so the other side plays from the board.
 */
/**
 * Hard's plan, up to PLAN_DEPTH of its own moves ahead (owner, 2026-12-11: Hard should "push hard and fast, plan 5 moves
 * in advance using all card data in the deck and in play"). A beam search over its own turn: from each board kept it
 * tries every legal move (fights and walks played out, settle), scores the board each leaves, and keeps the PLAN_BEAM
 * best; a line may also stop early. The best plans, whole, are what the play-forwards then test against the reply.
 */
const PLAN_DEPTH = 5;
const PLAN_BEAM = 4;
const PLAN_CAP = 60;
type Plan = { steps: GameAction[]; score: number };
export function planAhead(v: GameState, me: 0 | 1, rng: () => number): Plan[] {
  let beam: { s: GameState; steps: GameAction[]; score: number }[] = [{ s: v, steps: [], score: evaluate(v, me) }];
  const done: Plan[] = [];
  for (let d = 0; d < PLAN_DEPTH && beam.length; d++) {
    const next: typeof beam = [];
    for (const b of beam) {
      if (b.s.winner !== null || decider(b.s) !== me || b.s.active !== me || !MAIN.has(b.s.phase)) continue;
      let legal: GameAction[];
      try {
        legal = Kernel.legal(b.s);
      } catch {
        continue;
      }
      for (const a of legal) {
        if (a.type === "pass_phase" && d > 0) continue;
        const from = dicey(a) ? { ...b.s, seed: Math.floor(rng() * 2 ** 31) } : b.s;
        const after = tryApply(from, a);
        if (!after) continue;
        const end = settle(after, me, 0);
        const score = Math.max(evaluate(end, me), restAfter(end, a, me));
        next.push({ s: end, steps: [...b.steps, a], score });
      }
    }
    // The best PLAN_BEAM lines for each first move, so a move that pays only later (a Boss's +1 Power for the turn,
    // then its Rest to free the lock, then the Attack) is not cut before its payoff; PLAN_CAP lines in all.
    next.sort((x, y) => y.score - x.score);
    const kept = new Map<string, number>();
    beam = next.filter((b) => {
      const k = JSON.stringify(b.steps[0]);
      const n = kept.get(k) ?? 0;
      if (n >= PLAN_BEAM) return false;
      kept.set(k, n + 1);
      return true;
    }).slice(0, PLAN_CAP);
    for (const b of beam) done.push({ steps: b.steps, score: b.score });
  }
  // The best plan for each first move.
  const byFirst = new Map<string, Plan>();
  for (const p of done.sort((x, y) => y.score - x.score)) {
    const k = JSON.stringify(p.steps[0]);
    if (!byFirst.has(k)) byFirst.set(k, p);
  }
  return [...byFirst.values()];
}

/** How much better a play-forward average must be to overrule A1's choice. */
const HARD_MARGIN = 1.5;

export function pickHard(s: GameState, budgetMs = 900, width = 4): GameAction | null {
  return hardChoice(s, budgetMs, width).action;
}

type HardOut = { action: GameAction | null; tried: { action: GameAction; avg: number }[]; ranked?: { action: GameAction; score: number; then?: GameAction }[] };

/** A2's choice and how its candidates did in the playouts (their average score), best first. */
function hardChoice(s: GameState, budgetMs = 900, width = 4): HardOut {
  const legal = Kernel.legal(s);
  if (!legal.length) return { action: null, tried: [] };
  if (legal.length === 1) return { action: legal[0]!, tried: [] };
  const me = decider(s);
  if (!quiet(s) || s.active !== me || !MAIN.has(s.phase)) {
    const ranked = scoreActions(s, legal);
    return { action: ranked[0]?.action ?? null, tried: [], ranked };
  }
  const ranked = scoreActions(s, legal);
  const top: { action: GameAction; score: number; then?: GameAction; plan?: GameAction[]; sum: number; n: number }[] = ranked.slice(0, width).map((r) => ({ ...r, sum: 0, n: 0 }));
  const v = mind(s, me);
  const rng = rngFrom((s.turn * 31337) ^ (logCount(s) * 7919) ^ 0x2a);
  const t0 = now();
  // The five-move plans (TUNE.plan5): A1's candidates carry the plan that starts with them; the best plan's first move
  // joins them when A1 did not rank it.
  // The plan adds a first move A1 did not rank only where its whole plan clearly beats A1's best (by HARD_MARGIN), as
  // a combo does; A1's own candidates play on as before (carrying the plan on them too cut short lines A1 finishes:
  // Zoe's three Attacks on a Bugadon, 0 of 2 with the guessed hands).
  if (TUNE.plan5) {
    // Like with like: the plan that starts with A1's best move, as the planner scores it.
    const plans = planAhead(v, me, rng);
    const k0 = JSON.stringify(top[0]?.action);
    const bar = (plans.find((p) => JSON.stringify(p.steps[0]) === k0)?.score ?? plans[0]?.score ?? Infinity) + HARD_MARGIN;
    for (const p of plans.slice(0, 3)) {
      const k = JSON.stringify(p.steps[0]);
      if (p.score <= bar || top.some((r) => JSON.stringify(r.action) === k)) continue;
      top.push({ action: p.steps[0]!, score: p.score, plan: p.steps, sum: 0, n: 0 });
    }
  }
  if (top.length < 2) return { action: top[0]?.action ?? ranked[0]?.action ?? null, tried: [], ranked };
  for (let round = 0; round < 64 && (round === 0 || now() - t0 < budgetMs); round++) {
    // One deal and one seed a round for every candidate, so they are compared on the same luck (their averages were
    // too noisy to compare when each drew its own: a 15-point swing on the Bugadon board).
    const seeded = { ...v, seed: Math.floor(rng() * 2 ** 31) };
    // Their hand dealt from what Hard guesses is left in their deck (guess.ts, TUNE.guessOpp): a new deal each round.
    const from = TUNE.guessOpp ? dealGuess(seeded, me === 0 ? 1 : 0, rng) : seeded;
    for (const r of top) {
      let next = tryApply(from, r.action);
      if (!next) continue;
      // The plan's next move too, where A1 made one (Level up, then step into the Lumber Co. and Rest): the quick moves of a
      // play-forward look one move ahead and would not find it (the Lumber Co. board: 0 of 2 at Hard without it).
      if (r.plan) {
        // The whole plan, as far as it goes on this round's dice.
        for (const a of r.plan.slice(1)) {
          if (decider(next) !== me) break;
          const on = tryApply(settle(next, me, 0), a);
          if (!on) break;
          next = on;
        }
      } else if (r.then && decider(next) === me) next = tryApply(next, r.then) ?? next;
      r.sum += playout(settle(next, me, 0), me);
      r.n++;
    }
  }
  // The best average; A1's order breaks ties (and stands where a play-forward failed). A1's choice stands unless another
  // beats it by HARD_MARGIN: with a few play-forwards each, their averages are noisy, and a small edge from them overrode
  // a plan A1 sees whole (Level up, step into the Lumber Co., Rest there: 0 of 2 at Hard on its board).
  let pick = top[0]!;
  const avg = (r: typeof pick) => r.sum / r.n;
  for (const r of top) if (r !== top[0] && r.n && (!pick.n || avg(r) > avg(pick) + (pick === top[0] ? HARD_MARGIN : 1e-9))) pick = r;
  const tried = top.filter((r) => r.n).map((r) => ({ action: r.action, avg: r.sum / r.n })).sort((x, y) => y.avg - x.avg);
  return { action: pick.action, tried, ranked };
}

/** A3: the three levels (owner, 2026-12-11). Easy plays like a new player (pickEasy), Normal is A1, Hard is A2. */
export type Level = "easy" | "normal" | "hard";

export function pickFor(level: Level, s: GameState, budgetMs?: number): GameAction | null {
  return level === "easy" ? pickEasy(s) : level === "hard" ? pickHard(s, budgetMs) : pickAi(s);
}

// ---- Why: the AI's log (owner, 2026-12-04) ----

/** One AI decision, in words: what it did, why, what it was setting up, and what it passed over. */
export type AiNote = {
  turn: number;
  who: 0 | 1;
  level: Level;
  /** What it did ("Attack Nomkey with Ralph Branch"). */
  did: string;
  /** Why, biggest first ("KOs Nomkey", "Ralph Branch is out of reach of a KO"). */
  why: string[];
  /** The move it means to make next with this one, when its plan has two steps. */
  next?: string;
  /** The best moves it did not make, and how much lower it scored them. */
  passed: { did: string; by: number }[];
  /** The phase, and how many moves it could make. */
  phase?: string;
  options?: number;
  /** A step with nothing to choose (one legal move, a fight step passed): logged in one line. */
  routine?: true;
};

/** What it chooses for whoever decides now, at this level, with its reasons. Null when nobody can act. */
export function decide(level: Level, s: GameState, budgetMs?: number): { action: GameAction | null; note: AiNote | null } {
  const legal = Kernel.legal(s);
  if (!legal.length) return { action: null, note: null };
  const who = decider(s);
  const out = decideInner(level, s, legal, who, budgetMs);
  // Every decision is logged (owner, 2026-12-04: "a full log of what the AI does and why, all the time"); a step with
  // nothing to choose in one line.
  if (out.action && !out.note) {
    const only = legal.length === 1;
    out.note = { turn: s.turn, who, level, did: describeAction(s, out.action), why: [only ? "The only move" : s.combat ? "A step of the fight" : "Nothing to weigh here"], passed: [], routine: true };
  }
  if (out.note) {
    out.note.phase = s.phase;
    out.note.options = legal.length;
  }
  return out;
}

/** The card an action plays or uses, read word for word (owner, 2026-12-11: the AI knows its cards word for word). */
function readsLine(s: GameState, a: GameAction): string | null {
  const id =
    "cardId" in a && typeof a.cardId === "string" ? a.cardId
    : a.type === "activate" || a.type === "release" ? s.inst.find((i) => i.id === a.instId)?.cardId
    : a.type === "level_up" ? s.inst.find((i) => i.id === a.instId)?.cardId
    : undefined;
  if (!id || id === HIDDEN) return null;
  const sh = sheetOf(id);
  return sh.words ? `Reads ${sh.name}: "${sh.words.length > 160 ? sh.words.slice(0, 157) + "…" : sh.words}"` : null;
}

function decideInner(level: Level, s: GameState, legal: GameAction[], who: 0 | 1, budgetMs?: number): { action: GameAction | null; note: AiNote | null } {
  // Nothing to explain: one option, or a step of a fight or a Response window passed.
  const routine = legal.length === 1 || (s.combat && legal.every((a) => a.type === "pass_combat" || a.type === "choose"));
  if (level === "easy") {
    const action = pickEasy(s);
    if (!action || routine) return { action, note: null };
    return { action, note: { turn: s.turn, who, level, did: describeAction(s, action), why: ["Easy: a new player's move: the one play whose own result looks best, with no plan and no thought of the reply"], passed: [] } };
  }
  if (level === "hard") {
    const h = hardChoice(s, budgetMs);
    if (!h.action || routine) return { action: h.action, note: null };
    const best = h.tried[0]?.avg ?? 0;
    const passed = h.tried.filter((t) => t.action !== h.action).slice(0, 5).map((t) => ({ did: describeAction(s, t.action), by: Math.round((best - t.avg) * 10) / 10 }));
    const plan = h.ranked?.find((r) => r.action === h.action)?.then;
    const why = explainMove(s, h.action);
    const reads = readsLine(s, h.action);
    if (reads) why.unshift(reads);
    if (h.tried.length) why.push(`Played out its ${h.tried.length} best moves to the end of the next turn: this one came out best`);
    return { action: h.action, note: { turn: s.turn, who, level, did: describeAction(s, h.action), why, ...(plan ? { next: nextLabel(s, h.action, plan) } : {}), passed } };
  }
  if (legal.length === 1) return { action: legal[0]!, note: null };
  const keep = legal.find((a) => a.type === "keep_hand");
  if (keep) return { action: keep, note: null };
  if (s.phase === "choose_first" && !s.queue.length) return { action: { type: "choose_first", player: who }, note: null };
  const ranked = scoreActions(s, legal);
  const top = ranked[0]!;
  if (routine) return { action: top.action, note: null };
  const passed = ranked.slice(1, 6).map((r) => ({ did: describeAction(s, r.action), by: Math.round((top.score - r.score) * 10) / 10 }));
  return {
    action: top.action,
    note: { turn: s.turn, who, level, did: describeAction(s, top.action), why: [...(readsLine(s, top.action) ? [readsLine(s, top.action)!] : []), ...explainMove(s, top.action)], ...(top.then ? { next: nextLabel(s, top.action, top.then) } : {}), passed },
  };
}

/** The follow-up move in words, read in the position the first move leads to. */
function nextLabel(s: GameState, first: GameAction, then: GameAction): string {
  const after = tryApply(mind(s, decider(s)), first);
  try {
    // A card the first move brings in (Tag Team's Call) has no name in the position before it: say so in words.
    return describeAction(after ?? s, then).replace(/\bi\d+\b/g, "the card it brings in");
  } catch {
    return then.type;
  }
}

/**
 * Why a move: its effect on how the AI reads the board (evaluate, in parts), before and after, the biggest changes
 * first, in words. It reads the mover's view only, as the AI does.
 */
export function explainMove(s: GameState, a: GameAction): string[] {
  const me = decider(s);
  const v = mind(s, me);
  const after0 = tryApply(v, a);
  if (!after0) return [];
  const after = settle(after0, me, 0);
  if (after.winner !== null) return [after.winner === me ? "Wins the match" : "Loses the match (no better move)"];
  const p0 = new Map<string, number>();
  const p1 = new Map<string, number>();
  evaluate(v, me, p0);
  evaluate(after, me, p1);
  const name = (st: GameState, id: string) => {
    const i = st.inst.find((x) => x.id === id);
    return i ? (card(i.cardId).virtual === "hidden" ? "a face-down card" : card(i.cardId).name) : "a card";
  };
  const out: { text: string; d: number }[] = [];
  for (const k of new Set([...p0.keys(), ...p1.keys()])) {
    const d = (p1.get(k) ?? 0) - (p0.get(k) ?? 0);
    if (Math.abs(d) < 0.4) continue;
    const [kind, id] = k.split(":") as [string, string];
    const was = v.inst.find((x) => x.id === id);
    const now = after.inst.find((x) => x.id === id);
    const n = name(was ? v : after, id);
    let text = "";
    if (kind === "card") {
      const mine = (was ?? now)!.owner === me;
      if (was && !now) text = mine ? `Loses ${n}` : `KOs ${n}`;
      else if (!was && now) text = mine ? `Brings ${n} into play` : `${n} comes into play`;
      else if (was && now) {
        const dh = currentHearts(after, now) - currentHearts(v, was);
        if (now.space !== was.space && mine) text = `${n} moves ${now.space > was.space ? "closer to the enemy Boss" : "back"}`;
        else if (now.level > was.level) text = `${n} levels up`;
        else if (dh < 0) text = mine ? `${n} takes ${-dh} damage` : `Deals ${-dh} damage to ${n}`;
        else if (dh > 0) text = mine ? `Heals ${n} by ${dh}` : `${n} heals ${dh}`;
        else if (now.gear.length !== was.gear.length) text = mine ? (now.gear.length > was.gear.length ? `Equips ${n}` : `${n} lets go of an Item`) : `Changes ${n}'s Items`;
        else if (now.resting && !was.resting) text = mine ? `${n} Rests` : `${n} Rests`;
        else text = mine ? `${n} is worth ${d > 0 ? "more" : "less"} where it stands` : `${n} is ${d > 0 ? "weaker" : "stronger"}`;
      }
    } else if (kind === "risk") {
      const mine = (was ?? now)?.owner === me;
      if (mine) text = d > 0 ? `${n} is safer` : `${n} is put at risk`;
      else text = d > 0 ? `Threatens ${n}` : `${n} is less threatened`;
    } else if (kind === "xp") {
      const dx = (after.players[Number(id)]?.xp ?? 0) - (v.players[Number(id)]?.xp ?? 0);
      if (dx) text = Number(id) === me ? (dx > 0 ? `+${dx} XP` : `Spends ${-dx} XP`) : `The other side ${dx > 0 ? "gains" : "spends"} ${Math.abs(dx)} XP`;
    } else if (kind === "dp") {
      const dx = (after.players[Number(id)]?.dpFree ?? 0) - (v.players[Number(id)]?.dpFree ?? 0);
      if (dx && Number(id) === me) text = dx < 0 ? `Spends ${-dx} DP` : `${dx} DP back`;
    } else if (kind === "hand") {
      if (Number(id) === me) text = d < 0 ? "Plays a card from hand" : "Draws";
    } else if (kind === "party") {
      text = Number(id) === me ? (d > 0 ? "A bigger Party: a wipe is less likely" : "A smaller Party: a wipe is closer") : d > 0 ? "The other Party shrinks" : "The other Party grows";
    }
    if (text) out.push({ text: `${text} (${d > 0 ? "+" : ""}${Math.round(d * 10) / 10})`, d });
  }
  // A plain step with nothing much changing: it is the least bad option, or it ends the phase.
  if (!out.length) return [a.type === "pass_phase" ? "Nothing worth doing in this phase" : "Little changes; the alternatives are no better"];
  return out.sort((x, y) => Math.abs(y.d) - Math.abs(x.d)).slice(0, 4).map((x) => x.text);
}

/** The first AI (before A1): the first legal action that makes progress. Kept as the yardstick A1 is measured against. */
export function pickBasic(s: GameState): GameAction | null {
  const legal = Kernel.legal(s);
  s = Kernel.view(s, s.active);
  if (!legal.length) return null;
  const prefer: GameAction["type"][] = [
    "roll_order",
    "choose_first",
    "keep_hand",
    "choose_starter",
    "ack_reveal",
    "attack",
    "move",
    "declare_move",
    "rest",
    "call",
    "attach",
    "pass_phase",
  ];
  for (const t of prefer) {
    const hit = legal.find((a) => a.type === t && (a.type !== "move" || advances(s, a)) && (a.type !== "attack" || !ownRelic(s, a)));
    if (hit) {
      if (t === "choose_first") return { type: "choose_first", player: 0 };
      return hit;
    }
  }
  // Never throw a card away just because nothing better is on the list.
  return legal.find((a) => a.type !== "release") ?? legal[0] ?? null;
}

/**
 * Easy (owner, 2026-12-11): a brand new player. "A brand new player still reads their cards and tries to make an informed
 * choice, they don't make random moves hoping something works. They make moves without having knowledge or wisdom when it
 * comes to other plays, they can only focus on one play at a time." And: "the card says I can move so I'm gonna move as
 * much as possible … more reactive to the board than proactively planning."
 *
 * So, in its own turn: it tries each legal action on its view (the kernel plays the card's words), and takes the one that
 * leaves the best board, scored as the other levels score it but blind to danger (no thought of what the enemy can do back:
 * `easyEye`). One play at a time: no follow-up move, no play-forward, no Rest weighed after a Move, its deck unknown. A
 * declared Move counts as walking as far as the card can go. Setup, a decision put to it and a Response window go as the
 * first AI plays them.
 */
let easyEye = false;
export function pickEasy(s: GameState): GameAction | null {
  const legal = Kernel.legal(s);
  if (!legal.length) return null;
  const me = decider(s);
  if (s.queue.length || s.combat || s.active !== me || !MAIN.has(s.phase)) {
    if (s.queue.length && legal.every((a) => a.type === "choose")) {
      // A choice put to it: the option that leaves the best board, one step.
      return bestNow(s, legal, me) ?? legal[0]!;
    }
    return pickBasic(s);
  }
  return bestNow(s, legal, me) ?? pickBasic(s);
}
/** The action whose own result looks best to a new player (one step, blind to danger). */
function bestNow(s: GameState, legal: GameAction[], me: 0 | 1): GameAction | null {
  const v = Kernel.view(s, me);
  easyEye = true;
  try {
    let best: GameAction | null = null;
    let top = -Infinity;
    for (const a of legal) {
      if (a.type === "attack" && ownRelic(v, a)) continue;
      const next = tryApply(v, a);
      if (!next) continue;
      // What the play itself does, played out (an Attack's fight, a Move walked as far as it goes); a Move also counts
      // with the Rest a new player takes after it ("move, rest, level up").
      const done = settle(next, me, 0);
      const e = Math.max(evaluate(done, me), a.type === "declare_move" || a.type === "move" ? restAfter(done, a, me) : -Infinity);
      if (e > top + 1e-9) {
        top = e;
        best = a;
      }
    }
    return best;
  } finally {
    easyEye = false;
  }
}

/** Either side may Attack a Relic, its owner included. This player leaves its own alone. */
function ownRelic(s: GameState, a: Extract<GameAction, { type: "attack" }>): boolean {
  const t = s.inst.find((x) => x.id === a.targetId);
  return t?.loc === "relic" && t.owner === s.active;
}

/** A Party member stepping toward the enemy Boss. Nomsters hold their ground. */
function advances(s: GameState, a: Extract<GameAction, { type: "move" }>): boolean {
  const i = s.inst.find((x) => x.id === a.instId);
  return i != null && i.loc === "party" && a.space > i.space;
}

