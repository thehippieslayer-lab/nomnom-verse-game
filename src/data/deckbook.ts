/**
 * Phase D: decks. What makes a deck legal (D3), the decks a player keeps (D2), and share codes (D4).
 *
 * The rules a deck must meet, from the rulebook (p.6) and the faces:
 * - a deck of 40 or more cards, from the playable types (Champions, Nomsters, Items, Events, Relics, Transformations);
 * - 5 Sectors and 1 Boss, kept apart from the deck (Bosses are always 1 per deck, owner ruling 2026-11-20);
 * - no more copies of a card than its face prints ("2 per deck").
 * Owner rulings, 2026-12-03: an alt art is the same card with other artwork, so it shares its card's limit; each of the
 * five Game Ghosts is its own card (one in your control at a time is a rule of play, not of the deck); the five Sectors differ.
 *
 * Decks are kept in this browser (or the desktop app), on this device. The starter decks are always there.
 */
import { ALT_OF } from "./abilities.ts";
import { CARDS, card } from "./cards.ts";
import { AMOS_BOSS, AMOS_DECK, AMOS_SECTORS, RALPH_BOSS, RALPH_DECK, RALPH_SECTORS } from "./decks.ts";
import { OWNER_DECKS } from "./ownerDecks.ts";

export type Deck = {
  id: string;
  name: string;
  cards: string[];
  sectors: string[];
  boss: string;
  builtIn?: boolean;
  updated?: number;
  /**
   * How the deck wins, in the owner's words (2026-12-04), for the AI: "champions" (strong, fast Champions and weaker
   * Nomsters: push with the Party) or "nomsters" (tankier, slower Champions and fast Nomsters: hold and ambush).
   */
  style?: "champions" | "nomsters";
};

export const DECK_TYPES = new Set(["champion", "nomster", "item", "event", "relic", "transformation"]);
export const MIN_DECK = 40;
export const SECTORS = 5;

export const STARTER_DECKS: Deck[] = [
  { id: "starter-ralph", name: "Ralph Branch starter", cards: [...RALPH_DECK], sectors: [...RALPH_SECTORS], boss: RALPH_BOSS, builtIn: true, style: "champions" },
  { id: "starter-amos", name: "Amos Saurus starter", cards: [...AMOS_DECK], sectors: [...AMOS_SECTORS], boss: AMOS_BOSS, builtIn: true, style: "nomsters" },
  // The owner's decks (2026-12-05), built in as the starters are.
  ...OWNER_DECKS.map(({ about: _about, ...d }) => ({ ...d, cards: [...d.cards], sectors: [...d.sectors], builtIn: true })),
];

/** The card number printed on a face ("ks-bs-150-alt" → 150). */
export function cardNumber(id: string): number {
  return Number(/ks-bs-(\d+)/.exec(id)?.[1] ?? NaN);
}

/** Copies of one card share its limit: an alt art counts with its regular card (owner ruling, 2026-12-03). */
export function limitGroup(id: string): number {
  const n = cardNumber(id);
  return ALT_OF[n] ?? n;
}

/**
 * How many more of a card a deck may take (owner, 2026-12-05: the builder must follow each card's per-deck limit): the
 * face's limit, counted with its alt arts (owner ruling 2026-12-03: an alt art is the same card). Each Game Ghost is
 * its own card.
 */
export function roomFor(cards: readonly string[], id: string): { have: number; limit: number; room: number } {
  const g = limitGroup(id);
  const same = cards.filter((x) => limitGroup(x) === g);
  const limit = Math.min(card(id).perDeck ?? 1, ...same.map((x) => card(x).perDeck ?? 1));
  return { have: same.length, limit, room: Math.max(0, limit - same.length) };
}

export type Check = { ok: boolean; problems: string[]; readings: string[] };

/** D3: whether a deck may be played, and why not. */
export function checkDeck(d: Pick<Deck, "cards" | "sectors" | "boss">): Check {
  const problems: string[] = [];
  const readings: string[] = [];
  if (d.cards.length < MIN_DECK) problems.push(`The deck has ${d.cards.length} cards: it needs at least ${MIN_DECK} (rulebook p.6).`);
  const wrong = [...new Set(d.cards.filter((id) => !DECK_TYPES.has(card(id).type)))];
  for (const id of wrong) problems.push(`${card(id).name} is a ${card(id).type}: it cannot go in the deck.`);
  const groups = new Map<number, string[]>();
  for (const id of d.cards) groups.set(limitGroup(id), [...(groups.get(limitGroup(id)) ?? []), id]);
  for (const ids of groups.values()) {
    const limit = Math.min(...ids.map((id) => card(id).perDeck ?? Infinity));
    if (ids.length > limit) {
      const alts = new Set(ids).size > 1;
      problems.push(`${ids.length} × ${card(ids[0]!).name}: its face allows ${limit} per deck${alts ? " (an alt art is the same card)" : ""}.`);
    }
  }
  if (d.sectors.length !== SECTORS) problems.push(`${d.sectors.length} Sectors: a deck brings exactly ${SECTORS} (rulebook p.6).`);
  for (const id of d.sectors) if (card(id).type !== "sector") problems.push(`${card(id).name} is not a Sector.`);
  if (new Set(d.sectors).size !== d.sectors.length) {
    problems.push("A Sector is chosen twice: the five Sectors must differ.");
  }
  if (!d.boss || card(d.boss).type !== "boss") problems.push("Choose 1 Boss (it stays out of the deck).");
  return { ok: problems.length === 0, problems, readings: [...new Set(readings)] };
}

// ---- Keeping decks (this device) ----

const KEY = "nn-decks";

export function loadDecks(): Deck[] {
  try {
    const raw = typeof localStorage === "undefined" ? null : localStorage.getItem(KEY);
    const mine = raw ? (JSON.parse(raw) as Deck[]) : [];
    return [...STARTER_DECKS, ...mine.filter((d) => d && Array.isArray(d.cards))];
  } catch {
    return [...STARTER_DECKS];
  }
}

function store(mine: Deck[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(mine));
    return true;
  } catch {
    return false;
  }
}

export function saveDeck(d: Deck): boolean {
  const mine = loadDecks().filter((x) => !x.builtIn && x.id !== d.id);
  return store([...mine, { ...d, builtIn: undefined, updated: Date.now() }]);
}

export function deleteDeck(id: string): boolean {
  return store(loadDecks().filter((x) => !x.builtIn && x.id !== id));
}

export function newDeckId(): string {
  return `deck-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;
}

export function findDeck(id: string | undefined): Deck | undefined {
  return id ? loadDecks().find((d) => d.id === id) : undefined;
}

// ---- Share codes (D4) ----

/** A short code for a deck: "NN1." then the Boss, Sectors and cards by card number (alt arts as "150a"), counted. */
export function deckCode(d: Pick<Deck, "name" | "cards" | "sectors" | "boss">): string {
  const short = (id: string) => `${cardNumber(id)}${id.endsWith("-alt") ? "a" : ""}`;
  const counts = new Map<string, number>();
  for (const id of d.cards) counts.set(short(id), (counts.get(short(id)) ?? 0) + 1);
  const body = [short(d.boss), d.sectors.map(short).join("-"), [...counts].map(([k, n]) => (n > 1 ? `${k}x${n}` : k)).join("-"), encodeURIComponent(d.name)].join("~");
  return `NN1.${body}`;
}

const BY_SHORT = new Map(CARDS.map((c) => [`${cardNumber(c.id)}${c.id.endsWith("-alt") ? "a" : ""}`, c.id]));

/** Read a share code back into a deck; null if it is not one. */
export function readDeckCode(code: string): Omit<Deck, "id"> | null {
  const m = /^NN1\.(.+)$/.exec(code.trim());
  if (!m) return null;
  const [boss, sectors, cards, name] = m[1]!.split("~");
  const id = (s: string) => BY_SHORT.get(s);
  const out: string[] = [];
  for (const part of (cards ?? "").split("-").filter(Boolean)) {
    const [k, n] = part.split("x");
    const cid = id(k!);
    if (!cid) return null;
    for (let i = 0; i < Number(n ?? 1); i++) out.push(cid);
  }
  const secs = (sectors ?? "").split("-").filter(Boolean).map(id);
  const b = id(boss ?? "");
  if (!b || secs.some((x) => !x)) return null;
  return { name: decodeURIComponent(name ?? "Imported deck") || "Imported deck", cards: out, sectors: secs as string[], boss: b };
}
