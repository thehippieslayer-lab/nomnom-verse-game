// Shared helpers for engine tests. Not a test file itself.
import { CARD_BY_ID, card } from "../data/cards.ts";
import { AMOS_BOSS, AMOS_DECK, RALPH_BOSS, RALPH_DECK } from "../data/decks.ts";
import { Kernel } from "./kernel.ts";
import { d6 } from "./rng.ts";
import { printsKeyword } from "./stats.ts";
import type { GameAction, GameState, Gear, Inst } from "./types.ts";

/**
 * A blank Sector for rule tests: Belmonti's Arcanum's printed stats (City, one space) with no text. Every real Sector
 * prints a line now, so this one is registered here, for tests only; it is not one of the 167 cards.
 */
export const NEUTRAL = "test-blank-sector";
CARD_BY_ID[NEUTRAL] = { ...card("ks-bs-108"), id: NEUTRAL, name: "Blank Sector (tests)", text: "", abilities: [], virtual: "rewrite" };

/** Fixture shorthand: `attached` cards are in use (a card that Attaches to Enemies as the other explorer's hex), `packed` are packed. */
export type Fixture = Partial<Inst> & Pick<Inst, "id" | "cardId" | "owner"> & { attached?: string[]; packed?: string[] };

export function gearFor(id: string, owner: 0 | 1, attached: string[] = [], packed: string[] = []): Gear[] {
  const hex = (c: string) => printsKeyword(c, "attaches-to-enemy");
  return [
    ...attached.map((c, n): Gear => ({
      id: `${id}-g${n}`,
      cardId: c,
      owner: hex(c) ? ((owner ^ 1) as 0 | 1) : owner,
      role: hex(c) ? "hex" : printsKeyword(c, "companion") ? "companion" : "equipped",
    })),
    ...packed.map((c, n): Gear => ({ id: `${id}-p${n}`, cardId: c, owner, role: "packed" })),
  ];
}

export function inst(p: Fixture): Inst {
  const { attached, packed, ...rest } = p;
  return {
    loc: "party", slot: 0, space: 7, hearts: 6, damage: 0, ap: 3, resting: false, level: 0, stunned: false,
    gear: gearFor(p.id, p.owner, attached, packed), attackedThisTurn: false, attacksDeclared: 0, enteredThisTurn: false, ...rest,
  };
}

/** Card ids attached and in use (not packed). */
export const equipped = (i: Inst): string[] => i.gear.filter((g) => g.role !== "packed").map((g) => g.cardId);
export const packedOf = (i: Inst): string[] => i.gear.filter((g) => g.role === "packed").map((g) => g.cardId);

/**
 * A board of ten one-space neutral Sectors (`sector` to change them), in the Party phase of `atk`'s owner.
 * Space 7 is in the far half of Lane 0, where a Party meets enemy Nomsters. Each side gets a Party.
 */
export function fight(atk: Inst, def: Inst, sector = NEUTRAL): GameState {
  const s = Kernel.create({
    seed: 42,
    names: ["Ralph", "Amos"],
    decks: [RALPH_DECK.slice(), AMOS_DECK.slice()],
    sectors: [Array(5).fill(sector), Array(5).fill(sector)],
    bosses: [RALPH_BOSS, AMOS_BOSS],
  });
  s.phase = atk.loc === "nomster" ? "nomster" : "party";
  s.revealed = true;
  s.active = atk.owner;
  const bodies = [atk, def];
  if (atk.loc !== "party") bodies.push(inst({ id: "p0", cardId: "ks-bs-1", owner: atk.owner, space: 0, ap: 0 }));
  if (def.loc !== "party") bodies.push(inst({ id: "p1", cardId: "ks-bs-1", owner: def.owner, space: 0, ap: 0 }));
  s.inst = bodies;
  return s;
}

/** Make the next dice of this match show `faces` in order. */
export function pinDice(s: GameState, ...faces: number[]): void {
  for (let n = 0; n < 20000; n++) {
    if (faces.every((f, k) => d6(s.seed, n + k) === f)) {
      s.dice = n;
      return;
    }
  }
  throw new Error("no such run of dice for this seed");
}

/** Apply, failing loudly if the action was not legal. */
export function act(s: GameState, a: GameAction): GameState {
  const next = Kernel.apply(s, a);
  if (next === s) throw new Error("illegal: " + JSON.stringify(a));
  return next;
}

/** Declare an Attack and pass every window until combat ends or a decision waits. */
export function attack(s: GameState, atk: string, target: string): GameState {
  let x = act(s, { type: "attack", instId: atk, targetId: target });
  while (x.combat && !x.queue.length) x = act(x, { type: "pass_combat" });
  return x;
}

export const by = (s: GameState, id: string): Inst | undefined => s.inst.find((i) => i.id === id);
