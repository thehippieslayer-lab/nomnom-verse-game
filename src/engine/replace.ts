/**
 * Replacement and prevention (docs/nomnom/ENGINE_BLUEPRINT.md §6.3).
 *
 * Before damage, healing, a stun or an Attack happens, the kernel asks here what actually happens.
 * Card text reaches these through keyword abilities (src/data/abilities.ts) and timed effects
 * (a shield from Raise Shields), never through card names.
 */
import { consume } from "./effects.ts";
import { afterToughSkin } from "./genes.ts";
import { genes, hasKeyword } from "./stats.ts";
import type { GameState, Inst } from "./types.ts";

/** Where damage comes from. "Attack Damage" is the resolve step of an Attack. */
export type DamageKind = "attack" | "aoe" | "effect";

/** before-damage: how much of `raw` lands on `t`, and why the rest did not. */
export function damageTaken(
  s: GameState,
  t: Inst,
  raw: number,
  opts: { kind: DamageKind; piercing: boolean },
): { amount: number; why?: string } {
  if (raw <= 0) return { amount: 0 };
  if (consume(s, t, "shield")) return { amount: 0, why: "shield" };
  if (opts.kind === "attack" && hasKeyword(s, t, "nullify-attack-damage")) return { amount: 0, why: "nullifies Attack Damage" };
  if (opts.kind === "aoe" && hasKeyword(s, t, "immune-aoe")) return { amount: 0, why: "immune to AOE" };
  return { amount: afterToughSkin(raw, genes(s, t), opts.piercing) };
}

/**
 * before-heal: how much of a Heal lands. It stops at the card's maximum hearts (owner, 2026-12-10), unless an effect
 * says so: the Heal itself (`aboveMax`), or a line on the card ("heal-above-max"), lets it go above as extra hearts.
 */
export function healTaken(s: GameState, t: Inst, n: number, aboveMax = false): number {
  if (hasKeyword(s, t, "cannot-be-healed")) return 0;
  if (aboveMax || hasKeyword(s, t, "heal-above-max")) return Math.max(0, n);
  return Math.max(0, Math.min(n, t.damage));
}

/** before-stun. */
export function canBeStunned(s: GameState, t: Inst): boolean {
  return !hasKeyword(s, t, "cannot-be-stunned");
}

/** Does this Attack make the defender roll Evasive Maneuvers? */
export function evasiveApplies(s: GameState, atk: Inst, def: Inst): boolean {
  if (!hasKeyword(s, def, "evasive-maneuvers")) return false;
  if (hasKeyword(s, atk, "quiet-attack")) return false;
  return !hasKeyword(s, atk, "no-evasive");
}
