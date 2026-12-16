// Applying an action: the entry point, and one case per action type.
// Split out of engine.ts in K10 with no change in behaviour.
import { card } from "../data/cards.ts";
import { describeSpace, laneOf, sectorAt, sectorOf, sectorRules } from "./board.ts";
import { shuffle } from "./rng.ts";
import { bump, endAttack, rested } from "./effects.ts";
import { MAX_DP_IN_PLAY, MAX_XP, STARTING_HAND, type GameAction, type GameState, type Inst } from "./types.ts";
import { answer, ask, askBottom, askOverUtility } from "./choices.ts";
import { advanceCombat } from "./combat.ts";
import { actionResolved, called, collectGear, emit, entering, job, pushJobs } from "./events.ts";
import { addGear, attachCost, leaveBoard, syncMaxDp, releasable, releaseBody, releaseGear, returnToHand, transformDp } from "./gear.ts";
import { getLegalActions, moveSpaces, movesTaken, offered } from "./legal.ts";
import { boardEvents, note } from "./journal.ts";
import { hasKeyword, heartsMayFall, moveAt, readOnly } from "./stats.ts";
import { activateLine, callSpaces, clone, currentHearts, defOf, genesOf, isChampion, isPathfinder, log, mustInst, rival, roll, takeFromHand, warpLine } from "./query.ts";
import { afterResponse, cancelledOnDeclare, declare, handTo, openWindow, passWindow, resolveDeclared, resolveResponses } from "./respond.ts";
import { draw, spawn } from "./setup.ts";
import { nomsterOn } from "./reach.ts";
import { advance, checkWin, ko, koMany, startOfTurn } from "./turn.ts";

export function applyAction(s: GameState, a: GameAction): GameState {
  if (!offered.get(s)?.has(a)) {
    const legal = getLegalActions(s);
    if (!legal.some((x) => sameAction(x, a))) return s;
  }
  const n = clone(s);
  n.events = [];
  // An Attack made off turn by a trigger (Sword Head): when it is over, play goes back to whoever's turn it is.
  const resume = n.combat?.resume;
  run(n, a);
  if (resume != null && !n.combat) handTo(n, resume);
  shrinkKO(n);
  syncMaxDp(n);
  settleRewrites(n);
  releaseOverDp(n);
  stopDigging(n);
  checkWin(n);
  n.events.push(...boardEvents(s, n));
  return n;
}

/**
 * An explorer whose Nomsters hold more DP than their Maximum (Zara Deena left play or lost Lvl.3) must Release
 * Nomsters until they hold no more than it (owner ruling 2026-12-02). One at a time, their choice; after each
 * Release this runs again and asks again while they are still over.
 */
/** A rewrite lasts "until this card leaves": its card left play, or the Sector it rewrote (reading). */
export function settleRewrites(s: GameState) {
  if (!s.rewrites?.length) return;
  s.rewrites = s.rewrites.filter((r) => {
    const src = s.inst.find((x) => x.id === r.source);
    const at = src && (src.loc === "relic" ? src.sector : sectorOf(s, src));
    const keep = !!at && at.owner === r.owner && at.index === r.index;
    if (!keep) log(s, `${card(s.players[r.owner]!.sectors[r.index]!).name} has its own effects again.`);
    return keep;
  });
  if (!s.rewrites.length) delete s.rewrites;
}

export function releaseOverDp(s: GameState) {
  if (s.winner !== null) return;
  for (const p of s.players) {
    if (p.dpFree >= 0 || s.queue.some((q) => q.then.do === "release-over-dp" && q.who === p.id)) continue;
    const noms = s.inst.filter((i) => i.owner === p.id && i.loc === "nomster");
    const max = p.dpMax ?? MAX_DP_IN_PLAY;
    ask(
      s,
      p.id,
      `Your Nomsters hold ${max - p.dpFree} DP, over your Maximum of ${max}: Release a Nomster`,
      noms.map((i) => ({ label: `Release ${card(i.cardId).name}`, value: i.id })),
      { do: "release-over-dp", ctx: {} },
    );
  }
}

/**
 * A card whose hearts drop to the damage it has taken is KO'd at once: an "X" total shrinking (owner ruling
 * 2026-11-29), or a heart bonus ending (leaving Dino Mart, an Item coming off). Nobody gains its XP Prize.
 * A Boss at 0 hearts is the win check's.
 */
export function shrinkKO(s: GameState) {
  // Only read while looking (K14: stats remembered for the look).
  // Relics too (owner ruling 2026-12-06): a body at 0 hearts never survives, and a Relic is a body.
  // Only the cards whose hearts can have fallen (stats.ts heartsMayFall): not every card's whole stack, every action.
  const gone = readOnly(() => s.inst.filter((i) => (i.loc === "party" || i.loc === "nomster" || i.loc === "relic") && heartsMayFall(s, i) && currentHearts(s, i) <= 0));
  if (gone.length) koMany(s, gone, null);
}

export function sameAction(a: GameAction, b: GameAction): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export function run(s: GameState, a: GameAction) {
  const p = s.players[s.active]!;
  if (cancelledOnDeclare(s, a)) return;
  switch (a.type) {
    case "roll_order": {
      // Rulebook p.06: roll; the higher roll chooses. A tie rolls again.
      do s.rolls = [roll(s), roll(s)];
      while (s.rolls[0] === s.rolls[1]);
      s.phase = "choose_first";
      const hi = s.rolls[0] > s.rolls[1] ? 0 : 1;
      s.active = hi as 0 | 1;
      log(s, `${s.players[0]!.name} rolled ${s.rolls[0]}, ${s.players[1]!.name} rolled ${s.rolls[1]}.`);
      return;
    }
    case "choose_first": {
      s.first = a.player;
      s.active = a.player;
      for (const pl of s.players) draw(pl, STARTING_HAND);
      s.phase = "mulligan";
      log(s, `${s.players[a.player]!.name} goes first. Draw ${STARTING_HAND}.`);
      return;
    }
    case "mulligan": {
      p.mulligans += 1;
      p.deck.push(...p.hand);
      p.hand = [];
      p.deck = shuffle(p.deck, s.seed + 100 + p.id * 9 + p.mulligans);
      draw(p, STARTING_HAND);
      log(s, `${p.name} mulligans (${p.mulligans}).`);
      // Rulebook p.06: bottom 1 card per mulligan this game. The explorer picks which.
      askBottom(s, p.id, Math.min(p.mulligans, p.hand.length));
      return;
    }
    case "keep_hand": {
      p.kept = true;
      s.phase = "starter";
      log(s, `${p.name} keeps.`);
      return;
    }
    case "choose_starter": {
      takeFromHand(p, a.cardId);
      // Owner rulings 2026-11-29: the starter does not enter play Resting, and stands at the Entrance.
      const inst = spawn(s, a.cardId, p.id, "party", 0, {
        resting: false,
        ap: card(a.cardId).baseAP ?? 0,
        space: -1,
        enteredThisTurn: false,
      });
      p.starter = a.cardId;
      log(s, `${p.name} starts ${card(a.cardId).name} at the Entrance in party 1.`);
      const other = s.players[(p.id ^ 1) as 0 | 1]!;
      if (!other.kept) {
        s.active = other.id;
        s.phase = "mulligan";
      } else if (!other.starter) {
        s.active = other.id;
        s.phase = "starter";
      } else {
        s.phase = "reveal";
        s.active = s.first ?? 0;
      }
      void inst;
      return;
    }
    case "ack_reveal": {
      s.revealed = true;
      s.turn = 1;
      s.active = s.first ?? 0;
      s.phase = "start";
      log(s, "Sectors and bosses revealed. START OF TURN.");
      startOfTurn(s, s.active);
      return;
    }
    case "pass_phase": {
      // Owner ruling 2026-12-06: if a Champion is still on the Entrance and could not Move, the
      // phase may end so the game does not soft-lock. Flag it in the log.
      if (s.phase === "party") {
        for (const i of s.inst) {
          if (i.owner === s.active && i.loc === "party" && i.space < 0 && !i.resting)
            log(s, `${card(i.cardId).name} ends the Party phase still on the Entrance.`);
        }
      }
      advance(s);
      return;
    }
    case "call": {
      // Paid for now; the card takes its place when the Call's Response window closes (owner ruling 2026-12-05).
      const c = card(a.cardId);
      takeFromHand(p, a.cardId);
      if (a.dest === "party") {
        let space = -1;
        if (a.returnAlly) space = returnToHand(s, mustInst(s, a.returnAlly)).space;
        p.xp -= c.callingCost ?? 0;
        log(s, `${p.name} calls ${c.name}.`);
        declare(s, { ...a, space }, p.id);
        return;
      }
      const cost = c.dp ?? c.callingCost ?? 0;
      p.dpFree -= cost;
      const space = a.space ?? callSpaces(s, p.id, a.cardId)[0];
      if (space == null) return;
      s.nomsterCalled = true;
      log(s, `${p.name} calls ${c.name}.`);
      declare(s, { ...a, space }, p.id);
      return;
    }
    case "call_relic": {
      const c = card(a.cardId);
      takeFromHand(p, a.cardId);
      p.xp -= c.callingCost ?? 0;
      const body = spawn(s, a.cardId, p.id, "relic", a.index, { resting: false, sector: { owner: a.sectorOwner, index: a.index } });
      log(s, `${p.name} calls ${c.name} under ${s.players[a.sectorOwner]!.name} S${a.index + 1}.`);
      called(s, body);
      return;
    }
    case "attach": {
      const c = card(a.cardId);
      takeFromHand(p, a.cardId);
      const t = mustInst(s, a.targetId);
      p.xp -= attachCost(s, c, t);
      if (c.type === "item" && genesOf(s, t).includes("genius")) note(s, { type: "gene", gene: "genius", who: t.id });
      const g = addGear(s, t, a.cardId, p.id, c.type === "item" ? "equipped" : "companion");
      log(s, `${c.name} attaches to ${card(t.cardId).name}${g.role === "companion" ? " as a Companion" : ""}.`);
      pushJobs(s, collectGear(s, "CALL", t, g));
      return;
    }
    case "transform": {
      // Rulebook p.11: the form goes on top and replaces the card; damage and Rest stay.
      const c = card(a.cardId);
      takeFromHand(p, a.cardId);
      const t = mustInst(s, a.targetId);
      if (t.loc === "nomster") {
        // A Nomster's Transformation: the Nomster action, and DP up to the form's.
        p.dpFree -= transformDp(t, c);
        s.nomsterCalled = true;
      } else p.xp -= c.callingCost ?? 0;
      const was = card(t.cardId).name;
      t.under = [...(t.under ?? []), t.cardId];
      t.cardId = a.cardId;
      t.hearts = c.hearts ?? t.hearts;
      // Owner ruling 2026-11-29: AP resets to the form's printed AP, and the level is lost.
      t.ap = c.baseAP ?? 0;
      t.level = 0;
      log(s, `${was} transforms into ${c.name}.`);
      if (currentHearts(s, t) <= 0) {
        ko(s, t, null);
        return;
      }
      emit(s, "CALL", t);
      // Owner ruling 2026-12-03: a form printing less Utility than the card under it: Release the extra Items.
      askOverUtility(s, t);
      return;
    }
    case "call_event": {
      const c = card(a.cardId);
      takeFromHand(p, a.cardId);
      p.xp -= c.callingCost ?? 0;
      log(s, `${p.name} plays ${c.name}.`);
      // The Event's text resolves now, then it goes to the Discard (drain). It has no body, so its job speaks from a blank card.
      const line = (c.abilities ?? []).find((x) => x.kind === "event");
      if (line?.kind !== "event") p.discard.push(a.cardId);
      else {
        const nobody: Inst = {
          id: "", cardId: a.cardId, owner: p.id, loc: "discard", slot: -1, space: -1, hearts: 0, damage: 0, ap: 0,
          resting: false, level: 0, stunned: false, gear: [], attackedThisTurn: false, attacksDeclared: 0, enteredThisTurn: false,
        };
        pushJobs(s, [job(s, p.id, a.cardId, "EVENT", nobody, line.do)]);
      }
      return;
    }
    case "declare_move": {
      // Declare the Move (its AP is spent), then decide how to spend the movement. A Sector's MOVE line resolves when the
      // Move resolves, after any Responses to it (rulebook p.15; owner ruling 2026-12-11, replacing 2026-12-02's "on the
      // declaration"): see resolveDeclared.
      const i = mustInst(s, a.instId);
      i.actedThisTurn = true;
      i.ap -= 1;
      s.activeAlly = i.id;
      log(s, `${card(i.cardId).name} declares a Move.`);
      s.moveLinePending = i.id;
      if (s.inst.includes(i) && currentHearts(s, i) > 0 && moveSpaces(s, i).length) {
        s.moveAllow = moveAt(s, i, i.space);
        s.moving = i.id;
        s.moveSteps = 0;
        s.moveFrom = i.space;
      }
      return;
    }
    case "end_move": {
      // Owner, 2026-12-09: a card may stop before its points run out; the points left are lost.
      const i = s.inst.find((x) => x.id === a.instId);
      const from = s.moveFrom ?? i?.space ?? -1;
      // Stopped before a step: no Move resolved, so no MOVE line.
      delete s.moveLinePending;
      delete s.moveAllow;
      delete s.moving;
      delete s.moveSteps;
      delete s.moveFrom;
      if (!i) return;
      // Out of points on a space another of its explorer's Nomsters holds: back to the last free space it walked through.
      if (i.loc === "nomster") {
        const back = i.space > from ? -1 : 1;
        while (i.space !== from && nomsterOn(s, i.owner, i.space, i.id)) i.space += back;
      }
      log(s, `${card(i.cardId).name} stops at ${describeSpace(s, laneOf(i), i.space)}.`);
      return;
    }
    case "move": {
      const i = mustInst(s, a.instId);
      const declared = s.moving === i.id;
      // Within a declared Move (owner, 2026-12-09) the walk spends points from the pool, which stays open: the steps
      // already taken are counted before this walk begins.
      if (declared) {
        s.moveSteps = movesTaken(s, i);
        s.moveFrom = i.space;
      }
      if (!declared) {
        i.actedThisTurn = true;
        i.ap -= 1;
        s.activeAlly = i.id;
        // MOVE (p.15): a Sector's MOVE line triggers when this Move resolves, after any Responses (resolveDeclared).
        s.moveLinePending = i.id;
      }
      // Nomkey Lord: "Whenever an Enemy declares a Move into this Sector, Roll a d6; if 5-6, Cancel that Move."
      const into = sectorAt(s, laneOf(i), a.space);
      const from = sectorOf(s, i);
      if (into && (!from || from.k !== into.k)) {
        for (const g of s.inst) {
          if (g.owner === i.owner || g.loc !== "nomster" || currentHearts(s, g) <= 0 || !hasKeyword(s, g, "guard-sector-moves")) continue;
          const at = sectorOf(s, g);
          if (!at || at.owner !== into.owner || at.index !== into.index) continue;
          const r = roll(s);
          log(s, `${card(g.cardId).name} rolls ${r}.`);
          if (r >= 5) s.cancelMove = true;
        }
      }
      if (s.cancelMove) {
        delete s.cancelMove;
        // A cancelled Move ends, pool and all.
        delete s.moving;
        delete s.moveSteps;
        delete s.moveFrom;
        delete s.moveAllow;
        log(s, "The Move does not happen.");
        return;
      }
      if (!s.inst.includes(i) || currentHearts(s, i) <= 0) return;
      declare(s, a, i.owner);
      return;
    }
    case "warp": {
      const i = mustInst(s, a.instId);
      i.actedThisTurn = true;
      i.ap -= warpLine(s, i)?.cost.ap ?? 1;
      i.space = a.space;
      s.activeAlly = i.id;
      log(s, `${card(i.cardId).name} warps to ${describeSpace(s, laneOf(i), a.space)}.`);
      actionResolved(s, i, entering(s, i));
      return;
    }
    case "attack": {
      const i = mustInst(s, a.instId);
      i.actedThisTurn = true;
      const t = mustInst(s, a.targetId);
      i.ap -= 1;
      s.activeAlly = i.id;
      s.combat = { attackerId: i.id, targetId: t.id, step: "response", qrAfter: false, priority: t.owner };
      note(s, { type: "attack", attacker: i.id, target: t.id });
      // Flying, Reach and Long Range at work: an Attack on a flier, or into the next Sector.
      {
        const ga = genesOf(s, i);
        const fa = sectorOf(s, i);
        const fb = sectorOf(s, t);
        if (fa && fb && (fa.owner !== fb.owner || fa.index !== fb.index) && ga.includes("long-range")) note(s, { type: "gene", gene: "long-range", who: i.id });
        else if (genesOf(s, t).includes("flying")) note(s, { type: "gene", gene: ga.includes("flying") ? "flying" : "reach", who: i.id });
      }
      endAttack(s);
      // Lines that trigger as the Attack is declared (owner ruling 2026-12-02: Beta 3, Dino Wolf).
      emit(s, "DECLARE", i, t);
      // "If this card Attacks the same target 2X on your turn": counted as each Attack is declared; its line triggers
      // when the second one hits (owner ruling 2026-12-02, combat.ts).
      bump(s, `turn:attacks:${i.id}:${t.id}`);
      // Rulebook p.13: the Response Window starts with the Defender.
      s.active = t.owner;
      log(s, `${card(i.cardId).name} declares Attack on ${card(t.cardId).name}.`);
      return;
    }
    case "pass_combat": {
      // Rulebook p.16: the window closes when both explorers pass in a row.
      const cbt = s.combat;
      if (cbt && cbt.step === "response" && !cbt.closed) {
        const attacker = s.inst.find((x) => x.id === cbt.attackerId)?.owner ?? rival(cbt.priority ?? s.active);
        if (!passWindow(s, cbt, attacker)) return;
        cbt.closed = true;
        resolveResponses(s, cbt);
        // A Response may have cancelled the Attack, or left a decision to answer first.
        if (!s.combat || s.queue.length) return;
      }
      advanceCombat(s);
      return;
    }
    case "pass_response": {
      const w = s.window;
      if (!w || !passWindow(s, w, w.actor)) return;
      s.window = null;
      s.active = w.actor;
      resolveResponses(s, w);
      resolveDeclared(s, w.action);
      return;
    }
    case "activate": {
      const i = mustInst(s, a.instId);
      i.actedThisTurn = true;
      const line = activateLine(s, i, a);
      if (!line) return;
      i.ap -= line.a.cost.ap;
      s.activeAlly = i.id;
      declare(s, a, i.owner);
      return;
    }
    case "tame": {
      // Döka the Wild: pay XP equal to the Dino's Calling Cost; it leaves play and Attaches to Döka as a Companion.
      const i = mustInst(s, a.instId);
      const t = mustInst(s, a.targetId);
      const c = card(t.cardId);
      p.xp -= c.callingCost ?? 0;
      bump(s, `game:tame:${i.id}`);
      const from = t.owner;
      leaveBoard(s, t);
      const pl = s.players[from]!;
      const ix = pl.discard.lastIndexOf(t.cardId);
      if (ix >= 0) pl.discard.splice(ix, 1);
      i.gear.push({ id: `g${s.nextInst++}`, cardId: t.cardId, owner: p.id, role: "companion", ...(from !== p.id ? { home: from } : {}) });
      log(s, `${card(i.cardId).name} takes ${c.name} as a Companion.`);
      return;
    }
    case "dig": {
      // Owner ruling 2026-12-07: no Dig on the Entrance. applyAction only reaches here when
      // getLegalActions offered the Dig; legal.ts uses the existing space < 0 Entrance gate.
      const i = mustInst(s, a.instId);
      i.digging = true;
      note(s, { type: "gene", gene: "digger", who: i.id });
      log(s, `${card(i.cardId).name} Digs.`);
      emit(s, "DIG", i);
      return;
    }
    case "sector_activate": {
      // "Once per game, Active Explorer may …": the line belongs to the Sector; once per game for each explorer.
      const id = sectorRules(s, a.sectorOwner, a.index);
      const line = (card(id).abilities ?? []).find((x) => x.kind === "activate");
      const anchor = s.inst.find((x) => x.owner === p.id && (x.loc === "boss" || x.loc === "party" || x.loc === "nomster"));
      if (!line || line.kind !== "activate" || !anchor) return;
      if (line.once) bump(s, sectorOnceKey(a.sectorOwner, a.index, p.id, line.once));
      p.xp -= line.cost.xp ?? 0;
      log(s, `${p.name} uses ${card(id).name}.`);
      const j = job(s, p.id, id, "ACTIVATE", anchor, line.do);
      j.sector = { owner: a.sectorOwner, index: a.index };
      pushJobs(s, [j]);
      return;
    }
    case "rest": {
      const i = mustInst(s, a.instId);
      i.resting = true;
      i.ap = 0;
      i.stunned = false;
      rested(s, i.id);
      // Resting another Ally leaves the lock where it is (owner ruling 2026-12-05).
      if (s.activeAlly === i.id) s.activeAlly = null;
      const c = defOf(i);
      // Only a Party member makes XP on Rest: a Pathfinder Called as a Nomster is a Nomster (p.9, p.13; owner ruling 2026-12-05).
      if (i.loc === "party" && (isChampion(c) || isPathfinder(c))) {
        const gain = c.callingCost ?? 0;
        p.xp = Math.min(MAX_XP, p.xp + gain);
        log(s, `${c.name} rests. +${gain} XP (pool ${p.xp}).`);
      } else {
        log(s, `${c.name} rests.`);
      }
      emit(s, "REST", i);
      return;
    }
    case "level_up": {
      const i = mustInst(s, a.instId);
      const c = defOf(i);
      p.xp -= c.callingCost ?? 0;
      // A Level-Up can be responded to (owner, 2026-12-11, rulebook p.11 and p.vi: its effects "resolve after paying the
      // cost and resolving any Responses"): paid now, levelled when the window closes (respond.ts, levelUp).
      log(s, `${p.name} pays ${c.callingCost ?? 0} XP to Level-Up ${c.name}.`);
      declare(s, a, p.id);
      return;
    }
    case "swap": {
      const i = mustInst(s, a.instId);
      i.actedThisTurn = true;
      i.ap -= 1;
      s.activeAlly = i.id;
      const eq = i.gear.find((x) => x.cardId === a.cardId && x.role === "equipped");
      const pk = i.gear.find((x) => x.cardId === a.with && x.role === "packed");
      if (eq && pk) {
        eq.role = "packed";
        pk.role = "equipped";
      }
      log(s, `${card(i.cardId).name} swaps ${card(a.cardId).name} (now Packed) for ${card(a.with).name} (now Equipped).`);
      actionResolved(s, i);
      return;
    }
    case "release": {
      const i = mustInst(s, a.instId);
      if (a.cardId) {
        const g = releasable(i, p.id).find((x) => x.cardId === a.cardId);
        // Inside a Response window this Release is a Response: its effect waits for the window to close.
        const w = openWindow(s);
        if (g && w) (w.pending ??= []).push(releaseGear(s, i, g, true));
        else if (g) releaseGear(s, i, g);
        afterResponse(s, p.id);
        return;
      }
      releaseBody(s, i);
      return;
    }
    case "choose": {
      answer(s, a.index);
      return;
    }
  }
}

/** The counter behind a Sector's "Once per game" line, for one explorer. */
export function sectorOnceKey(owner: 0 | 1, index: number, who: 0 | 1, once: "game" | "turn" = "game"): string {
  return `${once}:sector:${owner}:${index}:${who}`;
}


/**
 * "Disabling Digger stops Digging" (p.23): a stun, Disable Genetics, or a Sector that says "Disable Digger while
 * Local" (owner ruling 2026-12-02: that line wins over "Ignore Regional Effects while Digging").
 */
export function stopDigging(s: GameState): void {
  for (const i of s.inst.filter((x) => x.digging)) {
    i.digging = false;
    const still = genesOf(s, i).includes("digger");
    i.digging = still;
    if (!still) log(s, `${card(i.cardId).name} stops Digging.`);
  }
}
