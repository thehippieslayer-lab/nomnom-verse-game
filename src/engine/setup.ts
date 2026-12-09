// A new match: decks, hands, the Bosses and the opening (rulebook p.06).
// Split out of engine.ts in K10 with no change in behaviour.
import { card } from "../data/cards.ts";
import { bossSpace } from "./board.ts";
import { shuffle } from "./rng.ts";
import { MAX_DP_IN_PLAY, type GameState, type Inst, type MatchSetup, type Player } from "./types.ts";
import { hasBody, log, needsBody } from "./query.ts";
import { boardEvents } from "./journal.ts";

export function spawn(
  s: GameState,
  cardId: string,
  owner: 0 | 1,
  loc: Inst["loc"],
  slot: number,
  extra: Partial<Inst> = {},
): Inst {
  const c = card(cardId);
  if (needsBody(c) && !hasBody(c)) {
    throw new Error(`ASK hearts on ${cardId}; will not invent a body`);
  }
  const inst: Inst = {
    id: `i${s.nextInst++}`,
    cardId,
    owner,
    loc,
    slot,
    space: loc === "party" || loc === "relic" ? -1 : 0,
    hearts: c.hearts ?? 0,
    damage: 0,
    ap: 0,
    resting: loc === "party",
    level: 0,
    stunned: false,
    gear: [],
    attackedThisTurn: false,
    attacksDeclared: 0,
    enteredThisTurn: false,
    ...extra,
  };
  if (loc === "boss") inst.space = bossSpace(s, owner);
  s.inst.push(inst);
  return inst;
}

export function createGame(setup: MatchSetup): GameState {
  const s: GameState = {
    seed: setup.seed,
    turn: 0,
    active: 0,
    first: null,
    rolls: [0, 0],
    phase: "roll_order",
    players: [
      makePlayer(0, setup.names[0], setup.decks[0], setup.sectors[0], setup.bosses[0], setup.seed + 1),
      makePlayer(1, setup.names[1], setup.decks[1], setup.sectors[1], setup.bosses[1], setup.seed + 2),
    ],
    inst: [],
    nextInst: 1,
    activeAlly: null,
    log: ["Match created."],
    winner: null,
    revealed: false,
    firstTurnDrawSkip: [true, true],
    combat: null,
    window: null,
    queue: [],
    queueResume: null,
    stack: [],
    dice: 0,
    nomsterCalled: false,
    effects: [],
    counters: {},
    ...(setup.stage && setup.stage < 3 ? { stage: setup.stage } : {}),
  };
  spawnBoss(s, setup.bosses[0], 0);
  spawnBoss(s, setup.bosses[1], 1);
  s.events = boardEvents(null, s);
  return s;
}

export function spawnBoss(s: GameState, cardId: string, owner: 0 | 1) {
  const c = card(cardId);
  if (!hasBody(c) || c.baseAP == null) {
    log(s, `ASK plate on ${c.name}; boss not spawned.`);
    return;
  }
  spawn(s, cardId, owner, "boss", 0, { resting: false, ap: c.baseAP });
}

export function makePlayer(
  id: 0 | 1,
  name: string,
  deckIds: string[],
  sectors: string[],
  bossId: string,
  seed: number,
): Player {
  const shuffled = shuffle(deckIds.slice(), seed);
  return {
    id,
    name,
    deck: shuffled,
    hand: [],
    discard: [],
    // Rulebook p.6: the deck and the Sectors are shuffled separately (owner, 2026-12-05: the Sectors were always in
    // the order the deck lists them).
    sectors: shuffle(sectors.slice(0, 5), seed + 7919),
    bossId,
    xp: 0,
    dpFree: MAX_DP_IN_PLAY,
    mulligans: 0,
    kept: false,
  };
}

export function draw(p: Player, n: number) {
  for (let i = 0; i < n; i++) {
    const top = p.deck.shift();
    if (!top) break;
    p.hand.push(top);
  }
}
