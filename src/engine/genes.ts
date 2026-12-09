/** Printed genes. One function each. Piercing is not a gene. */

export function activeGenes(stunned: boolean, printed: string[], granted: string[]): string[] {
  if (stunned) return [];
  return [...printed, ...granted];
}

export function afterToughSkin(n: number, genes: string[], piercing: boolean): number {
  if (n > 0 && genes.includes("tough-skin") && !piercing) return Math.max(0, n - 1);
  return Math.max(0, n);
}

export function siphonHeal(genes: string[], dealt: number): number {
  return dealt > 0 && genes.includes("siphon") ? 1 : 0;
}

export function defenseMechanismDamage(genes: string[]): number {
  return genes.includes("defense-mechanism") ? 1 : 0;
}

export function focusPower(power: number, genes: string[], roll: number): number {
  return genes.includes("focus") && roll === 6 ? power * 2 : power;
}

/** Even: before resolve. Odd: after, if the attacker is still there. Quiet attacks cause neither. */
export function quickReflexTiming(
  genes: string[],
  roll: number,
  attackerQuiet: boolean,
): "before" | "after" | null {
  if (attackerQuiet || !genes.includes("quick-reflexes")) return null;
  return roll % 2 === 0 ? "before" : "after";
}

export function hunterXp(genes: string[]): number {
  return genes.includes("hunter") ? 1 : 0;
}

export function boostAp(genes: string[]): number {
  return genes.includes("boost") ? 1 : 0;
}

export function nimbleExtra(genes: string[], synergy: string | undefined): number {
  if (!genes.includes("nimble")) return 0;
  if (synergy === "Jungle" || synergy === "City" || synergy === "Mountain") return 2;
  return 0;
}

export function mayHitFlying(genes: string[]): boolean {
  return genes.includes("flying") || genes.includes("reach") || genes.includes("long-range");
}

/** An adjacent Sector of the attacker's own Lane (rulebook p.iv). `apart` is Sectors between the two, same Lane. */
export function longRange(genes: string[], apart: number): boolean {
  return genes.includes("long-range") && apart === 1;
}
