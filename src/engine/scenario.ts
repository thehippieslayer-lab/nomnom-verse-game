/**
 * Scenarios: a board written by hand, checked for legality, ready to test one interaction.
 *
 * Random games rarely reach a given conflict (two cards in reach of each other, a hex on a Digger,
 * a Response against a Shield). A scenario puts exactly those cards where they need to be, so a
 * test, or the sandbox at /sandbox, starts from that moment. `checkBoard` refuses a board the
 * rules could not reach in play (a Nomster outside its owner's Sectors, Items on a Nomster, more
 * gear than Utility, a card with an unread stat), so a test never proves something about an
 * impossible state.
 */
import { CARDS, card } from "../data/cards.ts";
import { STARTERS } from "../data/decks.ts";
import { homeSpaces, laneLength, laneOf, laneSectors } from "./board.ts";
import { checkState, cardCount } from "./invariants.ts";
import { addEffect } from "./effects.ts";
import { syncMaxDp } from "./gear.ts";
import { encoded } from "./legal.ts";
import { hasBody, isChampion, isPathfinder } from "./query.ts";
import { attach, emptyBoard, pinDice, settleBoard } from "./sandbox.ts";
import { printsKeyword } from "./stats.ts";
import { MAX_DP_IN_PLAY, MAX_LEVEL, MAX_XP, NOMSTER_SLOTS, PARTY_SLOTS, type RulesStage, type GameState, type GearRole, type Inst, type Phase, type TimedEffect } from "./types.ts";

/** A card on the board. `card` is a name, a label ("Bugadon ALT"), a number ("#23") or an id. */
export type Body = {
  card: string;
  /** The instance id the test refers to it by. Defaults to a slug of the name. */
  id?: string;
  /**
   * Where it stands: "A S1", "B S3.2" (that Sector's second space, counted in its Lane's walking
   * order, as the table labels spaces) or "entrance" (a Party only). A Party defaults to its own back
   * Sector, a Nomster to its owner's first free space.
   */
  at?: string;
  /** AP now. Defaults to the card's printed AP. */
  ap?: number;
  damage?: number;
  level?: number;
  resting?: boolean;
  stunned?: boolean;
  digging?: boolean;
  /** Called this turn (a Champion still on the Entrance must Move in). */
  entered?: boolean;
  /** Cards under a Transformation, bottom first (the original Champion or Nomster). */
  under?: string[];
  attacked?: boolean;
  acted?: boolean;
  /** A raised shield (Raise Shields): the next damage dealt to it is nullified. */
  shield?: boolean;
  /** Other timed effects on it, as effects.ts writes them. */
  effects?: Omit<TimedEffect, "id" | "target">[];
  /** Attached cards. A plain name is equipped (or a Companion, or a hex for a card that Attaches to Enemies). */
  gear?: (string | { card: string; role: GearRole })[];
};

export type Side = {
  /** Five Sectors, S1 (the centre of the table) first. Default: the starter deck's. */
  sectors?: string[];
  boss?: string;
  /** Damage on the Boss (a hurt Boss a Food-buffed Attack can finish). */
  bossDamage?: number;
  party?: Body[];
  nomsters?: Body[];
  /** Relics under a Sector ("A S2"). */
  relics?: { card: string; under: string; id?: string }[];
  hand?: string[];
  /** Top card first. Default: the starter deck, shuffled by the seed. */
  deck?: string[];
  discard?: string[];
  xp?: number;
  /** DP free. Default: Maximum DP less what the Nomsters in play hold. */
  dp?: number;
};

export type Scenario = {
  name: string;
  /** What it sets up to test: the face line or ruling. */
  about?: string;
  seed?: number;
  /** Whose turn. Default A. */
  turn?: "A" | "B";
  /** Default: the Party phase, or the Nomster phase when `nomsterPhase`. */
  phase?: Phase;
  A?: Side;
  B?: Side;
  /** The next dice, in order. */
  dice?: number[];
  /** How much of the game is on: 1 Basics, 2 Sectors, 3 (default) Full (RulesStage). */
  stage?: RulesStage;
};

const WHO = { A: 0, B: 1 } as const;

/** A card by name, label, "#n" or id. Alt arts only by label or id. */
export function cardId(ref: string): string {
  const r = ref.trim();
  if (CARDS.some((c) => c.id === r)) return r;
  const num = /^#?(\d+)$/.exec(r);
  if (num) return `ks-bs-${num[1]}`;
  const lower = r.toLowerCase();
  const byLabel = CARDS.filter((c) => c.label?.toLowerCase() === lower);
  if (byLabel.length === 1) return byLabel[0]!.id;
  const byName = CARDS.filter((c) => c.name.toLowerCase() === lower && !c.id.endsWith("-alt"));
  if (byName.length === 1) return byName[0]!.id;
  if (byName.length > 1) throw new Error(`"${ref}" names ${byName.length} cards: use a label or number (${byName.map((c) => c.label ?? c.id).join(", ")})`);
  const near = CARDS.filter((c) => c.name.toLowerCase().includes(lower)).map((c) => c.label ?? c.name);
  throw new Error(`no card "${ref}"${near.length ? `; did you mean ${near.slice(0, 5).join(", ")}?` : ""}`);
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** "B S3.2" → the space on `lane`. */
function spaceAt(s: GameState, lane: 0 | 1, at: string): number {
  if (/^entrance$/i.test(at.trim())) return -1;
  const m = /^([AB])\s*S([1-5])(?:\.(\d+))?$/i.exec(at.trim());
  if (!m) throw new Error(`"${at}" is not a place: write "A S1", "B S3.2" or "entrance"`);
  const owner = WHO[m[1]!.toUpperCase() as "A" | "B"];
  const sec = laneSectors(s, lane).find((x) => x.owner === owner && x.index === Number(m[2]) - 1)!;
  const n = Number(m[3] ?? 1);
  if (n < 1 || n > sec.spaces) throw new Error(`${at}: that Sector has ${sec.spaces} space${sec.spaces === 1 ? "" : "s"}`);
  return sec.first + n - 1;
}

function sectorRef(at: string): { owner: 0 | 1; index: number } {
  const m = /^([AB])\s*S([1-5])$/i.exec(at.trim());
  if (!m) throw new Error(`"${at}" is not a Sector: write "A S2"`);
  return { owner: WHO[m[1]!.toUpperCase() as "A" | "B"], index: Number(m[2]) - 1 };
}

/** Build the board a scenario describes. Throws on a name or place it cannot read; `checkBoard` judges legality. */
export function buildScenario(sc: Scenario): GameState {
  const s = emptyBoard(sc.seed);
  s.inst = [];
  s.log = [`Scenario: ${sc.name}.`];
  if (sc.stage && sc.stage < 3) s.stage = sc.stage;
  const sides = [sc.A ?? {}, sc.B ?? {}] as const;
  sides.forEach((side, n) => {
    const p = s.players[n]!;
    if (side.sectors) {
      if (side.sectors.length !== 5) throw new Error(`${p.name} needs five Sectors`);
      p.sectors = side.sectors.map(cardId);
    }
  });
  const used = new Set<string>();
  const newId = (want: string | undefined, name: string) => {
    let id = want ?? slug(name);
    if (want && used.has(want)) throw new Error(`two cards have the id "${want}"`);
    for (let k = 2; used.has(id); k++) id = `${slug(name)}-${k}`;
    used.add(id);
    return id;
  };
  sides.forEach((side, n) => {
    const owner = n as 0 | 1;
    const p = s.players[owner]!;
    const bossId = cardId(side.boss ?? STARTERS.bosses[owner]);
    p.bossId = bossId;
    const put = (b: Body, loc: "party" | "nomster", slot: number) => {
      const cid = cardId(b.card);
      const c = card(cid);
      const lane = laneOf({ owner, loc });
      let space: number;
      if (b.at) space = spaceAt(s, lane, b.at);
      else if (loc === "party") space = 0;
      else space = homeSpaces(s, owner).find((x) => !s.inst.some((i) => i.owner === owner && i.loc === "nomster" && i.space === x)) ?? 0;
      const i: Inst = {
        id: newId(b.id, c.name),
        cardId: cid,
        owner,
        loc,
        slot,
        space,
        hearts: c.hearts ?? 0,
        damage: b.damage ?? 0,
        ap: b.ap ?? c.baseAP ?? 0,
        resting: b.resting ?? false,
        level: b.level ?? 0,
        stunned: b.stunned ?? false,
        gear: [],
        attackedThisTurn: b.attacked ?? false,
        attacksDeclared: b.attacked ? 1 : 0,
        enteredThisTurn: b.entered ?? false,
      };
      if (b.digging) i.digging = true;
      if (b.acted) i.actedThisTurn = true;
      if (b.under?.length) i.under = b.under.map(cardId);
      s.inst.push(i);
      if (b.shield) addEffect(s, { source: i.id, target: i.id, label: "Raise Shields", flag: "shield", until: "used" });
      for (const e of b.effects ?? []) addEffect(s, { ...e, target: i.id });
      for (const g of b.gear ?? []) {
        const ref = typeof g === "string" ? g : g.card;
        const gid = cardId(ref);
        const role: GearRole = typeof g === "string" ? (printsKeyword(gid, "companion") ? "companion" : "equipped") : g.role;
        attach(s, i.id, gid, role);
      }
    };
    (side.party ?? []).forEach((b, k) => put(b, "party", k));
    (side.nomsters ?? []).forEach((b, k) => put(b, "nomster", k));
    const bc = card(bossId);
    s.inst.push({
      id: newId(undefined, `${p.name} boss`),
      cardId: bossId, owner, loc: "boss", slot: 0, space: 0, hearts: bc.hearts ?? 0, damage: side.bossDamage ?? 0, ap: bc.baseAP ?? 0,
      resting: false, level: 0, stunned: false, gear: [], attackedThisTurn: false, attacksDeclared: 0, enteredThisTurn: false,
    });
    for (const r of side.relics ?? []) {
      const cid = cardId(r.card);
      s.inst.push({
        id: newId(r.id, card(cid).name),
        cardId: cid, owner, loc: "relic", sector: sectorRef(r.under), slot: 0, space: -1, hearts: card(cid).hearts ?? 0, damage: 0, ap: 0,
        resting: false, level: 0, stunned: false, gear: [], attackedThisTurn: false, attacksDeclared: 0, enteredThisTurn: false,
      });
    }
    if (side.hand) p.hand = side.hand.map(cardId);
    if (side.deck) p.deck = side.deck.map(cardId);
    if (side.discard) p.discard = side.discard.map(cardId);
    if (side.xp != null) p.xp = side.xp;
  });
  settleBoard(s);
  syncMaxDp(s);
  s.players.forEach((p, n) => {
    const max = p.dpMax ?? MAX_DP_IN_PLAY;
    const held = s.inst.filter((i) => i.owner === n && i.loc === "nomster").reduce((t, i) => t + (card(i.cardId).dp ?? card(i.cardId).callingCost ?? 0), 0);
    p.dpFree = sides[n]!.dp ?? max - held;
  });
  s.active = WHO[sc.turn ?? "A"];
  s.phase = sc.phase ?? "party";
  if (sc.dice && !pinDice(s, sc.dice)) throw new Error(`seed ${s.seed} has no run of dice ${sc.dice.join(" ")} nearby: change the seed`);
  return s;
}

/** Why a hand-built board could not happen in play. Empty when it is legal. Warnings start with "note:". */
export function checkBoard(s: GameState): string[] {
  const out: string[] = [];
  const name = (i: Inst) => `${card(i.cardId).label ?? card(i.cardId).name} (${i.id})`;
  for (const p of s.players) {
    const party = s.inst.filter((i) => i.owner === p.id && i.loc === "party");
    const noms = s.inst.filter((i) => i.owner === p.id && i.loc === "nomster");
    if (!party.length) out.push(`note: ${p.name} has no Party, so the next check ends the game as a Party wipe`);
    if (party.length > PARTY_SLOTS) out.push(`${p.name} has ${party.length} Party members (at most ${PARTY_SLOTS})`);
    if (noms.length > NOMSTER_SLOTS) out.push(`${p.name} has ${noms.length} Nomsters (at most ${NOMSTER_SLOTS})`);
    if (p.xp < 0 || p.xp > MAX_XP) out.push(`${p.name} has ${p.xp} XP (0 to ${MAX_XP})`);
    for (const id of p.hand) {
      const c = card(id);
      if (["item", "event", "relic"].includes(c.type) && !encoded(c)) out.push(`note: ${c.name} in ${p.name}'s hand has no encoded text, so it is not offered to play`);
    }
  }
  for (const i of s.inst) {
    const c = card(i.cardId);
    const partyBase = (i.under ?? []).map((id) => card(id)).find((x) => isChampion(x) || isPathfinder(x));
    if (i.loc === "party" && !(isChampion(c) || isPathfinder(c) || (c.type === "transformation" && partyBase))) {
      out.push(`${name(i)} is a ${c.type}: only Champions and Pathfinders join a Party`);
    }
    if (i.loc === "nomster" && !(c.type === "nomster" || isPathfinder(c) || c.type === "transformation")) out.push(`${name(i)} is a ${c.type}: it cannot be a Nomster`);
    if (i.loc === "boss" && c.type !== "boss") out.push(`${name(i)} is a ${c.type}, not a Boss`);
    if (i.loc === "relic" && c.type !== "relic") out.push(`${name(i)} is a ${c.type}, not a Relic`);
    if ((i.loc === "party" || i.loc === "nomster" || i.loc === "boss" || i.loc === "relic") && !hasBody(c)) out.push(`${name(i)} has no Hearts on its record: the engine will not invent a body`);
    if ((i.loc === "party" || i.loc === "nomster") && c.baseAP == null) out.push(`${name(i)} has no AP on its record`);
    if (i.loc === "nomster" && !homeSpaces(s, i.owner).includes(i.space)) out.push(`${name(i)} stands outside ${s.players[i.owner]!.name}'s own Sectors`);
    if (i.loc === "party" && (i.space < -1 || i.space >= laneLength(s, i.owner))) out.push(`${name(i)} is off its Lane`);
    if (i.level < 0 || i.level > MAX_LEVEL) out.push(`${name(i)} is at level ${i.level} (0 to ${MAX_LEVEL})`);
    for (const g of i.gear) {
      const gc = card(g.cardId);
      if (g.role === "hex" && !printsKeyword(g.cardId, "attaches-to-enemy")) out.push(`${gc.name} on ${name(i)} is a hex, but its face does not Attach to Enemies`);
      if (g.role === "equipped" && gc.type === "item" && i.loc !== "party") out.push(`${gc.name}: only Party members equip Items`);
      if (g.role !== "packed" && ["item", "event", "relic"].includes(gc.type) && !encoded(gc)) out.push(`note: ${gc.name} on ${name(i)} has no encoded text yet`);
    }
  }
  // The kernel's own invariants (§11), counting the cards as they stand.
  for (const v of checkState(s, cardCount(s))) if (!out.some((o) => o.includes(v.detail))) out.push(`${v.rule}: ${v.detail}`);
  return out;
}

/** Build a scenario and refuse it if the board is not legal (notes are allowed). */
export function scenario(sc: Scenario): GameState {
  const s = buildScenario(sc);
  const bad = checkBoard(s).filter((p) => !p.startsWith("note:"));
  if (bad.length) throw new Error(`scenario "${sc.name}" is not a legal board:\n  ${bad.join("\n  ")}`);
  return s;
}

/** An instance by its scenario id; throws if it is gone (so a test reads `get(s, "ralph").damage`). */
export function get(s: GameState, id: string): Inst {
  const i = s.inst.find((x) => x.id === id);
  if (!i) throw new Error(`no card "${id}" in play (in play: ${s.inst.map((x) => x.id).join(", ")})`);
  return i;
}
