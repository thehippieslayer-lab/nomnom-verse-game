// Turn flow (rulebook p.07-08): KOs, Waking, the phases, End of Turn, and the win check.
// Split out of engine.ts in K10 with no change in behaviour.
import { endOfTurn } from "./effects.ts";
import { sectorRules } from "./board.ts";
import { stat } from "./stats.ts";
import { type GameState, type Job, type Phase } from "./types.ts";
import { collect, job, pushJobs } from "./events.ts";
import { card } from "../data/cards.ts";
import { leaveBoard } from "./gear.ts";
import { bossOf, currentHearts, defOf, keyTaken, lines, log, partyOf } from "./query.ts";
import { ask, askDiscard } from "./choices.ts";
import { draw } from "./setup.ts";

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
