// Response windows (rulebook p.16; owner rulings 2026-12-01): one window per action, the opposing explorer first.
// Split out of engine.ts in K10 with no change in behaviour.
import { card } from "../data/cards.ts";
import { describeSpace, laneOf, local, sectorOf } from "./board.ts";
import { hasKeyword, moveAt, printsKeyword } from "./stats.ts";
import type { GameAction, GameState, Inst, Job, Respond } from "./types.ts";
import { calledInto, collect, drain, emit, imposingJobs, job, pushJobs } from "./events.ts";
import { spawn } from "./setup.ts";
import { nomsterOn } from "./reach.ts";
import { releasable } from "./gear.ts";
import { ON_BOARD, activateLine, currentHearts, log, rival, roll, warpLine } from "./query.ts";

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
export function openWindow(s: GameState): { priority?: 0 | 1; pending?: Job[][] } | null {
  if (s.window) return s.window;
  return s.combat && s.combat.step === "response" && !s.combat.closed ? s.combat : null;
}

/**
 * A Response was made. The explorer who made it keeps their chance: they may make more Responses, then pass
 * (owner ruling 2026-12-01: any number in one chance; a Response opens no window of its own).
 */
export function afterResponse(s: GameState, by: 0 | 1): void {
  const w = openWindow(s);
  if (!w) return;
  w.priority = by;
  handTo(s, by);
}

/** The window has closed: its Responses resolve first in, last out, all in one go (p.16; owner rulings 2026-12-01). */
export function resolveResponses(s: GameState, w: { pending?: Job[][] }): void {
  const waiting = (w.pending ?? []).reverse();
  w.pending = [];
  for (const jobs of waiting) pushJobs(s, jobs);
}

/**
 * The explorer with the chance passes (owner ruling 2026-12-01). Each explorer gets one chance per action:
 * the opposing explorer first, then the acting explorer, who may respond to their own action. A chance
 * is skipped when that explorer has nothing to respond with. True when the window closes.
 */
export function passWindow(s: GameState, w: { priority?: 0 | 1 }, actor: 0 | 1): boolean {
  if (w.priority !== actor && responses(s, actor).length) {
    w.priority = actor;
    s.active = actor;
    return false;
  }
  return true;
}

/**
 * A Move or Activate was declared and paid for. It waits in a Response window when either explorer can
 * respond: the other explorer's chance first, then the actor's own (owner ruling 2026-12-01); otherwise
 * it resolves now.
 */
export function declare(s: GameState, a: Respond["action"], actor: 0 | 1): void {
  const first = responses(s, rival(actor)).length ? rival(actor) : responses(s, actor).length ? actor : null;
  if (first === null) {
    resolveDeclared(s, a);
    return;
  }
  s.window = { action: a, actor, priority: first };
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
  if (a.type === "move") {
    // Within a declared Move the steps already taken count against the card's move (owner, 2026-12-09).
    walk(s, i, a.space, s.moving === i.id ? (s.moveSteps ?? 0) : 0);
    return;
  }
  const line = activateLine(s, i, a);
  if (!line) return;
  log(s, `${card(i.cardId).name} uses ${line.a.name ?? card(a.cardId).name}.`);
  pushJobs(s, [job(s, i.owner, a.cardId, "ACTIVATE", i, line.a.do), ...imposingJobs(s, i)]);
}

/**
 * A Move, walked one space at a time (owner rulings 2026-12-06: "steps happen one at a time like walking"; "the first
 * step in is considered entering"). Before each step the card's move is read where it stands (a Sector's move change
 * holds from the step that enters it); each Enemy walked past is Passed. On the first step into a new Sector the walk
 * stops there while that Sector's ENTER lines resolve (Traccoon's AOE, an Enemy Purreocelium or Yokey), then a
 * `walk-on` job carries it on toward `dest`, if it is still in play and has move left. `steps`: spent so far.
 */
export function walk(s: GameState, i: Inst, dest: number, steps: number, start = i.space < 0 ? -1 : i.space): void {
  const dir = dest > (i.space < 0 ? -1 : i.space) ? 1 : -1;
  let moved = false;
  while (i.space !== dest && steps < moveAt(s, i, i.space) && currentHearts(s, i) > 0) {
    const from = sectorOf(s, i)?.k;
    const was = i.space < 0 ? -1 : i.space;
    const next = was + dir;
    // "Whenever this card passes an Enemy": an Enemy on the space it steps off and past.
    const passed = s.inst.filter((b) => b.owner !== i.owner && (b.loc === "nomster" || b.loc === "party") && laneOf(b) === laneOf(i) && currentHearts(s, b) > 0 && b.space === was && was !== start);
    i.space = next;
    steps++;
    moved = true;
    for (const b of passed) pushJobs(s, collect(s, "PASS", i, b));
    const now = sectorOf(s, i)?.k;
    if (now !== undefined && now !== from) {
      const enters = [...collect(s, "ENTER", i), ...collect(s, "ENEMY_ENTERS", i)];
      if (enters.length && i.space !== dest) {
        log(s, `${card(i.cardId).name} walks into ${describeSpace(s, laneOf(i), i.space)}.`);
        pushJobs(s, enters);
        const on: Job = { id: `j${s.nextInst++}`, owner: i.owner, cardId: i.cardId, event: "MOVE", self: i.id, at: { ...i }, effects: [{ do: "walk-on", dest, steps, start }], batch: s.nextInst++, ordered: true, started: true };
        s.stack.push(on);
        drain(s);
        return;
      }
      if (enters.length) pushJobs(s, enters);
    }
  }
  // Cut short on a space another of its explorer's Nomsters holds (Nomsters never share a space): it stops on the last
  // free space it walked through instead (a reading, 2026-12-06).
  if (i.loc === "nomster" && i.space !== dest) {
    while (i.space !== start && nomsterOn(s, i.owner, i.space, i.id)) i.space -= dir;
  }
  if (moved) log(s, `${card(i.cardId).name} moves to ${describeSpace(s, laneOf(i), i.space)}${i.space !== dest ? " and can go no further" : ""}.`);
  pushJobs(s, imposingJobs(s, i));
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
    emit(s, "CALL", body);
    calledInto(s, body);
    return;
  }
  if (a.space == null) return;
  const body = spawn(s, a.cardId, p.id, "nomster", a.slot, { resting: false, ap: c.baseAP!, space: a.space });
  emit(s, "CALL", body);
  calledInto(s, body);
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
