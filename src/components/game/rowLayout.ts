/**
 * The board in one long row (owner, 2026-12-14: "Let's try flipping the whole board Horizontally ... that will give
 * was more room to work with. The menus won't be giant boxes of empty space"; chosen layout: all ten Sectors in a row,
 * each side's path running across, each side's cards along its own edge). Pure geometry, in board units, proved by
 * rowLayout.test.ts; RowBoard.tsx draws it.
 *
 * Left to right: the near explorer's Entrance, their Sectors S5..S1, the far explorer's S1..S5, the far Entrance. The
 * near Party walks the bottom path left to right, the far Party the top path right to left (laneSectors' own order).
 * "the sector cards sit horizontal on this board, translate their pins to the top and bottoms of the cards for the
 * lanes" (owner, 2026-12-14): each Sector card lies on its side; the pins it prints on its ends are drawn on its top
 * and bottom edges, and each path's spaces stand over them.
 */
import { shorten } from "./boardText.ts";

export type Box = readonly [number, number, number, number];

export const CARD_H = 90;
export const CARD_W = 126; // a card on its side, 7:5
export const SLOT_W = 75;
export const SLOT_H = 105;
export const PLATE_H = 38;
export const ITEMS_W = 70;
export const STRIP_H = 86;
export const BAND_H = SLOT_H + PLATE_H + 8;
const M = 8; // the board's margin
const GAP = 6; // between Sectors
export const ENTRY_W = 60;

/**
 * The paths' pixel art at one scale (owner, 2026-12-14: "fix my sector lane path so it has all the transitional spaces
 * in-between them"; then "I want the old ones we had edited and flipped to fit the new board"): board units per art
 * pixel, the same for every Sector's land and every drawn join, so each join lies on the lands it joins. The original
 * joins are 312 columns across, so a path is as tall as 312 of them: each join shows whole, as it did on an upright
 * Lane, and a land (320x180) shows its whole width across and repeats along the path.
 */
export const ART = STRIP_H / 312;

/** Where a Sector card prints its pins, as shares along its long side (one, two or three spaces). */
export const PINS: Record<number, number[]> = { 1: [0.488], 2: [0.344, 0.64], 3: [0.192, 0.488, 0.8] };

/**
 * How wide a Sector's slot must be for its words (owner, 2026-12-14: "only extent the the slot if the text is too long"):
 * the card's width, or more when its shortened rules would take more than five lines over the card's text box. The
 * letters are VT323 at 10.5% of the slot's height (about half an em wide each); an icon takes two letters' room.
 */
export function sectorWidth(lines: string[]): number {
  const charW = CARD_H * 0.105 * 0.52;
  const fits = (w: number) => {
    const per = Math.max(1, Math.floor((w - CARD_W * 0.17 - CARD_H * 0.06) / charW));
    const used = lines.reduce((n, l) => n + Math.ceil(shorten(l).replace(/\{[^}]+\}/g, "XX").length / per), 0);
    return used <= 5;
  };
  let w = CARD_W;
  while (!fits(w) && w < CARD_W * 2.2) w += 2;
  return w;
}

export type RowLayout = {
  W: number;
  H: number;
  /** Each Sector by its mat owner and index: its slot (card plus any room for words) and the card's own box. */
  sectors: { owner: 0 | 1; index: number; slot: Box; card: Box }[];
  /** The two paths: the near explorer's along the bottom, the far one's along the top. */
  strips: { lane: 0 | 1; box: Box; dir: 1 | -1 }[];
  /** The paths' bands of rows, top to bottom (board units): the far edge, the far path, the Sectors, the near path,
   * the near edge. */
  rows: { topBand: number; topStrip: number; row: number; botStrip: number; botBand: number };
  /**
   * Each explorer's cards, beside the path they walk (owner, 2026-12-14: "Get the party and nomster card slots lined up
   * with the lane they go in, either the top or bottom of the board"): the Party (and their Items) on their own path's
   * edge, from their Entrance inward; the Nomsters and the Boss on the other path's edge (they meet the other Party
   * there, laneOf), over their owner's own Sectors, from the middle outward.
   */
  bands: Record<0 | 1, { party: Box[]; items: Box[]; nomster: Box[]; boss: Box; stand: Box; entrance: Box; info: Box; plates: Record<string, Box> }>;
};

/**
 * Which slots hold a card, per side (owner, 2026-12-15: "give the empty slot room to filled cards"). With it the board
 * packs each edge: an empty slot is a thin outline (EMPTY_W), a filled card stands the band's full height with its
 * plate beside it (`plates`, by "party.k", "nomster.k", "boss"), shrinking evenly when its row is crowded, and back to
 * the classic size (plate below) when even that would not fit. Without it every slot is the classic size.
 */
export type Filled = Record<0 | 1, { party: boolean[]; nomster: boolean[]; boss: boolean }>;
export const EMPTY_W = 30;
/** A filled card at most this tall (the band, less its margins), its plate beside it this share of its height wide. */
export const BIG_H = BAND_H - 8;
export const SIDE_PLATE = 0.46;

/**
 * The board for a seat: `near` is the explorer at the bottom; `widths[o][i]` the slot width of mat owner o's Sector i.
 */
export function rowLayout(near: 0 | 1, widths: Record<0 | 1, number[]>, filled?: Filled): RowLayout {
  const far = (near ^ 1) as 0 | 1;
  const yTopBand = M, yTopStrip = yTopBand + BAND_H, yRow = yTopStrip + STRIP_H, yBotStrip = yRow + CARD_H, yBotBand = yBotStrip + STRIP_H;
  const H = yBotBand + BAND_H + M;
  const order = [...widths[near].map((w, index) => ({ owner: near, index, w })).reverse(), ...widths[far].map((w, index) => ({ owner: far, index, w }))];
  let x = M + ENTRY_W + GAP;
  const sectors = order.map((o) => {
    const slot: Box = [x, yRow, o.w, CARD_H];
    x += o.w + GAP;
    return { owner: o.owner, index: o.index, slot, card: [slot[0], yRow, CARD_W, CARD_H] as Box };
  });
  const W = x - GAP + GAP + ENTRY_W + M;
  // Where the near side's Sectors end and the far side's begin.
  const mid = (sectors[4]!.slot[0] + sectors[4]!.slot[2] + sectors[5]!.slot[0]) / 2;
  // Boxes laid one after another from `from`, rightward (dir 1) or leftward (dir -1).
  const lay = (y: number, from: number, dir: 1 | -1) => {
    let at = from;
    return (w: number, gap = GAP): Box => {
      const b: Box = dir === 1 ? [at, y, w, SLOT_H] : [at - w, y, w, SLOT_H];
      at += dir * (w + gap);
      return b;
    };
  };
  const INFO_MIN = 140;
  // Where a Boss's sprite stands (owner, 2026-12-23: "move the boss sprite off the final sector, put the left side boss
  // above the lane, put the right side boss below the lane"): at the board's end of its owner's Nomster edge, beside
  // the last Sector of the path it guards, off the path's spaces.
  // Full width when the row has room; a crowded row takes the stand down to STAND_MIN before its cards shrink.
  const STAND_W = 126, STAND_MIN = 64;
  /**
   * One edge's run of slots laid from `from` in `dir`, packed: each entry filled or not, with an Items box after it
   * (the Party's) or not; `room` is how far the run may reach. Returns each slot's box (the card), its Items box and,
   * for a card standing tall, its plate box beside it.
   */
  const run = (y: number, from: number, dir: 1 | -1, slots: { filled: boolean; items: boolean }[], room: number) => {
    const n = slots.filter((x) => x.filled).length;
    const fixed = slots.reduce((t, x) => t + (x.filled ? GAP + (x.items ? GAP * 3 : 0) : EMPTY_W + GAP), 0);
    // Width per unit of card height for a filled slot standing tall: the card (5:7), its plate, its Items box.
    const per = slots.reduce((t, x) => t + (x.filled ? 5 / 7 + SIDE_PLATE + (x.items ? ITEMS_W / BIG_H : 0) : 0), 0);
    const tall = n ? Math.min(BIG_H, (room - fixed) / per) : BIG_H;
    // Too crowded to stand tall (shorter than the classic card): the classic size, plate below, squeezed if need be.
    const side = tall > SLOT_H;
    const classicPer = slots.reduce((t, x) => t + (x.filled ? SLOT_W / SLOT_H + (x.items ? ITEMS_W / SLOT_H : 0) : 0), 0);
    const h = side ? tall : n ? Math.min(SLOT_H, (room - fixed) / classicPer) : SLOT_H;
    let at = from;
    const out = slots.map((x) => {
      const cw = x.filled ? (side ? (h * 5) / 7 : (h * SLOT_W) / SLOT_H) : EMPTY_W;
      const pw = x.filled && side ? h * SIDE_PLATE : 0;
      const iw = x.items ? (x.filled ? (ITEMS_W * h) / (side ? BIG_H : SLOT_H) : 0) : -1;
      const card: Box = dir === 1 ? [at, y, cw, x.filled ? h : SLOT_H] : [at - cw - pw, y, cw, x.filled ? h : SLOT_H];
      const plate: Box | null = pw ? (dir === 1 ? [at + cw, y, pw, h] : [at - pw, y, pw, h]) : null;
      at += dir * (cw + pw + GAP);
      let item: Box | null = null;
      if (iw >= 0) {
        item = dir === 1 ? [at, y, iw, h] : [at - iw, y, iw, h];
        at += dir * (iw + (iw ? GAP * 3 : 0));
      }
      return { card, plate, item };
    });
    return { out, end: at };
  };
  const side = (o: 0 | 1, partyY: number, partyFrom: number, partyDir: 1 | -1, nomY: number, nomFrom: number, nomDir: 1 | -1, entrance: Box) => {
    const plates: Record<string, Box> = {};
    let party: Box[], items: Box[], nomster: Box[], boss: Box, end: number;
    if (!filled) {
      const p = lay(partyY, partyFrom, partyDir);
      party = [];
      items = [];
      for (let k = 0; k < 3; k++) { party.push(p(SLOT_W)); items.push(p(ITEMS_W, GAP * 3)); }
      const n = lay(nomY, nomFrom, nomDir);
      nomster = Array.from({ length: 6 }, () => n(SLOT_W));
      boss = n(SLOT_W);
      end = nomDir === 1 ? boss[0] + boss[2] : boss[0];
    } else {
      const f = filled[o];
      // The Party from their Entrance end to the middle; their Nomsters and Boss from the middle to the info box.
      const pr = run(partyY, partyFrom, partyDir, f.party.map((x) => ({ filled: x, items: true })), Math.abs(mid - partyFrom) - GAP);
      party = pr.out.map((r) => r.card);
      items = pr.out.map((r) => r.item!);
      pr.out.forEach((r, k) => r.plate && (plates[`party.${k}`] = r.plate));
      const nr = run(nomY, nomFrom, nomDir, [...f.nomster, f.boss].map((x) => ({ filled: x, items: false })), (nomDir === 1 ? W - M - nomFrom : nomFrom - M) - INFO_MIN - STAND_MIN - GAP * 5);
      nomster = nr.out.slice(0, 6).map((r) => r.card);
      boss = nr.out[6]!.card;
      nr.out.forEach((r, k) => r.plate && (plates[k < 6 ? `nomster.${k}` : "boss"] = r.plate));
      end = nr.end - nomDir * GAP;
    }
    // Their info box (owner, 2026-12-14: "Move the opponents boss health bar so it's closer to their boss on the board
    // with an info box like the players"): past their Boss, to the board's edge, the Boss's and its plate's height.
    // The stand at the board's end, the info box between it and the Boss's card. Where every slot is drawn at the
    // classic width (no `filled`), the stand gives way so the info box keeps its least width.
    const free = (nomDir === 1 ? W - M - end : end - M) - GAP * 5;
    const sw = Math.min(STAND_W, Math.max(STAND_MIN, free - INFO_MIN));
    const stand: Box = [nomDir === 1 ? W - M - sw : M, nomY, sw, SLOT_H + PLATE_H];
    const x0 = nomDir === 1 ? end + GAP * 2 : M + sw + GAP * 3;
    const x1 = nomDir === 1 ? W - M - sw - GAP * 3 : end - GAP * 2;
    const info: Box = [x0, nomY, Math.max(0, x1 - x0), SLOT_H + PLATE_H];
    return { party, items, nomster, boss, stand, entrance, info, plates };
  };
  const nearEntrance: Box = [M, yBotStrip, ENTRY_W, STRIP_H];
  const farEntrance: Box = [W - M - ENTRY_W, yTopStrip, ENTRY_W, STRIP_H];
  const top = yTopBand + 4, bot = yBotBand + 4;
  return {
    W,
    H,
    sectors,
    rows: { topBand: yTopBand, topStrip: yTopStrip, row: yRow, botStrip: yBotStrip, botBand: yBotBand },
    strips: [
      { lane: near, box: [M + ENTRY_W, yBotStrip, W - 2 * (M + ENTRY_W), STRIP_H], dir: 1 },
      { lane: far, box: [M + ENTRY_W, yTopStrip, W - 2 * (M + ENTRY_W), STRIP_H], dir: -1 },
    ],
    bands: {
      [near]: side(near, bot, M, 1, top, mid - GAP / 2, -1, nearEntrance),
      [far]: side(far, top, W - M, -1, bot, mid + GAP / 2, 1, farEntrance),
    } as RowLayout["bands"],
  };
}

/** The k-th space (in walking order) of a Sector with n spaces on a path walked in `dir`: its box in the strip. */
export function spaceBox(card: Box, strip: Box, n: number, k: number, dir: 1 | -1): Box {
  const fs = PINS[n] ?? Array.from({ length: n }, (_, i) => (i + 0.5) / n);
  const f = dir === 1 ? fs[k]! : 1 - fs[k]!;
  const w = n === 1 ? CARD_W * 0.8 : CARD_W * 0.29; // as wide as the pins' spacing allows
  return [card[0] + f * CARD_W - w / 2, strip[1], w, strip[3]];
}

/** A land's art is 180 rows long; the drawn joins are made against its first and its last rows. */
export const LAND_ROWS = 180;
/**
 * A drawn join (scripts/pixel-draw/joins.py): JOIN_ROWS rows of the lands' art along the path, the first JOIN_MID of
 * them over the end of the land ahead and the rest over the start of the land behind.
 */
export const JOIN_ROWS = 96;
export const JOIN_MID = 48;

/**
 * How many times a land's art repeats along a land `w` board units long (owner, 2026-12-23: "rework all the lane
 * transitions we built so they fit the horizontal map"). On the one-row board a land is as long as its Sector's slot,
 * about 2.8 or 3.3 lengths of the art, so at the art's own scale a land ended part-way through it and the join drawn
 * for its last rows lay on other rows. A whole number of repeats instead, the art eased along the path by under a
 * tenth to fit: every land begins on the art's first row and ends on its last, where the joins expect them.
 */
export function landTiles(w: number): number {
  return Math.max(1, Math.round(w / ART / LAND_ROWS));
}

/**
 * Where the name tags of several pieces on one space stand (owner, 2026-12-22: the stack hung off the path's outer edge
 * and covered the card slot under it): beside the space, inside the path, on a side whose next two spaces are in the
 * lane and empty, the side ahead first. Walking order runs right on the near path (`dir` 1) and left on the far one.
 * With no free side the stack keeps the path's outer edge (down on the near path, up on the far one).
 */
export function stackSide(sp: number, last: number, dir: 1 | -1, occupied: (space: number) => boolean): "right" | "left" | "down" | "up" {
  const free = (d: 1 | -1) => [sp + d, sp + 2 * d].every((x) => x >= 0 && x <= last && !occupied(x));
  const beside = free(1) ? 1 : free(-1) ? -1 : 0;
  if (beside === 0) return dir === 1 ? "down" : "up";
  return beside * dir === 1 ? "right" : "left";
}

/**
 * The board's boxes by name, for the sandbox's layout editor (owner, 2026-12-14: "update the dev sandbox so that I can
 * move, edit, and resize any of the boxes by hand"): `<seat>.party.<k>`, `<seat>.items.<k>`, `<seat>.nomster.<k>`,
 * `<seat>.boss`, `<seat>.stand` (where the Boss's sprite stands), `<seat>.entrance`, `<seat>.info`, `sector.<owner>.<index>` (its slot; the card stands at the slot's
 * left, its height) and `strip.<lane>`.
 */
export function layoutBoxes(L: RowLayout): Record<string, Box> {
  const out: Record<string, Box> = {};
  for (const o of [0, 1] as const) {
    const b = L.bands[o];
    b.party.forEach((x, k) => (out[`${o}.party.${k}`] = x));
    b.items.forEach((x, k) => (out[`${o}.items.${k}`] = x));
    b.nomster.forEach((x, k) => (out[`${o}.nomster.${k}`] = x));
    out[`${o}.boss`] = b.boss;
    out[`${o}.stand`] = b.stand;
    out[`${o}.entrance`] = b.entrance;
    out[`${o}.info`] = b.info;
  }
  for (const s of L.sectors) out[`sector.${s.owner}.${s.index}`] = s.slot;
  for (const s of L.strips) out[`strip.${s.lane}`] = s.box;
  return out;
}

/** The layout with some boxes moved or resized by hand (by their names in layoutBoxes); the rest as laid out. */
export function withBoxes(L: RowLayout, boxes: Record<string, Box>): RowLayout {
  if (!Object.keys(boxes).length) return L;
  const pick = (k: string, b: Box) => boxes[k] ?? b;
  const bands = {} as RowLayout["bands"];
  for (const o of [0, 1] as const) {
    const b = L.bands[o];
    bands[o] = {
      party: b.party.map((x, k) => pick(`${o}.party.${k}`, x)),
      items: b.items.map((x, k) => pick(`${o}.items.${k}`, x)),
      nomster: b.nomster.map((x, k) => pick(`${o}.nomster.${k}`, x)),
      boss: pick(`${o}.boss`, b.boss),
      stand: pick(`${o}.stand`, b.stand),
      entrance: pick(`${o}.entrance`, b.entrance),
      info: pick(`${o}.info`, b.info),
      plates: b.plates,
    };
  }
  return {
    ...L,
    bands,
    sectors: L.sectors.map((s) => {
      const slot = pick(`sector.${s.owner}.${s.index}`, s.slot);
      return { ...s, slot, card: [slot[0], slot[1], (slot[3] * CARD_W) / CARD_H, slot[3]] as Box };
    }),
    strips: L.strips.map((s) => ({ ...s, box: pick(`strip.${s.lane}`, s.box) })),
  };
}
