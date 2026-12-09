/**
 * The card sandbox (/sandbox): set up a board by hand, play actions on it, and turn it into a test.
 * Everything here is plain state editing for a developer; no rule of the game lives in this file.
 * A scene is a GameState written as its difference from a fresh starter match, so a test can hold it.
 */
import { card } from "../data/cards.ts";
import { STARTERS } from "../data/decks.ts";
import { bossSpace, homeSpaces, laneOf } from "./board.ts";
import { describeAction } from "./debug.ts";
import { Kernel } from "./kernel.ts";
import { d6 } from "./rng.ts";
import { printsKeyword } from "./stats.ts";
import { NOMSTER_SLOTS, PARTY_SLOTS, type GameAction, type GameState, type GearRole, type Inst } from "./types.ts";

export type Scene = Partial<Omit<GameState, "players" | "inst">> & {
  players?: [Partial<GameState["players"][0]>, Partial<GameState["players"][1]>];
  inst?: (Partial<Inst> & Pick<Inst, "id" | "cardId" | "owner">)[];
};

const SEED = 42;

/** A fresh starter match with nothing changed. Scenes are written against it. */
function base(seed = SEED): GameState {
  const s = Kernel.create({ seed, names: ["A", "B"], decks: STARTERS.decks(), sectors: STARTERS.sectors(), bosses: STARTERS.bosses });
  // Scenes and scenarios name places by Sector (S1–S5): the Sectors stand in the order the starters list them, not
  // shuffled as a match deals them.
  const listed = STARTERS.sectors();
  s.players[0]!.sectors = listed[0];
  s.players[1]!.sectors = listed[1];
  return s;
}

/** The sandbox's empty board: the starter Sectors and Bosses, A's Party phase on turn 1, no hands. */
export function emptyBoard(seed = SEED): GameState {
  const s = base(seed);
  s.phase = "party";
  s.revealed = true;
  s.turn = 1;
  s.first = 0;
  s.active = 0;
  s.firstTurnDrawSkip = [false, false];
  for (const p of s.players) p.kept = true;
  s.log = ["Sandbox."];
  // A Party each, resting in their own back Sector, so neither side starts wiped out (as testkit's fight()).
  for (const owner of [0, 1] as const) {
    const champion = STARTERS.decks()[owner]!.find((c) => card(c).type === "champion")!;
    const id = place(s, champion, owner, "party").id!;
    Object.assign(s.inst.find((i) => i.id === id)!, { resting: true, ap: 0 });
  }
  return s;
}

/** What a placed card starts as, so a scene only has to write what differs. */
function instDefaults(cardId: string): Omit<Inst, "id" | "cardId" | "owner"> {
  return {
    loc: "party", slot: 0, space: 0, hearts: card(cardId).hearts ?? 0, damage: 0, ap: 0, resting: false, level: 0, stunned: false,
    gear: [], attackedThisTurn: false, attacksDeclared: 0, enteredThisTurn: false,
  };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** The state as its difference from a fresh starter match (the log is left out). */
export function toScene(s: GameState): Scene {
  const b = base(s.seed);
  const out: Record<string, unknown> = { seed: s.seed };
  for (const k of Object.keys(s) as (keyof GameState)[]) {
    if (k === "players" || k === "inst" || k === "log" || k === "seed") continue;
    if (!same(s[k], b[k])) out[k] = s[k];
  }
  out.players = s.players.map((p, n) => {
    const d: Record<string, unknown> = {};
    for (const k of Object.keys(p) as (keyof typeof p)[]) if (!same(p[k], b.players[n]![k])) d[k] = p[k];
    return d;
  });
  out.inst = s.inst.map((i) => {
    const def = instDefaults(i.cardId) as Record<string, unknown>;
    const d: Record<string, unknown> = { id: i.id, cardId: i.cardId, owner: i.owner };
    for (const [k, v] of Object.entries(i)) if (!(k in d) && v !== undefined && !same(v, def[k])) d[k] = v;
    return d;
  });
  return out as Scene;
}

/** A scene back into a full state. */
export function fromScene(scene: Scene): GameState {
  const s = base(scene.seed ?? SEED);
  const { players, inst, ...rest } = scene;
  Object.assign(s, rest);
  s.log = ["Sandbox."];
  if (players) players.forEach((p, n) => Object.assign(s.players[n]!, p));
  // Key order as spawn() writes it: the kernel's hash reads the JSON.
  if (inst) s.inst = inst.map(({ id, cardId, owner, ...more }) => ({ id, cardId, owner, ...instDefaults(cardId), ...more }) as Inst);
  return s;
}

export type Zone = "party" | "nomster" | "boss" | "relic" | "hand" | "deck" | "discard";

/**
 * Put a card in play or in a pile. `space` is along the card's Lane (board.ts); a Relic takes `sector`.
 * Returns the new instance's id, or why it cannot go there.
 */
export function place(s: GameState, cardId: string, owner: 0 | 1, zone: Zone, at: { space?: number; sector?: { owner: 0 | 1; index: number } } = {}): { id?: string; error?: string } {
  const p = s.players[owner]!;
  if (zone === "hand") return p.hand.push(cardId), {};
  if (zone === "deck") return p.deck.unshift(cardId), {};
  if (zone === "discard") return p.discard.push(cardId), {};
  const c = card(cardId);
  const mine = s.inst.filter((i) => i.owner === owner && i.loc === zone);
  let slot = 0;
  let space = at.space ?? 0;
  if (zone === "party") {
    const used = mine.map((i) => i.slot);
    slot = [...Array(PARTY_SLOTS).keys()].find((n) => !used.includes(n)) ?? -1;
    if (slot < 0) return { error: `${p.name}'s Party is full (${PARTY_SLOTS})` };
  } else if (zone === "nomster") {
    const used = mine.map((i) => i.slot);
    slot = [...Array(NOMSTER_SLOTS).keys()].find((n) => !used.includes(n)) ?? -1;
    if (slot < 0) return { error: `${p.name} has ${NOMSTER_SLOTS} Nomsters already` };
    if (!homeSpaces(s, owner).includes(space)) return { error: `${p.name}'s Nomsters stand only in ${p.name}'s own Sectors` };
    if (mine.some((i) => i.space === space)) return { error: "a Nomster already stands there" };
  } else if (zone === "boss") {
    s.inst = s.inst.filter((i) => !(i.owner === owner && i.loc === "boss"));
    p.bossId = cardId;
    space = bossSpace(s, owner);
  } else if (zone === "relic") {
    if (!at.sector) return { error: "a Relic lies under a Sector: pick one" };
  }
  const id = `i${s.nextInst++}`;
  s.inst.push({
    id,
    cardId,
    owner,
    ...instDefaults(cardId),
    loc: zone,
    slot,
    space: zone === "relic" ? -1 : space,
    ap: c.baseAP ?? 0,
    ...(zone === "relic" ? { sector: at.sector } : {}),
  });
  return { id };
}

/** Attach a card to a body. A card that Attaches to Enemies is the other explorer's hex there. */
export function attach(s: GameState, instId: string, cardId: string, role: GearRole): void {
  const i = s.inst.find((x) => x.id === instId);
  if (!i) return;
  const hex = role === "hex" || printsKeyword(cardId, "attaches-to-enemy");
  i.gear.push({ id: `g${s.nextInst++}`, cardId, owner: hex ? ((i.owner ^ 1) as 0 | 1) : i.owner, role: hex ? "hex" : role });
}

/** After the Sectors change: Bosses stand at the end of the new Lane. */
export function settleBoard(s: GameState): void {
  for (const i of s.inst) if (i.loc === "boss") i.space = bossSpace(s, i.owner);
}

/** Make the next dice of this match show `faces` in order. False if this seed has no such run nearby. */
export function pinDice(s: GameState, faces: number[]): boolean {
  if (!faces.length) return true;
  for (let n = 0; n < 50000; n++) {
    if (faces.every((f, k) => d6(s.seed, n + k) === f)) {
      s.dice = n;
      return true;
    }
  }
  return false;
}

/** The bodies standing on a Lane space. */
export function bodiesAt(s: GameState, lane: 0 | 1, space: number): Inst[] {
  return s.inst.filter((i) => (i.loc === "party" || i.loc === "nomster" || i.loc === "boss") && laneOf(i) === lane && i.space === space);
}

/**
 * A node:test skeleton: the starting scene, each action with what it did, then the end state written
 * as assertions to keep or cut. The face line or ruling the test proves goes in its name.
 */
export function toTest(start: GameState, actions: GameAction[], name = "TODO: the face line this proves"): string {
  const lines: string[] = [];
  lines.push(`test(${JSON.stringify(name)}, () => {`);
  lines.push(`  let s = fromScene(${JSON.stringify(toScene(start))});`);
  let s = start;
  for (const a of actions) {
    lines.push(`  s = act(s, ${JSON.stringify(a)}); // ${describeAction(s, a)}`);
    s = Kernel.apply(s, a);
  }
  const named = (id: string) => card(s.inst.find((i) => i.id === id)?.cardId ?? "")?.name ?? id;
  for (const i of start.inst) {
    const now = s.inst.find((x) => x.id === i.id);
    if (!now) lines.push(`  assert.equal(s.inst.find((i) => i.id === "${i.id}"), undefined); // ${card(i.cardId).name} left play`);
    else {
      if (now.damage !== i.damage) lines.push(`  assert.equal(s.inst.find((i) => i.id === "${i.id}")!.damage, ${now.damage}); // ${named(i.id)}`);
      if (now.ap !== i.ap) lines.push(`  assert.equal(s.inst.find((i) => i.id === "${i.id}")!.ap, ${now.ap}); // ${named(i.id)}`);
      if (now.space !== i.space) lines.push(`  assert.equal(s.inst.find((i) => i.id === "${i.id}")!.space, ${now.space}); // ${named(i.id)}`);
      if (now.level !== i.level) lines.push(`  assert.equal(s.inst.find((i) => i.id === "${i.id}")!.level, ${now.level}); // ${named(i.id)}`);
    }
  }
  for (const i of s.inst) if (!start.inst.some((x) => x.id === i.id)) lines.push(`  assert.ok(s.inst.some((i) => i.cardId === "${i.cardId}" && i.loc === "${i.loc}")); // ${card(i.cardId).name} entered`);
  s.players.forEach((p, n) => {
    const was = start.players[n]!;
    if (p.xp !== was.xp) lines.push(`  assert.equal(s.players[${n}].xp, ${p.xp});`);
    if (p.dpFree !== was.dpFree) lines.push(`  assert.equal(s.players[${n}].dpFree, ${p.dpFree});`);
    if (p.hand.length !== was.hand.length) lines.push(`  assert.equal(s.players[${n}].hand.length, ${p.hand.length});`);
  });
  if (s.queue[0]) lines.push(`  assert.equal(s.queue[0]?.prompt, ${JSON.stringify(s.queue[0].prompt)});`);
  if (s.winner !== null) lines.push(`  assert.equal(s.winner, ${s.winner});`);
  lines.push("});");
  return lines.join("\n");
}

/** The imports a test written by `toTest` needs, from a file in src/engine/. */
export const TEST_IMPORTS = `import assert from "node:assert/strict";
import { test } from "node:test";
import { fromScene } from "./sandbox.ts";
import { act } from "./testkit.ts";`;
