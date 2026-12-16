// Triggers (ENGINE_BLUEPRINT §6.1-6.2): collecting them, ordering them, and resolving the stack.
// Split out of engine.ts in K10 with no change in behaviour.
import { card } from "../data/cards.ts";
import { local, sectorOf, sectorRules } from "./board.ts";
import { gateOpen, gearDisabled, wornTrigger } from "./stats.ts";
import type { Effect, Gear, GameState, Inst, Job, TriggerOn } from "./types.ts";
import { ask } from "./choices.ts";
import { runEffect } from "./primitives.ts";
import { ON_BOARD, clone, currentHearts, genesOf, lines } from "./query.ts";
import { note } from "./journal.ts";

/**
 * A card was Called into play (owner ruling 2026-12-02: "calling counts as entering the Sector"). On a space of the
 * Lane it enters that Sector; a Relic enters the Sector it lies under. A Champion on the Entrance enters nothing yet.
 */
export function calledInto(s: GameState, i: Inst) {
  pushJobs(s, enteredOnCall(s, i));
}
/** The lines a card's arrival by a Call sets off as it enters (calledInto): none for a Champion on the Entrance. */
function enteredOnCall(s: GameState, i: Inst): Job[] {
  if (i.loc === "relic") return collect(s, "ENTER", i);
  return i.space >= 0 ? entering(s, i) : [];
}

/**
 * A card was Called and is in play: its CALL lines and the lines its entering its Sector sets off, at one moment, so in
 * one batch for the active explorer to order (owner, 2026-12-15: "Order them together"; rulebook p.8, p.13, p.19).
 * One handler for every way a card is Called.
 */
export function called(s: GameState, body: Inst) {
  pushJobs(s, [...collect(s, "CALL", body), ...enteredOnCall(s, body)]);
}

/** A card was moved by an effect: if it now stands in a different Sector, it enters it (noticeEnter). */
export function changedSector(s: GameState, i: Inst, was: { k: unknown } | undefined) {
  const now = sectorOf(s, i);
  if (now && (!was || was.k !== now.k)) noticeEnter(s, i);
}

/**
 * A card Action (Move, Attack, Activate, Swap Items, Warp) has resolved: the lines it sets off at that moment (an ATTACK
 * line, an ENTER line where it arrived) and Imposing's damage, in one batch (imposingJobs; owner, 2026-12-15: "Order
 * them together"). One handler for every kind of Action (trigger audit, 2026-12-15: Imposing was added by hand at six
 * places).
 */
export function actionResolved(s: GameState, i: Inst, jobs: Job[] = []) {
  pushJobs(s, [...jobs, ...imposingJobs(s, i)]);
}

/** A card arrived in a different Sector: its own ENTER lines, and the lines of Local Enemies that watch for it. */
export function noticeEnter(s: GameState, i: Inst) {
  pushJobs(s, entering(s, i));
}
/** The lines a card arriving in a Sector sets off (noticeEnter), for a handler that puts them in a larger batch. */
export function entering(s: GameState, i: Inst): Job[] {
  return [...collect(s, "ENTER", i), ...collect(s, "ENEMY_ENTERS", i)];
}

/** 3j: when set, counts each card line that triggers or is activated, as "cardId EVENT" (scripts/kernel-coverage.ts). */
export const coverage: { lines: Map<string, number> | null } = { lines: null };

export function job(s: GameState, owner: 0 | 1, cardId: string, event: Job["event"], self: Inst, effects: Effect[], target?: Inst): Job {
  if (coverage.lines) coverage.lines.set(`${cardId} ${event}`, (coverage.lines.get(`${cardId} ${event}`) ?? 0) + 1);
  return {
    id: `j${s.nextInst++}`,
    owner,
    cardId,
    event,
    self: self.id,
    at: clone(self),
    ...(target ? { target: target.id } : {}),
    effects: clone(effects),
    batch: 0,
  };
}

/**
 * Every trigger that `on` happening to `subject` sets off: the subject's own lines (and its Items'),
 * and for ENEMY_ENTERS the lines of each Local Enemy of the card that entered.
 */
export function collect(s: GameState, on: TriggerOn, subject: Inst, other?: Inst): Job[] {
  const out: Job[] = [];
  const take = (holder: Inst, target?: Inst) => {
    // Most cards print no line for most events: skip them from their faces before listing their lines.
    if (!wornTrigger(holder, on)) return;
    for (const x of lines(s, holder, "trigger")) {
      if (x.a.on !== on) continue;
      if (on === "LEVEL" && x.a.level != null && x.a.level !== holder.level) continue;
      // A body arriving or leaving: the lines of what it carries speak only for their own arrival (collectGear).
      if (x.attached && (on === "RELEASE" || on === "KO" || on === "CALL")) continue;
      const owner = x.gear?.owner ?? holder.owner;
      const j = job(s, owner, x.cardId, on, holder, x.a.do, target);
      if (x.a.may) j.may = true;
      if (x.a.prompt) j.prompt = x.a.prompt;
      out.push(j);
    }
  };
  if (on === "ENEMY_ENTERS") {
    for (const l of s.inst) {
      // Only an Enemy whose face answers an Enemy entering, before its hearts and its place are worked out.
      if (l.owner === subject.owner || !ON_BOARD.has(l.loc) || !wornTrigger(l, "ENEMY_ENTERS") || currentHearts(s, l) <= 0) continue;
      if (local(s, l, subject)) take(l, subject);
    }
  } else take(subject, other);
  // "Triggers which appear on Sector Cards will activate when any Local card fulfills the condition" (p.19).
  // The line speaks for that Local (`self`); the Sector's owner makes any choice in it.
  const sec = ON_BOARD.has(subject.loc) ? sectorOf(s, subject) : undefined;
  // A Digging card ignores Regional Effects (p.23), a Sector's trigger lines included.
  if (sec && on !== "ENEMY_ENTERS" && on !== "LEVEL" && on !== "START" && !subject.digging) {
    const rules = sectorRules(s, sec.owner, sec.index);
    for (const a of card(rules).abilities ?? []) {
      if (a.kind !== "trigger" || a.on !== on) continue;
      out.push(job(s, sec.owner, rules, on, subject, a.do, other));
    }
  }
  return out;
}

/** The triggers of one attached card on its own CALL or RELEASE ("Food resolves on Release", p.11). */
export function collectGear(s: GameState, on: TriggerOn, body: Inst, g: Gear): Job[] {
  const out: Job[] = [];
  if (gearDisabled(s, body, g)) return out;
  for (const a of card(g.cardId).abilities ?? []) {
    if (a.kind !== "trigger" || a.on !== on || !gateOpen(s, body, { a, attached: true })) continue;
    const j = job(s, g.owner, g.cardId, on, body, a.do);
    if (a.may) j.may = true;
    if (a.prompt) j.prompt = a.prompt;
    out.push(j);
  }
  return out;
}

/** Put triggers on the stack, the active explorer's first; when two cards' triggers wait at once, the active explorer orders them all (drain). */
export function pushJobs(s: GameState, jobs: Job[]): void {
  if (!jobs.length) return;
  const batch = s.nextInst++;
  const mine = jobs.filter((j) => j.owner === s.active);
  const theirs = jobs.filter((j) => j.owner !== s.active);
  for (const j of [...mine, ...theirs]) {
    j.batch = batch;
    s.stack.push(j);
  }
  drain(s);
}

export function emit(s: GameState, on: TriggerOn, subject: Inst, other?: Inst): void {
  pushJobs(s, collect(s, on, subject, other));
}

export let draining = false;

/** Resolve the stack until it is empty, a decision waits, or the match is over. */
export function drain(s: GameState): void {
  if (draining) return;
  draining = true;
  try {
    while (!s.queue.length && s.stack.length && s.winner === null) {
      const j = s.stack[0]!;
      if (!j.ordered) {
        // Triggers from two different cards at once: the active (or attacking) explorer orders them all, both explorers'
        // (p.8, p.13; owner ruling 2026-12-05).
        // One explorer's alone: that explorer orders them (p.19).
        const mates = s.stack.filter((x) => x.batch === j.batch && !x.ordered);
        if (new Set(mates.map((m) => m.cardId)).size > 1) {
          const owners = new Set(mates.map((m) => m.owner));
          ask(
            s,
            owners.size > 1 ? s.active : j.owner,
            "Which trigger resolves first?",
            mates.map((m) => ({ label: `${card(m.cardId).name} (${m.event})`, value: m.id })),
            { do: "order", ctx: {} },
          );
          continue;
        }
        j.ordered = true;
      }
      if (j.may && !choiceFirst(j)) {
        const t = j.target ? s.inst.find((x) => x.id === j.target) : undefined;
        const label = describe(j, t);
        ask(s, j.owner, `${card(j.cardId).name}: ${j.prompt ?? label}?`, [{ label, value: "yes" }, { label: "Decline", value: null }], {
          do: "may",
          ctx: { job: j.id },
        });
        continue;
      }
      const eff = j.effects.shift();
      if (!eff) {
        s.stack.shift();
        // An Event goes to the Discard after it resolves (rulebook p.11; owner ruling 2026-12-05).
        if (j.event === "EVENT") s.players[j.owner]!.discard.push(j.cardId);
        continue;
      }
      if (!j.started) {
        j.started = true;
        note(s, j.gene ? { type: "gene", gene: j.gene, who: j.self } : { type: "ability", cardId: j.cardId, who: j.self, on: j.event });
      }
      runEffect(s, j, eff);
    }
  } finally {
    draining = false;
  }
}

/** A "may" whose first effect is itself a choice carries its Decline in that choice. */
export function choiceFirst(j: Job): boolean {
  const e = j.effects[0];
  return e?.do === "heal" && e.who === "any-ally";
}

export function describe(j: Job, t: Inst | undefined): string {
  const e = j.effects[0];
  const name = card(j.cardId).name;
  if (e?.do === "attach-self" && t) return `Attach ${name} to ${card(t.cardId).name}`;
  return `Use ${name}`;
}

/**
 * Imposing (p.24): "This card deals 1 AOE Damage to other Locals each time they resolve an Action." Called after
 * each card Action (Move, Attack, Activate, Swap Items, and a Warp, which has a cost) resolves; nothing when it
 * was cancelled. AOE, so nobody gains an XP Prize from it.
 */
export function imposingJobs(s: GameState, i: Inst): Job[] {
  if (!s.inst.includes(i) || currentHearts(s, i) <= 0 || !genesOf(s, i).includes("imposing")) return [];
  return [{ ...job(s, i.owner, i.cardId, "ACTIVATE", i, [{ do: "damage", who: "other-locals", amount: 1, aoe: true }]), gene: "imposing" }];
}
