// Turn flow (rulebook p.07-08): KOs, Waking, the phases, End of Turn, and the win check.
// Split out of engine.ts in K10 with no change in behaviour.
import { endOfTurn } from "./effects.ts";
import { sectorRules } from "./board.ts";
import { note } from "./journal.ts";
import { IN_PLAY, carried, fits, inReach, stat } from "./stats.ts";
import { MAX_XP, type GameState, type Inst, type Job, type Phase } from "./types.ts";
import { collect, job, pushJobs } from "./events.ts";
import { card } from "../data/cards.ts";
import { leaveBoard } from "./gear.ts";
import { bossOf, currentHearts, defOf, genesOf, keyTaken, lines, log, partyOf } from "./query.ts";
import { boostAp, hunterXp } from "./genes.ts";
import { ask, askDiscard } from "./choices.ts";
import { heartlinked } from "./combat.ts";
import { draw } from "./setup.ts";

/**
 * `killer`: the explorer who gains the XP Prize, or null when nobody does. `by`: the card that did the KO, whose
 * SLAYER lines then trigger ("whenever this card K.O.'s another card", p.19); unset when no card did (an Event).
 */
/**
 * `by`: the card that made the KO, for SLAYER. `credit`: the card Hunter and Boost count it for (owner ruling 2026-12-05:
 * every Enemy KO the card makes, a Defense Mechanism kill included, which still triggers no SLAYER); `by` unless given.
 */
/** Combat is over: pay the XP Prizes it earned (rulebook p.14: "at the end of Combat"). */
export function endCombat(s: GameState) {
  const prizes = s.combat?.prizes ?? [];
  s.combat = null;
  for (const p of prizes) {
    const pl = s.players[p.who]!;
    pl.xp = Math.min(MAX_XP, pl.xp + p.xp);
  }
}

export function ko(s: GameState, t: Inst, killer: 0 | 1 | null, by?: Inst, credit: Inst | undefined = by) {
  koMany(s, [t], killer, by, credit);
}

/** Cards KO'd at the same moment: their KO'd triggers, and the SLAYER triggers of the card that did it, as one batch. */
export function koMany(s: GameState, ts: Inst[], killer: 0 | 1 | null, by?: Inst, credit: Inst | undefined = by) {
  const jobs: Job[] = [];
  // Heartlink (owner ruling 2026-12-02): when one of the pair is KO'd, the other is KO'd too, giving no XP Prize.
  const linked: Inst[] = [];
  for (const t of ts) {
    if (!s.inst.includes(t)) continue;
    const c = defOf(t);
    log(s, `${c.name} is KO'd.`);
    note(s, { type: "ko", target: t.id, cardId: t.cardId, killer });
    jobs.push(...collect(s, "KO", t));
    // Owner ruling 2026-12-02: SLAYER is only for KOs of Enemies (not an Ally, not a Relic, which is neither).
    if (by && by !== t && s.inst.includes(by) && t.owner !== by.owner && t.loc !== "relic") {
      const slay = collect(s, "SLAYER", by, t);
      if (slay.length) note(s, { type: "slayer", by: by.id, target: t.id });
      jobs.push(...slay);
    }
    if (t.loc === "boss") {
      s.winner = (t.owner ^ 1) as 0 | 1;
      s.phase = "game_over";
      return;
    }
    // Hunter and Boost (p.iii; owner ruling 2026-12-05): every Enemy KO the card makes. A Relic is not an Enemy.
    if (credit && credit !== t && s.inst.includes(credit) && t.owner !== credit.owner && t.loc !== "relic") {
      const g = genesOf(s, credit);
      const xp = hunterXp(g);
      if (xp) {
        note(s, { type: "gene", gene: "hunter", who: credit.id });
        const k = s.players[credit.owner]!;
        k.xp = Math.min(MAX_XP, k.xp + xp);
        log(s, "Hunter: +1 XP.");
      }
      if (boostAp(g)) note(s, { type: "gene", gene: "boost", who: credit.id });
      credit.ap += boostAp(g);
    }
    // Rulebook p.14: the XP Prize is only live in the Nomster Lane, and is given at the end of Combat (owner ruling
    // 2026-12-05); a KO outside Combat pays it at once.
    if (c.xpWhenKilled && t.loc === "nomster" && killer !== null && killer !== t.owner) {
      if (s.combat) (s.combat.prizes ??= []).push({ who: killer, xp: c.xpWhenKilled });
      else {
        const k = s.players[killer]!;
        k.xp = Math.min(MAX_XP, k.xp + c.xpWhenKilled);
      }
    }
    const toHand = koReturnsToHand(s, t);
    const partner = heartlinked(s, t);
    if (partner && !ts.includes(partner)) linked.push(partner);
    leaveBoard(s, t);
    if (toHand) {
      // Sword Head's Arena: "If a card named 'Swordhead' is KO'd while here, Return it to their owner's hand."
      const pl = s.players[t.owner]!;
      const ix = pl.discard.lastIndexOf(t.cardId);
      if (ix >= 0) pl.hand.push(...pl.discard.splice(ix, 1));
      log(s, `${c.name} returns to ${pl.name}'s hand (${toHand}).`);
    }
  }
  pushJobs(s, jobs);
  const fall = linked.filter((x) => s.inst.includes(x));
  if (fall.length) {
    for (const x of fall) log(s, `Heartlink: ${card(x.cardId).name} falls with its pair.`);
    koMany(s, fall, null);
  }
}

/** A card in play whose line returns `t` to its owner's hand when it is KO'd here; that card's name, or undefined. */
function koReturnsToHand(s: GameState, t: Inst): string | undefined {
  for (const x of s.inst) {
    if (x === t || !IN_PLAY.has(x.loc) || currentHearts(s, x) <= 0) continue;
    for (const l of carried(x, s)) {
      const a = l.a;
      if (a.kind === "keyword" && a.keyword === "ko-to-hand" && fits(a.scope, t, s) && inReach(s, x, t, a.scope.where)) return l.from.name;
    }
  }
  return undefined;
}

export function wake(s: GameState, who: 0 | 1) {
  for (const i of s.inst.filter((x) => x.owner === who && (x.loc === "party" || x.loc === "nomster" || x.loc === "boss"))) {
    i.resting = false;
    i.enteredThisTurn = false;
    i.attackedThisTurn = false;
    i.attacksDeclared = 0;
    i.actedThisTurn = false;
    if (defOf(i).baseAP != null) i.ap = stat(s, i, "ap");
  }
  s.activeAlly = null;
}

export function beginWaking(s: GameState, who: 0 | 1) {
  s.active = who;
  s.phase = "waking";
  wake(s, who);
  // Owner ruling 2026-11-29: only the game's very first turn skips the draw.
  if (s.firstTurnDrawSkip[who]) {
    s.firstTurnDrawSkip = [false, false];
  } else {
    draw(s.players[who]!, 1);
  }
  log(s, `${s.players[who]!.name} — waking.`);
}

export function advance(s: GameState) {
  const p = s.players[s.active]!;
  if (s.phase === "start") {
    beginWaking(s, s.active);
    return;
  }
  if (s.phase === "waking") {
    s.phase = "party";
    return;
  }
  if (s.phase === "end") {
    log(s, `${p.name} ends the turn.`);
    endOfTurn(s);
    const next = (s.active ^ 1) as 0 | 1;
    s.turn += 1;
    s.active = next;
    s.nomsterCalled = false;
    s.phase = "start";
    log(s, `${s.players[next]!.name} — START OF TURN.`);
    startOfTurn(s, next);
    return;
  }
  const order: Phase[] = ["party", "nomster", "last_call", "end"];
  const ix = order.indexOf(s.phase);
  if (ix >= 0 && ix < order.length - 1) {
    s.phase = order[ix + 1]!;
    // The lock onto one active Ally ends with the phase (owner ruling 2026-12-05).
    s.activeAlly = null;
    // Belmonti's Arcanum: "Discard 1 at the end of your turn": its owner, once for each such Sector.
    if (s.phase === "end") {
      const n = p.sectors.filter((_, k) => (card(sectorRules(s, p.id, k)).abilities ?? []).some((a) => a.kind === "keyword" && a.keyword === "end-discard")).length;
      if (n) askDiscard(s, p.id, "Belmonti's Arcanum", Math.min(n, p.hand.length));
    }
  }
}

export function checkWin(s: GameState) {
  if (s.winner !== null) return;
  for (const who of [0, 1] as const) {
    const b = bossOf(s, who);
    if (b && currentHearts(s, b) <= 0) {
      s.winner = (who ^ 1) as 0 | 1;
      s.phase = "game_over";
      log(s, `${s.players[s.winner]!.name} KOs the boss.`);
    }
    // Not while an effect is still resolving: Tag Team empties the Party for a moment before its Call.
    const settled = !s.queue.length && !s.stack.length;
    if (settled && s.revealed && partyOf(s, who).length === 0 && s.phase !== "starter" && s.phase !== "mulligan") {
      if (lastAcorns(s, who)) continue;
      const other = (who ^ 1) as 0 | 1;
      s.winner = other;
      s.phase = "game_over";
      log(s, `${s.players[other]!.name} wipes the enemy party.`);
    }
  }
}

/**
 * The Last 3 Acorns (160): instead of losing to a Party wipe, its explorer Releases it and Searches and Calls a Champion
 * from their deck into any space of their Party Lane. True if it saved them (a decision may now be waiting).
 */
function lastAcorns(s: GameState, who: 0 | 1): boolean {
  const relic = s.inst.find((x) => x.owner === who && x.loc === "relic" && currentHearts(s, x) > 0 && lines(s, x, "keyword").some((l) => l.a.keyword === "last-acorns"));
  if (!relic) return false;
  leaveBoard(s, relic);
  log(s, `${s.players[who]!.name} does not lose: The Last 3 Acorns is Released.`);
  const pl = s.players[who]!;
  const champs = [...new Set(pl.deck.filter((id) => card(id).type === "champion" && (card(id).hearts ?? 0) > 0 && !keyTaken(s, who, card(id))))];
  if (!champs.length) {
    log(s, `${pl.name} has no Champion in the deck to Call.`);
    return false;
  }
  ask(s, who, "The Last 3 Acorns: Search and Call which Champion?", champs.map((id) => ({ label: `Call ${card(id).name}`, value: id })), { do: "acorns-champion", ctx: { who } });
  return true;
}

/**
 * The start of `who`'s turn (rulebook p.08): the START lines of their cards in play, then of the Sectors they own
 * (owner ruling 2026-12-02: a Sector's START is its owner's). A Sector's line speaks for that explorer's Boss.
 */
export function startOfTurn(s: GameState, who: 0 | 1): void {
  // Digger (p.23): Digging lasts "until their controller's next turn".
  for (const i of s.inst) if (i.owner === who && i.digging) i.digging = false;
  const jobs: Job[] = [];
  for (const i of s.inst.filter((x) => x.owner === who && (x.loc === "party" || x.loc === "nomster" || x.loc === "boss"))) jobs.push(...collect(s, "START", i));
  // The card the Sector's line speaks for: the explorer's Boss, else any card of theirs in play.
  const boss = bossOf(s, who) ?? s.inst.find((x) => x.owner === who && (x.loc === "party" || x.loc === "nomster"));
  if (boss) {
    for (let index = 0; index < s.players[who]!.sectors.length; index++) {
      const id = sectorRules(s, who, index);
      for (const a of card(id).abilities ?? []) if (a.kind === "trigger" && a.on === "START") jobs.push(job(s, who, id, "START", boss, a.do));
    }
  }
  pushJobs(s, jobs);
}
