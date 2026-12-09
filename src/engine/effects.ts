/**
 * Timed effects and counters (docs/nomnom/ENGINE_BLUEPRINT.md §4.3).
 *
 * A timed effect is a modifier or flag with a lifetime: "+3 power until the end of turn",
 * "cannot declare Attacks until their next Rest", "Nullify the next Damage". The kernel sweeps them at
 * End of Turn, when their target Rests, and when their source or target leaves play.
 *
 * Counters are keyed numbers: "turn:…" keys clear at End of Turn, "game:…" keys last the match.
 * They back "Once per turn", "Once per game" and "Attacks the same target 2X on your turn".
 */
import type { EffectFlag, GameState, Inst, StatKey, TimedEffect } from "./types.ts";

export function addEffect(s: GameState, e: Omit<TimedEffect, "id">): TimedEffect {
  const full = { id: `e${s.nextInst++}`, ...e };
  s.effects.push(full);
  return full;
}

export function effectsOn(s: GameState, target: string): TimedEffect[] {
  return s.effects.filter((e) => e.target === target);
}

/** Sum of timed stat modifiers on one card (layer 7). */
export function timedMod(s: GameState, i: Inst, key: StatKey): { source: string; amount: number }[] {
  return effectsOn(s, i.id)
    .filter((e) => e.mod?.[key])
    .map((e) => ({ source: e.label ?? "effect", amount: e.mod![key]! }));
}

export function hasFlag(s: GameState, i: Inst, flag: EffectFlag): boolean {
  return effectsOn(s, i.id).some((e) => e.flag === flag);
}

/** Use up the first "used" effect with this flag on the card (e.g. a shield). True if there was one. */
export function consume(s: GameState, i: Inst, flag: EffectFlag): boolean {
  const e = s.effects.find((x) => x.target === i.id && x.flag === flag && x.until === "used");
  if (!e) return false;
  s.effects = s.effects.filter((x) => x !== e);
  return true;
}

export function endOfTurn(s: GameState): void {
  s.effects = s.effects.filter((e) => e.until !== "end-of-turn" && e.until !== "this-attack");
  for (const k of Object.keys(s.counters)) if (k.startsWith("turn:")) delete s.counters[k];
}

export function rested(s: GameState, instId: string): void {
  s.effects = s.effects.filter((e) => !(e.until === "target-next-rest" && e.target === instId));
}

/** A card left play: its effects on others that last while it stays end, and nothing stays on it. */
export function leftPlay(s: GameState, instId: string): void {
  s.effects = s.effects.filter((e) => e.target !== instId && !(e.until === "source-leaves" && e.source === instId));
}

export function count(s: GameState, key: string): number {
  return s.counters[key] ?? 0;
}

export function bump(s: GameState, key: string, by = 1): number {
  s.counters[key] = count(s, key) + by;
  return s.counters[key]!;
}

/** True the first time for this key in its scope ("turn:" or "game:" prefix); marks it used. */
export function once(s: GameState, key: string): boolean {
  if (count(s, key) > 0) return false;
  bump(s, key);
  return true;
}

/** The Attack being made has dealt its damage (or a new one is declared): its "this Attack" bonuses end. */
export function endAttack(s: GameState): void {
  s.effects = s.effects.filter((e) => e.until !== "this-attack");
}
