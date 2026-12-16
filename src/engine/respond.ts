// Response windows (rulebook p.16; owner ruling 2026-12-11: the book is right): one window per action, the opposing
// explorer first, then the explorers in turn, as many Responses as they like, until both pass in a row.
// Split out of engine.ts in K10 with no change in behaviour.
import { card } from "../data/cards.ts";
import { describeSpace, laneOf, local, sectorOf, sectorRules } from "./board.ts";
import { IN_PLAY, hasKeyword, moveAt, printsKeyword } from "./stats.ts";
import { hasFlag } from "./effects.ts";
import type { GameAction, GameState, Inst, Job, Respond } from "./types.ts";
import { actionResolved, called, collect, drain, emit, entering, job, pushJobs } from "./events.ts";
import { draw, spawn } from "./setup.ts";
import { nomsterOn } from "./reach.ts";
import { releasable } from "./gear.ts";
import { ON_BOARD, activateLine, currentHearts, defOf, log, rival, roll, warpLine } from "./query.ts";

/** Give the turn to `who`, now or once the waiting decisions are answered. */
export function handTo(s: GameState, who: 0 | 1): void {
  if (s.queue.length) s.queueResume = who;
  else s.active = who;
}

/**
 * What `who` may do as a Response right now: Release an attached card that prints "as a Response".
 * A card that answers a Local Attack needs the Attacker in its bearer's Sector (owner ruling 2026-12-01).
 * The card leaves its bearer when the Response is made; what it does waits on the window's stack.
 */
export function responses(s: GameState, who: 0 | 1): GameAction[] {
  const cbt = s.combat;
  const atk = cbt ? s.inst.find((x) => x.id === cbt.attackerId) : undefined;
  const out: GameAction[] = [];
  for (const body of s.inst) {
    if (!ON_BOARD.has(body.loc)) continue;
    const seen = new Set<string>();
    for (const g of releasable(body, who)) {
      if (seen.has(g.cardId)) continue;
      const near = (x: Inst | undefined) => !!x && (x.id === body.id || local(s, body, x));
      const fits =
        printsKeyword(g.cardId, "response") || (printsKeyword(g.cardId, "response-local-attack") && near(atk));
      if (!fits) continue;
      seen.add(g.cardId);
      out.push({ type: "release", instId: body.id, cardId: g.cardId });
    }
  }
  return out;
}

/** The open Response window, whichever kind it is. */
export function openWindow(s: GameState): { priority?: 0 | 1; passes?: number; pending?: Job[][] } | null {
  if (s.window) return s.window;
  return s.combat && s.combat.step === "response" && !s.combat.closed ? s.combat : null;
}

/**
 * A Response was made (rulebook p.16, owner ruling 2026-12-11): "Each time a Response is declared, the opponent has a
 * chance to respond to it … in alternating order, until there are no further Responses." The chance goes to the other
 * explorer when they have a Response to make; otherwise it stays with this one, who may make more or pass.
 */
export function afterResponse(s: GameState, by: 0 | 1): void {
  const w = openWindow(s);
  if (!w) return;
  w.passes = 0;
  const next = responses(s, rival(by)).length ? rival(by) : by;
  w.priority = next;
  handTo(s, next);
}

/** The window has closed: its Responses resolve first in, last out, all in one go (p.16). */
export function resolveResponses(s: GameState, w: { pending?: Job[][] }): void {
  const waiting = (w.pending ?? []).reverse();
  w.pending = [];
  for (const jobs of waiting) pushJobs(s, jobs);
}

/**
 * The explorer with the chance passes. The window closes when both have passed in a row with no Response between
 * (rulebook p.16, owner ruling 2026-12-11; this replaces 2026-12-01's one chance each). An explorer with nothing to
 * respond with passes without being asked. True when the window closes.
 */
export function passWindow(s: GameState, w: { priority?: 0 | 1; passes?: number }, actor: 0 | 1): boolean {
  const passer = w.priority ?? rival(actor);
  w.passes = (w.passes ?? 0) + 1;
  const other = rival(passer);
  if (w.passes < 2 && responses(s, other).length) {
    w.priority = other;
    s.active = other;
    return false;
  }
  return true;
}

/**
 * A Move or Activate was declared and paid for. It waits in a Response window when either explorer can
 * respond: the other explorer's chance first (rulebook p.16); otherwise it resolves now.
 */
export function declare(s: GameState, a: Respond["action"], actor: 0 | 1): void {
  const first = responses(s, rival(actor)).length ? rival(actor) : responses(s, actor).length ? actor : null;
  if (first === null) {
    resolveDeclared(s, a);
    return;
  }
  s.window = { action: a, actor, priority: first, passes: 0 };
  s.active = first;
  log(s, "Response window.");
}

export function resolveDeclared(s: GameState, a: Respond["action"]): void {
  if (a.type === "call") {
    placeCall(s, a);
    return;
  }
  const i = s.inst.find((x) => x.id === a.instId);
  if (!i) return;
  if (a.type === "level_up") {
    levelUp(s, i);
    return;
  }
  if (a.type === "move") {
    // MOVE (rulebook p.15, owner ruling 2026-12-11): "Effect triggers whenever this card resolves a Move", once per Move,
    // after any Responses to it (p.15: a Trigger whose condition is an Action resolves right after its Responses) and
    // before the card walks, so "Cancel that Move" and a Warp still take the Move's place.
    if (s.moveLinePending === i.id) {
      delete s.moveLinePending;
      pushJobs(s, collect(s, "MOVE", i));
      if (s.cancelMove) {
        delete s.cancelMove;
        delete s.moving;
        delete s.moveSteps;
        delete s.moveFrom;
        delete s.moveAllow;
        log(s, "The Move does not happen.");
        return;
      }
      if (!s.inst.includes(i) || currentHearts(s, i) <= 0) return;
    }
    // Within a declared Move the steps already taken count against the card's move (owner, 2026-12-09).
    walk(s, i, a.space, s.moving === i.id ? (s.moveSteps ?? 0) : 0);
    return;
  }
  const line = activateLine(s, i, a);
  if (!line) return;
  log(s, `${card(i.cardId).name} uses ${line.a.name ?? card(a.cardId).name}.`);
  actionResolved(s, i, [job(s, i.owner, a.cardId, "ACTIVATE", i, line.a.do)]);
}

/**
 * A Move, walked one space at a time (owner rulings 2026-12-06: "steps happen one at a time like walking"; "the first
 * step in is considered entering"). Before each step the card's move is read where it stands (a Sector's move change
 * holds from the step that enters it); each Enemy walked past is Passed. On the first step into a new Sector the walk
 * stops there while that Sector's ENTER lines resolve (Traccoon's AOE, an Enemy Purreocelium or Yokey), then a
 * `walk-on` job carries it on toward `dest`, if it is still in play and has move left. `steps`: spent so far.
 */
export function walk(s: GameState, i: Inst, dest: number, steps: number, start = i.space < 0 ? -1 : i.space, given?: number): void {
  const dir = dest > (i.space < 0 ? -1 : i.space) ? 1 : -1;
  let moved = false;
  // The move this Move has, fixed where it started (owner ruling 2026-12-11: a Sector's move bonus applies from the
  // Sector the Move leaves, for one long Move; entering another Sector on the way does not change it).
  const allow = given ?? (s.moving === i.id && s.moveAllow !== undefined ? s.moveAllow : moveAt(s, i, i.space));
  let last: Job[] = [];
  // A move held at 0 by an effect (Purreocelium: "reduce their move to 0 until the end of turn", an ENTER line that a
  // card passing through sets off) still stops the walk: that is not a Sector's move bonus.
  while (i.space !== dest && steps < allow && !hasFlag(s, i, "move-zero") && currentHearts(s, i) > 0) {
    const from = sectorOf(s, i)?.k;
    const was = i.space < 0 ? -1 : i.space;
    const next = was + dir;
    // "Whenever this card passes an Enemy": an Enemy on the space it steps off and past.
    const passed = s.inst.filter((b) => b.owner !== i.owner && (b.loc === "nomster" || b.loc === "party") && laneOf(b) === laneOf(i) && currentHearts(s, b) > 0 && b.space === was && was !== start);
    i.space = next;
    steps++;
    moved = true;
    // What this step sets off, at one moment, in one batch (owner, 2026-12-15: "Order them together"): the PASS lines
    // for every Enemy stepped past, and the ENTER lines of a Sector stepped into.
    const now = sectorOf(s, i)?.k;
    const entered = now !== undefined && now !== from;
    const enters = entered ? entering(s, i) : [];
    const stepJobs = [...passed.flatMap((b) => collect(s, "PASS", i, b)), ...enters];
    if (enters.length && i.space !== dest) {
      log(s, `${card(i.cardId).name} walks into ${describeSpace(s, laneOf(i), i.space)}.`);
      pushJobs(s, stepJobs);
      const on: Job = { id: `j${s.nextInst++}`, owner: i.owner, cardId: i.cardId, event: "MOVE", self: i.id, at: { ...i }, effects: [{ do: "walk-on", dest, steps, start, allow }], batch: s.nextInst++, ordered: true, started: true };
      s.stack.push(on);
      drain(s);
      return;
    }
    // The last step's lines come with the Move's own resolving (Imposing) below; any other step's resolve now, before
    // the next step (a PASS line may stop the walk).
    if (i.space === dest || steps >= allow) last = stepJobs;
    else pushJobs(s, stepJobs);
  }
  // Cut short on a space another of its explorer's Nomsters holds (Nomsters never share a space): it stops on the last
  // free space it walked through instead (a reading, 2026-12-06).
  if (i.loc === "nomster" && i.space !== dest) {
    while (i.space !== start && nomsterOn(s, i.owner, i.space, i.id)) i.space -= dir;
  }
  if (moved) log(s, `${card(i.cardId).name} moves to ${describeSpace(s, laneOf(i), i.space)}${i.space !== dest ? " and can go no further" : ""}.`);
  actionResolved(s, i, last);
}

/**
 * A Called Champion or Nomster takes its place once its Response window closes (rulebook p.11: "If no Response is
 * declared, place the new card"; owner ruling 2026-12-05). It was paid for when it was Called.
 */
export function placeCall(s: GameState, a: Extract<GameAction, { type: "call" }>): void {
  const c = card(a.cardId);
  const p = s.players[a.dest === "party" ? s.window?.actor ?? s.active : s.window?.actor ?? s.active]!;
  if (a.dest === "party") {
    const body = spawn(s, a.cardId, p.id, "party", a.slot, { resting: false, ap: c.baseAP ?? 0, space: a.space ?? -1, level: 0, enteredThisTurn: !a.returnAlly });
    called(s, body);
    return;
  }
  if (a.space == null) return;
  const body = spawn(s, a.cardId, p.id, "nomster", a.slot, { resting: false, ap: c.baseAP!, space: a.space });
  called(s, body);
}

/**
 * on-declare (ENGINE_BLUEPRINT §6.3). Truth Seeker: "Local Enemies must roll a d6 whenever they declare
 * an Action; if odds, Cancel that Action." A cancelled card action still costs its AP (p.14).
 */
export function cancelledOnDeclare(s: GameState, a: GameAction): boolean {
  if (a.type !== "move" && a.type !== "warp" && a.type !== "attack" && a.type !== "activate" && a.type !== "swap") return false;
  const i = s.inst.find((x) => x.id === a.instId);
  if (!i) return false;
  const seers = s.inst.filter(
    (x) => x.owner !== i.owner && currentHearts(s, x) > 0 && local(s, x, i) && hasKeyword(s, x, "truth-seeker"),
  );
  for (const seer of seers) {
    const r = roll(s);
    log(s, `${card(i.cardId).name} declares an Action by ${card(seer.cardId).name}: rolls ${r}.`);
    if (r % 2 === 1) {
      const cost =
        a.type === "activate"
          ? (activateLine(s, i, a)?.a.cost.ap ?? 1)
          : a.type === "warp"
            ? (warpLine(s, i)?.cost.ap ?? 1)
            : 1;
      i.ap = Math.max(0, i.ap - cost);
      s.activeAlly = i.id;
      log(s, "The Action is cancelled.");
      return true;
    }
  }
  return false;
}

/**
 * A Level-Up resolves (owner, 2026-12-11; rulebook p.11): after its Responses, the card gains its level and its effects
 * follow. A card KO'd or gone from play by then gains nothing; the XP stays spent, as an Attack's AP does when cancelled.
 */
function levelUp(s: GameState, i: Inst): void {
  if (!IN_PLAY.has(i.loc) || currentHearts(s, i) <= 0) {
    log(s, `${card(i.cardId).name} is gone: the Level-Up does not happen.`);
    return;
  }
  const p = s.players[i.owner]!;
  i.level += 1;
  log(s, `${defOf(i).name} levels to ${i.level}.`);
  // Gemstone Oasis: "Whenever you Level-Up a Local Ally, Draw 1."
  if (hasKeyword(s, i, "level-draw")) {
    draw(p, 1);
    const at = sectorOf(s, i)!;
    log(s, `${p.name} draws 1 (${card(sectorRules(s, at.owner, at.index)).name}).`);
  }
  emit(s, "LEVEL", i);
}
