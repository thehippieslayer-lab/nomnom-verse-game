/**
 * NomNom's six regions, as the Sector cards draw them (docs/nomnom/VIBE.md). A Sector's synergy names its region; the
 * table paints the region where the fighting is behind the board.
 */
export type RegionId = "city" | "jungle" | "water" | "tundra" | "mountain" | "desert";

export type Region = {
  id: RegionId;
  /** The region as a Sector card's "Region:" line prints it. */
  name: string;
  /** The synergy its Sectors carry. */
  synergy: string;
  /** Its signature colours: sky, ground, accent, glow. */
  colours: { sky: string; ground: string; accent: string; glow: string };
};

export const REGIONS: Region[] = [
  { id: "city", name: "Mt. City", synergy: "City", colours: { sky: "#120d33", ground: "#1d1747", accent: "#ff4fa3", glow: "#5fe3ff" } },
  { id: "jungle", name: "The Hunger", synergy: "Jungle", colours: { sky: "#0c2a33", ground: "#123a33", accent: "#8bd448", glow: "#ffe27a" } },
  { id: "water", name: "Sunken Harbor", synergy: "Water", colours: { sky: "#16304f", ground: "#1b3f6b", accent: "#e0864a", glow: "#5fe3ff" } },
  { id: "tundra", name: "Northern Frost", synergy: "Tundra", colours: { sky: "#0e1d3f", ground: "#9fd4ff", accent: "#bff4ff", glow: "#ffffff" } },
  { id: "mountain", name: "The Spine", synergy: "Mountain", colours: { sky: "#1a1638", ground: "#3b2f6b", accent: "#ff5a1f", glow: "#5fe3ff" } },
  { id: "desert", name: "Lost Sands", synergy: "Desert", colours: { sky: "#3b2a4f", ground: "#e8b77a", accent: "#ff7a2e", glow: "#ffe27a" } },
];

export const REGION = new Map(REGIONS.map((r) => [r.id, r]));

/** The region of a Sector card, by its synergy. */
export function regionOfSynergy(synergy: string | undefined): RegionId | null {
  const r = REGIONS.find((x) => x.synergy.toLowerCase() === (synergy ?? "").toLowerCase());
  return r ? r.id : null;
}

/**
 * Each region's primary colour, as its Sector cards print it (owner, 2026-12-08: a space you can move to "light up with
 * that sector's primary color"; the replay map uses the same).
 */
export const PRIMARY: Record<RegionId, string> = { city: "#ff4fa3", jungle: "#8bd448", water: "#3fa8f0", tundra: "#4fdcff", mountain: "#ff5a1f", desert: "#ffb02e" };

/** A Sector card's primary colour by its synergy, lime when it has none (face down). */
export function primaryOfSynergy(synergy: string | undefined): string {
  const r = regionOfSynergy(synergy);
  return r ? PRIMARY[r] : "#8bd448";
}
