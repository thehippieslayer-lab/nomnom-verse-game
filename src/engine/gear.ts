// Attached cards (ENGINE_BLUEPRINT §4.2): equipping, packing, Companions, Transformations, Releasing and leaving the board.
// Split out of engine.ts in K10 with no change in behaviour.
import { card } from "../data/cards.ts";
import { leftPlay } from "./effects.ts";
import { fits, genes, hasKeyword, isType, printsKeyword } from "./stats.ts";
import { MAX_DP_IN_PLAY, type CardDef, type Gear, type GearRole, type GameState, type Inst, type Job } from "./types.ts";
import { collect, collectGear, pushJobs } from "./events.ts";
import { currentHearts, defOf, log, partyOf } from "./query.ts";

/** Attach a card to `body` (ENGINE_BLUEPRINT §4.2). */
export function addGear(s: GameState, body: Inst, cardId: string, owner: 0 | 1, role: GearRole): Gear {
  const g: Gear = { id: `g${s.nextInst++}`, cardId, owner, role };
  body.gear.push(g);
  return g;
}

/** Attached cards leaving go to their controller's Discard. */
export function discardGear(s: GameState, gear: Gear[]) {
  for (const g of gear) s.players[g.home ?? g.owner]!.discard.push(g.cardId);
}

/** Can this card take a card attached to it at all? */
export function takesGear(s: GameState, body: Inst): boolean {
  return !hasKeyword(s, body, "no-attachments");
}

/** "Companion: … Attached to a Party Ally": one per Ally, and it uses a Utility slot (owner rulings 2026-11-29). */
export function roomForCompanion(s: GameState, body: Inst): boolean {
  return body.loc === "party" && roomToEquip(s, body) && !body.gear.some((g) => g.role === "companion");
}

/** The cards a Transformation may be Called on top of. */
export function transformOnto(s: GameState, me: 0 | 1, c: CardDef): Inst[] {
  const line = (c.abilities ?? []).find((a) => a.kind === "transform");
  if (!line || line.kind !== "transform") return [];
  // A red cost is a Nomster's Transformation (rulebook p.11: spend the Nomster action); green, a Champion's (pay XP).
  const pool = c.callingColor === "red" ? s.inst.filter((i) => i.owner === me && i.loc === "nomster") : partyOf(s, me);
  return pool.filter((t) => fits(line.onto, t, s) && currentHearts(s, t) > 0);
}

/** DP a Nomster pays to Transform into `c`: the form's DP less the DP it holds now, never below 0 (reading). */
export function transformDp(t: Inst, c: CardDef): number {
  const held = defOf(t).dp ?? defOf(t).callingCost ?? 0;
  return Math.max(0, (c.dp ?? c.callingCost ?? 0) - held);
}

export function utilityOf(inst: Inst): number | null {
  if (inst.loc !== "party") return null;
  const u = defOf(inst).utility;
  return u == null ? null : u;
}

/** Equip and pack each cap at Utility (p.11). Items, a Companion and a hex (Yokey) all use a slot (owner rulings 2026-11-29). */
export function roomToEquip(s: GameState, inst: Inst): boolean {
  const u = utilityOf(inst);
  return u != null && takesGear(s, inst) && inst.gear.filter((g) => g.role !== "packed").length < u;
}

export function roomToPack(inst: Inst): boolean {
  const u = utilityOf(inst);
  return u != null && inst.gear.filter((g) => g.role === "packed").length < u;
}

/** Room for this Item on this card, and nothing on the card forbids it ("Cannot equip Mutations"). */
export function mayEquip(s: GameState, t: Inst, c: CardDef): boolean {
  if (!roomToEquip(s, t)) return false;
  return !(isType(c, "mutation") && hasKeyword(s, t, "cannot-equip-mutations"));
}

/** A Party member goes back to its owner's hand; what it carried is Discarded. Returns where it stood. */
export function returnToHand(s: GameState, ally: Inst): { slot: number; space: number } {
  const owner = s.players[ally.owner]!;
  // "When this card leaves Play" (Shrompy): a Return to the hand is leaving play too.
  const jobs = collect(s, "RETURN", ally);
  owner.hand.push(ally.cardId);
  discardGear(s, ally.gear);
  owner.discard.push(...(ally.under ?? []));
  s.inst = s.inst.filter((x) => x.id !== ally.id);
  leftPlay(s, ally.id);
  if (s.activeAlly === ally.id) s.activeAlly = null;
  pushJobs(s, jobs);
  return { slot: ally.slot, space: ally.space };
}

/** Attached cards an explorer may Release: their own, Equipped or Packed (owner ruling 2026-12-05), and not "cannot be unattached". */
export function releasable(body: Inst, who: 0 | 1): Gear[] {
  return body.gear.filter((g) => g.owner === who && !printsKeyword(g.cardId, "cannot-unattach"));
}

/** Take a card off the board to its owner's Discard (or onto `attachTo`), with its gear. */
export function leaveBoard(s: GameState, t: Inst, attachTo?: Inst) {
  const c = defOf(t);
  const owner = s.players[t.owner]!;
  if (t.loc === "nomster") {
    const cost = c.dp ?? c.callingCost ?? 0;
    owner.dpFree = Math.min(owner.dpMax ?? MAX_DP_IN_PLAY, owner.dpFree + cost);
  }
  if (attachTo) {
    const hex = attachTo.owner !== t.owner && printsKeyword(t.cardId, "attaches-to-enemy");
    addGear(s, attachTo, t.cardId, t.owner, hex ? "hex" : "equipped");
  } else if (!c.virtual) owner.discard.push(t.cardId); // A Token leaves play to nowhere.
  // Rulebook p.11: cards under a Transformation follow it.
  owner.discard.push(...(t.under ?? []));
  // Rulebook p.vi: a card leaving goes with its Equipped and Packed Items.
  discardGear(s, t.gear);
  s.inst = s.inst.filter((x) => x.id !== t.id);
  leftPlay(s, t.id);
  // A card that has left play no longer holds your other Allies back.
  if (s.activeAlly === t.id) s.activeAlly = null;
}

/** An attached card is Released: off its bearer to its controller's Discard; a Food resolves (p.11). */
export function releaseGear(s: GameState, body: Inst, g: Gear, hold = false): Job[] {
  const jobs = collectGear(s, "RELEASE", body, g);
  body.gear = body.gear.filter((x) => x !== g);
  discardGear(s, [g]);
  log(s, `${card(g.cardId).name} is released${hold ? " as a Response" : ""}.`);
  if (!hold) pushJobs(s, jobs);
  return jobs;
}

export function releaseBody(s: GameState, t: Inst, attachTo?: Inst) {
  const jobs = collect(s, "RELEASE", t);
  leaveBoard(s, t, attachTo);
  log(s, `${defOf(t).name} is released.`);
  pushJobs(s, jobs);
}

/**
 * What it costs to Attach card `c` to `t`: its Calling Cost, 1 XP less for an Item Called targeting a card
 * with Genius (p.23), and 1 XP less for a Companion Attaching to a card that says so (Tamer T). Never below 0.
 */
export function attachCost(s: GameState, c: CardDef, t: Inst): number {
  let cost = c.callingCost ?? 0;
  // "May be Called into Play for 1XP if the target is a card named 'Zoe'" (Zoe's Holo Ring): an alternate cost, which
  // nothing reduces (owner ruling 2026-12-02). The explorer pays the cheaper of it and the reduced Calling Cost.
  const alt = (c.abilities ?? []).filter((a) => a.kind === "call-cost" && fits(a.onto, t, s)).map((a) => (a as { cost: number }).cost);
  // "Artifacts and Mods cost 1 less to Call into this Sector" (Cliffview Labs): Attached to a card standing there.
  if (c.type === "item" && ["artifact", "mod"].some((x) => isType(c, x)) && hasKeyword(s, t, "artifacts-mods-cost-less")) cost -= 1;
  if (c.type === "item" && genes(s, t).includes("genius")) cost -= 1;
  if (printsKeyword(c.id, "companion") && hasKeyword(s, t, "companion-discount")) cost -= 1;
  return Math.min(Math.max(0, cost), ...alt);
}

/**
 * Keep each explorer's DP in step with their Maximum DP: 6 while they have a card in play that says so (Zara Deena
 * at Lvl.3, owner ruling 2026-12-02), else 5. DP free rises or falls by the change.
 */
export function syncMaxDp(s: GameState): void {
  for (const p of s.players) {
    const max = MAX_DP_IN_PLAY + (s.inst.some((i) => i.owner === p.id && (i.loc === "party" || i.loc === "nomster") && hasKeyword(s, i, "max-dp-six")) ? 1 : 0);
    const was = p.dpMax ?? MAX_DP_IN_PLAY;
    if (max !== was) {
      p.dpFree += max - was;
      p.dpMax = max;
      log(s, `${p.name}'s Maximum DP is now ${max}.`);
    }
  }
}
