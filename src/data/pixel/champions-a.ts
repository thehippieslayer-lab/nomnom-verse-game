/**
 * Hand-drawn pixel sprites: Champions 2-15 (see STYLE.md in this folder). Each row is a line of palette letters, "."
 * is clear; drawn pixel by pixel while looking at each card's art, facing right.
 */
import type { PixelSprite } from "./types";

export const SPRITES: PixelSprite[] = [
  {
    n: 10,
    name: "Gordon Bleu",
    // The Fishdon Chef: a pale blue fish-headed cook with blue spots and pink octopus suckers, a shark's toothy grin, a white chef's hat and apron with an orange lobster badge, a pink squid (his catch) slung over his shoulder, its tentacles dangling.
    pal: { k: "#1a1424", w: "#ffffff", W: "#c8cede", b: "#d4ecf8", B: "#86b8da", c: "#3f96d6", p: "#f4a6ae", P: "#c25a68", e: "#2a1630", r: "#c81e3a", o: "#f0643a", O: "#a8361e", q: "#f28c8c", Q: "#b84a5a", x: "#ffd6d6" },
    px: [
      "..........kkkkkk................",
      ".........kwwwwwwk...............",
      "........kwwwWwwwwk..............",
      "........kwwwwwwwWk..............",
      "........kkWWWWWWkk..............",
      "...kk..kbbbbbbbbbkk.............",
      "..kqqk.kbbcbbbbbbbbk............",
      ".kqxqqkbbbbbbbbkwwbk............",
      ".kqqqQkbppbbcbbkwekbk...........",
      "kqqxqQkbpPpbbbbbkkbbbk..........",
      "kqqqqQkbbppbbbbbbbbbbbk.........",
      "kQqqQQkbbbbcbbbkkkkkkkkk........",
      ".kQQQkkbbcbbbbkrwkwkwkwk........",
      "..kqkbkBbbbbbbkrrrrrrrk.........",
      ".kqQkbkBbbbbbbbkwkwkwkk.........",
      ".kqQkbkkBBbbbbbbkkkkkk..........",
      ".kqkQkbbkkBBBBBBBbbk............",
      ".kqkqkbpbkwwwwwwwkpbkk..........",
      "kqQkqkbPbkwwwwwwWkbpPbk.........",
      "kQk.kqkbbkwwoowwWkbbbbbk........",
      "kQk.kQkbbkwoOOowWkkbpPbk........",
      ".kk.kQkkkkwwoOwwWk.kbbBk........",
      "....kQk..kwOwOwwWk.kpPBk........",
      ".....kk..kwwwwwwWk.kbbk.........",
      ".........kwwwwwWWk..kk..........",
      ".........kWWWWWWWk..............",
      "..........kbbBkbbBk.............",
      "..........kbpBkbpBk.............",
      "..........kbbBkbbBk.............",
      "..........kbbBkbbBk.............",
      ".........kbbbBkbbbBk............",
      ".........kkkkkkkkkkk............",
    ],
  },
];
