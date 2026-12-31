/**
 * The deck coach (owner, 2026-12-21, after comparing with Riftbound Chronicle's deck coach): what a deck holds, how it
 * may play, and what it could add. Three parts kept apart, each saying where it comes from:
 *
 * - **Facts**: counted from the cards (cards.ts, their mechanics in know.ts) and the rulebook (an 8-card opening hand,
 *   Rest makes XP equal to the calling cost). Nothing is guessed: no win rates, no ratings.
 * - **Advice**: the owner's strategy rulings (the knowledge web, src/data/rulebook.ts STRATEGY) where the deck holds the
 *   cards they speak of, and the coach's own readings, marked as readings, which the owner has not ruled on.
 * - **Suggestions**: cards that fill a gap the facts show, only ones the deck may still take (roomFor: within each
 *   card's copies; deck card types only).
 *
 * Read by the deck builder's COACH panel; pure, so it is tested in node (coach.test.ts).
 */
import { card, CARDS } from "../data/cards.ts";
import { DECK_TYPES, MIN_DECK, roomFor, type Deck } from "../data/deckbook.ts";
import { STRATEGY } from "../data/rulebook.ts";
import { mechanicsOf, type Family } from "./know.ts";
import { canStart } from "./query.ts";

/** Rulebook p.06: each explorer draws 8 (and draws 8 again on a mulligan). */
export const OPENING_HAND = 8;

export type CoachSource = { kind: "rule" | "owner" | "reading"; ref: string };
export type CoachLine = { text: string; source: CoachSource };
export type CoachSuggestion = { cardId: string; name: string; why: string; room: number };

export type Coaching = {
  /** Counted from the cards and the rulebook. */
  facts: { title: string; lines: CoachLine[] }[];
  /** The owner's strategy where it applies, then the coach's readings. */
  advice: CoachLine[];
  suggestions: CoachSuggestion[];
};

/** The families a deck is told about, in a player's words. */
const FAMILY_WORDS: Partial<Record<Family, string>> = {
  heal: "heal",
  damage: "deal damage or KO",
  protect: "protect (shields, evasion, tough skin)",
  stats: "raise stats",
  draw: "draw cards",
  search: "search the deck or Discard",
  xp: "make XP",
  control: "control (stun, cancel, stop)",
  movement: "move or warp",
  bodies: "put more cards into play",
  removal: "destroy or release enemy cards and Items",
  reach: "attack from further away",
};

/** C(n, k) as a float (deck sizes stay small). */
function choose(n: number, k: number): number {
  if (k < 0 || k > n) return 0;
  let r = 1;
  for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i;
  return r;
}

/** The chance a hand of `hand` cards from `deck` holds at least one of `hits` (hypergeometric). */
export function chanceAtLeastOne(deck: number, hits: number, hand = OPENING_HAND): number {
  if (deck <= 0 || hits <= 0) return 0;
  return 1 - choose(deck - hits, hand) / choose(deck, hand);
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const rule = (ref: string): CoachSource => ({ kind: "rule", ref });
const reading = (ref: string): CoachSource => ({ kind: "reading", ref });
const counted: CoachSource = { kind: "rule", ref: "counted from the cards" };

/** The families each card brings, once per card. */
function familiesOf(id: string): Set<Family> {
  return new Set(mechanicsOf(id).map((m) => m.family));
}

/**
 * A strategy ruling written for the AI players, as advice to a player (owner, 2026-12-21: "clean up advice so it's not
 * instructions to the ai"): a sentence about the AI itself ("The AI players must know how to read all their cards") is
 * left out, and "the AI should …" is told to the player ("Push …", "Don't fear …", "your Party").
 */
export function forPlayers(text: string): string {
  // A sentence ends at . ! or ? before a space and a capital ("Lvl.3" and "a Will!)" do not end one).
  const sentences = text.split(/(?<=[.!?])\s+(?=[A-Z])/);
  return sentences
    .map((x) => x.trim())
    .filter((x) => x && !(/\bAI\b/.test(x) && /\b(must|need to|needs to|have to|has to) know|thinking|don't have to be/i.test(x)))
    .map((x) =>
      x
        .replace(/^the AI shouldn't (\w)/i, (_, c: string) => `Don't ${c.toLowerCase()}`)
        .replace(/^the AI should (\w)/i, (_, c: string) => c.toUpperCase())
        .replace(/; it should /g, "; ")
        .replace(/\bthe AI\b/gi, "you")
        .replace(/\bits (Party|Champions|Nomsters|deck|hand)\b/g, "your $1")
        .replace(/^./, (c) => c.toUpperCase()),
    )
    .join(" ");
}

/**
 * The owner's strategy rulings that speak of every deck or name a Champion or Item the deck holds (the cards the advice
 * is about; a Nomster named in passing, "a Voltaraptor ambush", does not bring it in), told to the player (forPlayers).
 */
function ownerAdvice(names: Set<string>): CoachLine[] {
  const out: CoachLine[] = [];
  const words = (n: string) => n.split(" ")[0]!.replace(/[^\w'-]/g, "");
  for (const r of STRATEGY) {
    if (!/strategy|calculated risk|push the Boss/i.test(r.text)) continue;
    const named = [...names].filter((n) => words(n).length > 3 && new RegExp(`\\b${words(n)}\\b`).test(r.text));
    const general = /push the Boss|calculated risk|Level up and equip/i.test(r.text);
    if (!named.length && !general) continue;
    out.push({ text: forPlayers(r.text.replace(/^Owner, [\d/-]+( \([^)]*\))?: /, "")), source: { kind: "owner", ref: r.date ?? "undated" } });
  }
  return out;
}

export function coach(d: Pick<Deck, "cards" | "sectors" | "boss" | "style">): Coaching {
  const ids = d.cards;
  const n = ids.length;
  const defs = ids.map(card);
  const byType = (t: string) => defs.filter((c) => c.type === t).length;
  const facts: Coaching["facts"] = [];

  // What it holds.
  const types = ["champion", "nomster", "item", "event", "relic", "transformation"].map((t) => [t, byType(t)] as const).filter(([, k]) => k);
  facts.push({
    title: "What it holds",
    lines: [
      { text: `${n} cards (at least ${MIN_DECK}): ${types.map(([t, k]) => `${k} ${t}${k === 1 ? "" : "s"}`).join(", ")}.`, source: rule("p06") },
      { text: `${new Set(ids).size} different cards.`, source: counted },
    ],
  });

  // The opening hand.
  const starters = defs.filter(canStart).length;
  const open = chanceAtLeastOne(n, starters);
  facts.push({
    title: "The opening hand",
    lines: [
      { text: `${plural(starters, "card")} can start in the Party (a Champion or a Pathfinder).`, source: rule("p06") },
      { text: `An ${OPENING_HAND}-card hand holds at least one of them ${pct(open)} of the time; without one you mulligan (draw ${OPENING_HAND} again, then bottom 1 card per mulligan).`, source: rule("p06") },
    ],
  });

  // XP and the curve.
  const champs = defs.filter((c) => c.type === "champion" || (c.pathfinder && c.callingColor === "green"));
  const costs = champs.map((c) => c.callingCost ?? 0).filter((x) => x > 0);
  const curve = new Map<number, number>();
  for (const c of defs) if (c.callingCost != null) curve.set(c.callingCost, (curve.get(c.callingCost) ?? 0) + 1);
  facts.push({
    title: "XP and costs",
    lines: [
      ...(costs.length
        ? [{ text: `A Champion Rests for XP equal to its calling cost: this deck's range ${Math.min(...costs)} to ${Math.max(...costs)}, ${(costs.reduce((a, b) => a + b, 0) / costs.length).toFixed(1)} on average.`, source: rule("p14") }]
        : []),
      { text: `Calling costs: ${[...curve].sort((a, b) => a[0] - b[0]).map(([c, k]) => `${c}: ${k}`).join(" · ")}.`, source: counted },
    ],
  });

  // What its cards do, by family.
  const fam = new Map<Family, string[]>();
  for (const id of new Set(ids)) for (const f of familiesOf(id)) fam.set(f, [...(fam.get(f) ?? []), id]);
  const copies = (list: string[]) => list.reduce((a, id) => a + ids.filter((x) => x === id).length, 0);
  facts.push({
    title: "What its cards do",
    lines: (Object.keys(FAMILY_WORDS) as Family[]).map((f) => {
      const list = fam.get(f) ?? [];
      const k = copies(list);
      return {
        text: k ? `${plural(k, "card")} ${FAMILY_WORDS[f]}: ${list.map((id) => card(id).name).join(", ")}.` : `No card here can ${FAMILY_WORDS[f]}.`,
        source: { kind: "rule" as const, ref: "the cards' printed lines (know.ts)" },
      };
    }),
  });

  // The Sectors and synergy.
  const bodies = defs.filter((c) => c.type === "champion" || c.type === "nomster");
  facts.push({
    title: "Sectors and synergy",
    lines: d.sectors.map((sid) => {
      const s = card(sid);
      const k = bodies.filter((c) => c.synergy && c.synergy === s.synergy).length;
      return { text: `${s.name} (${s.synergy ?? "no"} synergy): ${k === 1 ? "1 Champion or Nomster shares" : `${k} Champions and Nomsters share`} it.`, source: rule("p20") };
    }),
  });

  // Searches for cards the deck does not hold.
  const held = new Set(defs.map((c) => c.name));
  const subjects = new Set(defs.filter((c) => c.type === "champion" || c.type === "item").map((c) => c.name));
  const missing = new Map<string, string[]>();
  for (const id of new Set(ids))
    for (const m of mechanicsOf(id)) if (m.brings && !held.has(m.brings) && m.tag !== "search-call") missing.set(m.brings, [...(missing.get(m.brings) ?? []), card(id).name]);
  const callsFrom = new Map<string, string[]>();
  for (const id of new Set(ids)) for (const m of mechanicsOf(id)) if (m.brings && m.tag === "search-call" && !held.has(m.brings)) callsFrom.set(m.brings, [...(callsFrom.get(m.brings) ?? []), card(id).name]);
  if (missing.size || callsFrom.size)
    facts.push({
      title: "Named cards it looks for",
      lines: [
        ...[...missing].map(([name, by]) => ({ text: `${by.join(", ")} search${by.length === 1 ? "es" : ""} for "${name}", which the deck does not hold.`, source: counted })),
        ...[...callsFrom].map(([name, by]) => ({ text: `${by.join(", ")} Search${by.length === 1 ? "es" : ""} & Call${by.length === 1 ? "s" : ""} "${name}" from any zone; the deck holds none (it is found only if it is somewhere else).`, source: counted })),
      ],
    });

  // Advice: the owner's first, then the coach's readings.
  const advice: CoachLine[] = [];
  if (d.style === "champions")
    advice.push({ text: "This deck wins with its Party: strong, fast Champions and weaker Nomsters. Push with the Party.", source: { kind: "owner", ref: "2026-12-04" } });
  if (d.style === "nomsters")
    advice.push({ text: "This deck wins by holding: tankier, slower Champions and fast Nomsters. Hold and ambush.", source: { kind: "owner", ref: "2026-12-04" } });
  advice.push(...ownerAdvice(subjects));
  const healers = copies(fam.get("heal") ?? []);
  if (healers < 3) advice.push({ text: `${healers ? `Only ${plural(healers, "card")} here heal${healers === 1 ? "s" : ""}` : "No card here heals"}: a Champion that pushes to the Boss has little to recover with on the way.`, source: reading("coach: fewer than 3 healing cards") });
  if (open < 0.85) advice.push({ text: `An opening hand misses a starter ${pct(1 - open)} of the time: more Champions or Pathfinders make the mulligan rarer.`, source: reading("coach: below 85% to open with a starter") });
  const items = byType("item");
  const utility = champs.reduce((a, c) => a + (c.utility ?? 0), 0) / Math.max(1, champs.length);
  if (items < 6 && champs.length) advice.push({ text: `${items ? plural(items, "Item") : "No Items"} for Champions that each hold about ${utility.toFixed(1)} Utility: Level up and equip before pushing out, and Items are most of what there is to equip.`, source: reading("coach: fewer than 6 Items") });
  if (!fam.get("xp")?.length) advice.push({ text: "No card here makes XP beyond Rest and KOs: Levelling up will come only from Resting.", source: reading("coach: no XP cards") });

  // Suggestions: fill the gaps the readings found, with cards the deck may still take.
  const gaps: Family[] = [];
  if (healers < 3) gaps.push("heal");
  if (!fam.get("xp")?.length) gaps.push("xp");
  const synergies = new Set(d.sectors.map((sid) => card(sid).synergy).filter(Boolean));
  const suggestions: CoachSuggestion[] = [];
  const seen = new Set<string>();
  const offer = (cardId: string, why: string) => {
    const c = card(cardId);
    if (seen.has(c.name) || !DECK_TYPES.has(c.type) || c.virtual) return;
    const room = roomFor(ids, cardId).room;
    if (room <= 0) return;
    seen.add(c.name);
    suggestions.push({ cardId, name: c.name, why, room });
  };
  for (const [name, by] of [...missing, ...callsFrom]) {
    const c = CARDS.find((x) => x.name === name && !x.virtual && !x.id.endsWith("-alt"));
    if (c) offer(c.id, `${by.join(", ")} look${by.length === 1 ? "s" : ""} for it.`);
  }
  for (const f of gaps) {
    const pool = CARDS.filter((c) => !c.virtual && !c.id.endsWith("-alt") && DECK_TYPES.has(c.type) && familiesOf(c.id).has(f))
      // Cards that share a synergy with the deck's Sectors first, then Items (any Champion can carry one), then the rest.
      .map((c) => ({ c, score: (c.synergy && synergies.has(c.synergy) ? 2 : 0) + (c.type === "item" ? 1 : 0) }))
      .sort((a, b) => b.score - a.score || a.c.name.localeCompare(b.c.name));
    for (const { c } of pool.slice(0, 12)) {
      if (suggestions.filter((s) => s.why.toLowerCase().startsWith(FAMILY_WORDS[f]!)).length >= 4) break;
      offer(c.id, `${FAMILY_WORDS[f]!.replace(/^./, (x) => x.toUpperCase())}${c.synergy && synergies.has(c.synergy) ? `, and shares ${c.synergy} with a Sector` : ""}.`);
    }
  }
  return { facts, advice, suggestions };
}
