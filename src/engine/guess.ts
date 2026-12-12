// What Hard guesses of the other explorer's cards (owner, 2026-12-11: Hard "knows all the cards you have in play and it
// plans on how to counter them. It remembers the cards you play and guesses how many copies are left in your deck").
//
// It remembers every card of theirs it has seen (in play, Equipped, in the Discard), matches them against the decks it
// knows (the built-in decks; the Boss names one from the reveal) and the per-deck limits, and so guesses what is left in
// their deck and hand. A play-forward then deals their hidden hand from that guess, so an ambush it has reason to expect
// (a Voltaraptor still in their deck, a Tag Team) is in its planning. Nothing here reads their real hand or deck.
import { card } from "../data/cards.ts";
import { STARTER_DECKS } from "../data/deckbook.ts";
import { HIDDEN } from "./view.ts";
import type { GameState } from "./types.ts";

/** The cards of theirs this explorer has seen: in play (with what they carry) and in their Discard. */
export function seenCards(v: GameState, opp: 0 | 1): string[] {
  const out: string[] = [];
  for (const i of v.inst) {
    if (i.owner !== opp) continue;
    if (i.loc !== "hand" && i.loc !== "deck" && i.loc !== "boss" && i.cardId !== HIDDEN && !card(i.cardId).virtual) out.push(i.cardId);
    for (const g of i.gear) if (g.owner === opp && g.cardId !== HIDDEN && !card(g.cardId).virtual) out.push(g.cardId);
  }
  for (const id of v.players[opp]!.discard) if (id !== HIDDEN && !card(id).virtual) out.push(id);
  return out;
}

const count = (ids: string[]) => {
  const m = new Map<string, number>();
  for (const id of ids) m.set(id, (m.get(id) ?? 0) + 1);
  return m;
};

/**
 * What is left in their deck and hand, as Hard guesses it: the known deck that fits what it has seen best (the Boss
 * first), less what it has seen; where none fits, each seen card's per-deck limit less the copies seen.
 */
export function guessRemaining(v: GameState, opp: 0 | 1): string[] {
  const seen = count(seenCards(v, opp));
  const boss = v.players[opp]!.bossId;
  let best: { cards: string[]; score: number; misses: number } | null = null;
  for (const d of STARTER_DECKS) {
    const list = count(d.cards);
    let hits = 0;
    let misses = 0;
    for (const [id, n] of seen) {
      const have = list.get(id) ?? 0;
      hits += Math.min(have, n);
      misses += Math.max(0, n - have);
    }
    const score = (boss && boss !== HIDDEN && d.boss === boss ? 100 : 0) + hits - 3 * misses;
    if (!best || score > best.score) best = { cards: d.cards, score, misses };
  }
  const out: string[] = [];
  if (best && best.misses === 0 && best.score > 0) {
    for (const [id, n] of count(best.cards)) for (let k = 0; k < n - (seen.get(id) ?? 0); k++) out.push(id);
    return out;
  }
  // No known deck fits: the per-deck limit of each card seen, less the copies seen (the rest of the deck is unknown).
  for (const [id, n] of seen) for (let k = 0; k < (card(id).perDeck ?? 1) - n; k++) out.push(id);
  return out;
}

/**
 * A copy of the view with the other explorer's hidden hand dealt from the guess: the likeliest hand, each card in the
 * share it has of what is left (4 Voltaraptors of 20 cards left: one in a hand of 5), the same every time, so the
 * play-forwards compare moves against one expected hand rather than a new random one each round (that noise made Hard
 * worse on the boards, 2026-12-11). Their deck stays face down: Hard does not guess their draws. The view is not
 * changed. `rng` breaks ties between equally likely cards.
 */
export function dealGuess(v: GameState, opp: 0 | 1, rng: () => number): GameState {
  const pool = guessRemaining(v, opp);
  const p = v.players[opp]!;
  const n = p.hand.length;
  if (!n || !pool.length) return v;
  const counts = [...count(pool)].map(([id, c]) => ({ id, c, rnd: rng() }));
  // Largest remainder: each card's share of the hand, the whole parts first, then the largest fractions.
  const shares = counts.map((x) => ({ ...x, exact: (x.c * n) / pool.length }));
  const hand: string[] = [];
  for (const x of shares) for (let k = 0; k < Math.floor(x.exact); k++) hand.push(x.id);
  const rest = shares.filter((x) => x.exact % 1 > 0).sort((a, b) => b.exact % 1 - (a.exact % 1) || b.c - a.c || a.rnd - b.rnd);
  for (const x of rest) {
    if (hand.length >= n) break;
    hand.push(x.id);
  }
  while (hand.length < n) hand.push(HIDDEN);
  const players = v.players.map((x) => (x.id === opp ? { ...x, hand: hand.slice(0, n) } : x)) as GameState["players"];
  return { ...v, players };
}
