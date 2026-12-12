// What the AI knows of the cards (owner, 2026-12-10: "the Ai players need to know all the cards in their decks and know
// what each one does. They need a knowledge web that includes all the cards in their deck and mechanics on their cards.
// Right now it's just playing legal moves blindly just to see what happens").
//
// One table, worked out once from the cards' text as data (src/data/abilities.ts, written from the faces) and their
// printed Genetics: for each card, the mechanics it carries, each with the family it belongs to (heal, damage, draw,
// search, protect, …), when it works (always, on a trigger, as an Action) and at which level. Nothing here is written per
// card: a new card is known as soon as its abilities are. The knowledge web reads the same table (scripts/kg-build.mjs:
// `mech:` nodes, each card `has` its mechanics, each deck counts them), and the AI reads it for its deck and hand.
import { card, CARDS } from "../data/cards.ts";
import { HIDDEN } from "./view.ts";
import { GENE_RULE } from "../data/geneRules.ts";
import type { Ability, CardDef, Effect, GameState } from "./types.ts";

/** What a mechanic is for, in a player's words. */
export type Family =
  | "heal" // restores hearts
  | "damage" // deals damage or KOs
  | "protect" // keeps a card from harm: shields, evasion, ignoring Sector effects, tough skin
  | "stats" // raises (or lowers) Power, hearts, move, AP
  | "draw" // more cards in hand
  | "search" // finds a named or typed card in the deck or Discard
  | "xp" // makes XP
  | "control" // stuns, cancels, stops moves, marks
  | "movement" // warps, extra moves
  | "bodies" // puts cards into play
  | "removal" // destroys or releases enemy cards and Items
  | "sector" // changes a Sector
  | "reach" // Attacks from further away, or more of them
  | "other";

export type Mechanic = {
  /** A short key, the same for every card that has it ("heal", "kw:evasive-maneuvers", "gene:long-range", "power+"). */
  tag: string;
  family: Family;
  /** When it works: "always", "on ENTER", "1 AP action", "while equipped", … */
  when: string;
  /** The level it needs (a Champion's Lvl.N line). */
  level?: number;
  /** Who it reaches: the card itself (or its bearer), allies, enemies, everyone local. */
  who?: string;
  /** Read aloud: "heal self (roll a d6), 1 AP action". */
  says: string;
  /** The card a Search names ("Search and Call a 'Ralph's Arm'"). */
  brings?: string;
};

const EFFECT_FAMILY: Record<string, Family> = {
  heal: "heal", recover: "heal",
  damage: "damage", ko: "damage", "free-attack": "reach", "discard-damage": "damage",
  draw: "draw", "discard-draw": "draw", loot: "draw", "reveal-top": "draw", "reveal-take": "search", "reveal-discard": "search",
  search: "search", "search-call": "search", "call-from-discard": "search", "hex-from-discard": "search",
  "gain-xp": "xp", "gain-ap": "stats", boost: "stats",
  stun: "control", "cancel-attack": "protect", "cancel-move": "control", "mark-target": "control", restrict: "control",
  "warp-back": "movement", "warp-to-synergy": "movement", "walk-on": "movement", "pull-here": "movement", "tool-a-port": "movement",
  "create-token": "bodies", "call-body": "bodies", respawn: "bodies", "tag-team": "bodies", "attach-self": "bodies",
  "destroy-item": "removal", "release-gear": "removal", "release-target": "removal", "release-self": "other",
  "rewrite-sector": "sector", discard: "other", count: "other", "flag-self": "other", mastermind: "other", roll: "other", pick: "other",
};
const KEYWORD_FAMILY: Record<string, Family> = {
  "immune-regional": "protect", "evasive-maneuvers": "protect", piercing: "damage", "cannot-be-passed": "control",
  "must-be-targeted": "protect", "nullify-attack-damage": "protect", "immune-aoe": "protect", "cannot-be-stunned": "protect",
  "truth-seeker": "control", "quiet-attack": "damage", "no-evasive": "damage", "cannot-be-healed": "control",
};
const GENE_FAMILY: Record<string, Family> = {
  "long-range": "reach", reach: "reach", flying: "protect", "tough-skin": "protect", "quick-reflexes": "protect",
  "defense-mechanism": "protect", nimble: "protect", imposing: "control", digger: "movement", siphon: "heal", hunter: "xp",
  boost: "stats", genius: "xp", focus: "damage",
};

/** A gene in words: its name and rule (geneRules.ts). */
const geneSays = (g: string) => {
  const r = GENE_RULE.get(g);
  return r ? `${r.name}: ${r.text}` : g.replace(/-/g, " ");
};

const who = (w: unknown): string | undefined => (typeof w === "string" ? w : w && typeof w === "object" && "who" in w ? String((w as { who: unknown }).who) : undefined);

/** Every effect inside an effect, its `then` and its picks, flat. */
function effects(list: Effect[]): Effect[] {
  const out: Effect[] = [];
  const walk = (e: Effect) => {
    out.push(e);
    for (const k of ["then", "else", "do"] as const) {
      const sub = (e as Record<string, unknown>)[k];
      if (Array.isArray(sub)) for (const x of sub) if (x && typeof x === "object" && "do" in x) walk(x as Effect);
    }
  };
  for (const e of list) walk(e);
  return out;
}

function fromAbility(a: Ability, onItem: boolean): Mechanic[] {
  const level = "level" in a && typeof a.level === "number" ? { level: a.level } : {};
  const base = onItem ? "while equipped" : "always";
  switch (a.kind) {
    case "static": {
      const out: Mechanic[] = [];
      for (const [stat, n] of Object.entries(a.mod)) {
        if (!n) continue;
        const up = n > 0 ? "+" : "-";
        out.push({ tag: `${stat}${up}`, family: "stats", when: base, who: who(a.scope), says: `${up}${Math.abs(n)} ${stat} (${who(a.scope) ?? "self"})`, ...level });
      }
      return out;
    }
    case "keyword":
      return [{ tag: `kw:${a.keyword}`, family: KEYWORD_FAMILY[a.keyword] ?? "other", when: base, who: who(a.scope), says: a.keyword.replace(/-/g, " "), ...level }];
    case "genes":
      return [
        ...(a.grant ?? []).map((g): Mechanic => ({ tag: `gene:${g}`, family: GENE_FAMILY[g] ?? "other", when: base, who: who(a.scope), says: `gains ${geneSays(g)}`, ...level })),
        ...(a.disable ? [{ tag: "gene-off", family: "control" as Family, when: base, who: who(a.scope), says: `disables ${a.disable === "all" ? "all Genetics" : a.disable.join(", ")}`, ...level }] : []),
      ];
    case "trigger":
    case "activate":
    case "event": {
      const when = a.kind === "trigger" ? `on ${a.on}` : a.kind === "event" ? "when played" : `${a.cost.ap} AP action${a.cost.xp ? ` + ${a.cost.xp} XP` : ""}${a.once ? `, once per ${a.once}` : ""}`;
      const seen = new Set<string>();
      const out: Mechanic[] = [];
      for (const e of effects(a.do)) {
        const fam = EFFECT_FAMILY[e.do] ?? "other";
        if (fam === "other" || seen.has(e.do)) continue;
        seen.add(e.do);
        const amt = "amount" in e ? ` ${e.amount === "roll" ? "(roll a d6)" : e.amount === "full" ? "(full)" : e.amount}` : "n" in e ? ` ${(e as { n: unknown }).n}` : "";
        const named = "named" in e && typeof e.named === "string" ? { brings: e.named } : {};
        out.push({ tag: e.do, family: fam, when, who: who((e as { who?: unknown }).who), says: `${e.do.replace(/-/g, " ")}${amt}${named.brings ? ` '${named.brings}'` : ""}${"name" in a && a.name ? ` (${a.name})` : ""}, ${when}`, ...level, ...named });
      }
      return out;
    }
    case "warp":
      return [{ tag: "warp", family: "movement", when: `${a.cost.ap} AP action`, says: `warp to an ally's Sector for ${a.cost.ap} AP`, ...level }];
    case "call-cost":
      return [{ tag: "cheap-call", family: "other", when: "when Called", says: `costs ${a.cost} XP onto the right card` }];
    default:
      return [];
  }
}

const TABLE = new Map<string, Mechanic[]>();
/** The mechanics a card carries (its text and its printed Genetics), worked out once. */
export function mechanicsOf(cardId: string): Mechanic[] {
  if (cardId === HIDDEN) return [];
  let m = TABLE.get(cardId);
  if (m) return m;
  const c: CardDef = card(cardId);
  const onItem = c.type === "item";
  m = [
    // Each gene with its rule, word for word from the rulebook (geneRules.ts): "Hunter: Generate 1 XP whenever it KOs an Enemy."
    ...c.genetics.map((g): Mechanic => ({ tag: `gene:${g}`, family: GENE_FAMILY[g] ?? "other", when: "always", who: "self", says: geneSays(g) })),
    // The XP Prize a card gives whoever KOs it (owner, 2026-12-11: "KOing a Nomster also awards XP").
    ...(c.xpWhenKilled ? [{ tag: "xp-prize", family: "xp" as Family, when: "on KO", who: "enemy", says: `XP Prize ${c.xpWhenKilled}: whoever KOs it gains ${c.xpWhenKilled} XP` }] : []),
    ...(c.abilities ?? []).flatMap((a) => fromAbility(a, onItem)),
  ];
  TABLE.set(cardId, m);
  return m;
}

/** Every card's mechanics (the knowledge web's `mech:` nodes). */
export function allMechanics(): Map<string, Mechanic[]> {
  for (const c of CARDS) mechanicsOf(c.id);
  return TABLE;
}

/**
 * What an explorer knows of their own deck: its contents (they built it, and they have seen every card that left it),
 * never its order. The deck list less every card of theirs seen elsewhere (hand, play, attached, Discard).
 */
export function deckContents(s: GameState, me: 0 | 1, full: GameState = s): string[] {
  // The whole state knows the deck; a view does not. The contents are the explorer's to know (the order is not), so they
  // come from the whole state when it is at hand, sorted so nothing of the order shows.
  return [...full.players[me]!.deck].filter((id) => id !== HIDDEN).sort();
}

/** A deck's mechanics, counted by family: what the explorer can expect to draw into. */
export function deckSheet(cards: string[]): Record<Family, number> {
  const out = {} as Record<Family, number>;
  for (const id of cards) for (const m of mechanicsOf(id)) out[m.family] = (out[m.family] ?? 0) + 1;
  return out;
}

/** A card as the AI knows it: its printed words, word for word (cards.ts, from the face), and its mechanics. */
export type CardSheet = { name: string; type: string; words: string; mechanics: Mechanic[] };
export function sheetOf(cardId: string): CardSheet {
  const c = card(cardId);
  return { name: c.name, type: c.type, words: c.text, mechanics: mechanicsOf(cardId) };
}

/**
 * The rulebook as the AI reads it (owner, 2026-12-11: "The Ai players need to know the rule book also"): each page's
 * printed words where they have been read (the Tips and the glossary among them), the page notes, and the owner's
 * strategy advice. The rules themselves are what the kernel plays: the AI is offered only legal actions, and a card's
 * words run there. The Tips are taught as play and judged on boards (aiboards.ts).
 */
export { RULEBOOK, STRATEGY } from "../data/rulebook.ts";
