/**
 * The two starter decks the game uses: the official NomNomicon BETA lists for the Ralph Branch and Amos Saurus
 * starter decks (https://thenomnomicon.com/ralph-branch-starter-deck-kickstarter/ and
 * https://thenomnomicon.com/amos-starter-deck-kickstarter-deck/, saved in docs/archive/kb/articles/web-*-starter-beta.md).
 * Chosen by the owner on 2026-11-25. The site marks them beta (the printer changed after); they replace the
 * Hunters / Hunger lists Grok had made up. Each entry is [copies, card number]; the boss is not in the deck.
 * Owner, 2026-12-02: Ralph's Arm added to Ralph's deck and Dino Gauntlets to Amos's (41 cards each).
 */

const expand = (list: [number, number][]): string[] => list.flatMap(([n, num]) => Array<string>(n).fill(`ks-bs-${num}`));

export const RALPH_DECK: readonly string[] = expand([
  [3, 1], // Ralph Branch
  [3, 4], // Vincen
  [2, 6], // Zoe Branch
  [3, 24], // Sabregryph
  [1, 28], // Rain Master
  [2, 33], // Gamma Bat
  [3, 58], // Canoppi
  [2, 44], // Meowdew
  [2, 52], // Traccoon
  [2, 63], // Vox
  [2, 88], // Medkit
  [2, 90], // Dino Blood
  [1, 92], // Snake Skin
  [1, 93], // Strong Heart
  [2, 102], // Chatterbox
  [2, 96], // Rocket Pack
  [2, 100], // Saw Blade
  [1, 106], // Cosmic Banishment
  [2, 105], // Rampant Research
  [2, 107], // Tag Team
  [1, 87], // Ralph's Arm (added by the owner, 2026-12-02)
]);
/** Cliffview Labs, Hunger's Edge Lumber Co, Lightning Jaw Chasm, Rain Master's Canopy, Dark and Deep. */
export const RALPH_SECTORS: readonly string[] = ["ks-bs-109", "ks-bs-115", "ks-bs-126", "ks-bs-116", "ks-bs-121"];
/** Big Daddy Battleship. */
export const RALPH_BOSS = "ks-bs-18";

export const AMOS_DECK: readonly string[] = expand([
  [3, 3], // Amos Saurus
  [2, 9], // Chikinhead
  [2, 10], // Gordon Bleu
  [1, 23], // Peanut the Runt
  [3, 24], // Sabregryph
  [1, 31], // Beta 3
  [5, 40], // Bugadon
  [1, 42], // Cactuarnasaur
  [6, 37], // Voltaraptor
  [3, 86], // Fried Bubble Crab
  [2, 90], // Dino Blood
  [1, 91], // Dragon Scale
  [2, 92], // Snake Skin
  [1, 93], // Strong Heart
  [2, 102], // Chatterbox
  [1, 106], // Cosmic Banishment
  [2, 105], // Rampant Research
  [2, 107], // Tag Team
  [1, 98], // Dino Gauntlets (added by the owner, 2026-12-02)
]);
/** Cliffview Labs, Dino Mart, Lightning Jaw Chasm, Rain Master's Canopy, Dockside Kraken. */
export const AMOS_SECTORS: readonly string[] = ["ks-bs-109", "ks-bs-110", "ks-bs-126", "ks-bs-116", "ks-bs-122"];
/** Asterex. */
export const AMOS_BOSS = "ks-bs-17";

/** Explorer names shown in the game and its log ("Amos S3"). */
export const STARTER_NAMES: [string, string] = ["Ralph", "Amos"];

/** Ready-made match setup pieces, explorer 0 = Ralph, explorer 1 = Amos. */
export const STARTERS = {
  names: STARTER_NAMES,
  decks: (): [string[], string[]] => [[...RALPH_DECK], [...AMOS_DECK]],
  sectors: (): [string[], string[]] => [[...RALPH_SECTORS], [...AMOS_SECTORS]],
  bosses: [RALPH_BOSS, AMOS_BOSS] as [string, string],
};
