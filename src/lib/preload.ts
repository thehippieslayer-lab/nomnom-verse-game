// Pictures loaded and decoded ahead of time, and kept (owner, 2026-12-09: "most visual assets and the music needs to be
// preloaded so it's not constantly being drawn over and over"). Each picture is fetched once, decoded off the main
// thread, and held by an Image here for the rest of the visit, so the board, the replay and the menus draw it from
// memory instead of fetching and decoding it again as it comes into view. The work runs a few pictures at a time in idle
// moments, so it never competes with a frame being drawn.
import { CARDS, card, cardImage, pixelSprite } from "@/data/cards";
import type { GameState } from "@/engine/types";

const kept = new Map<string, HTMLImageElement>();
const waiting: string[] = [];
let running = 0;
const AT_ONCE = 4;

const idle = (fn: () => void) => {
  const ric = (globalThis as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
  if (ric) ric(fn, { timeout: 800 });
  else setTimeout(fn, 30);
};

function next() {
  while (running < AT_ONCE && waiting.length) {
    const url = waiting.shift()!;
    if (kept.has(url)) continue;
    const img = new Image();
    img.decoding = "async";
    kept.set(url, img);
    running++;
    img.src = url;
    const done = () => {
      running--;
      idle(next);
    };
    // decode() keeps the decoded picture ready to draw; a picture that will not load is simply not kept.
    img.decode().then(done, () => {
      kept.delete(url);
      done();
    });
  }
}

/** Load and decode these pictures in idle moments, most urgent first (already loaded ones are skipped). */
export function preload(urls: Iterable<string>, urgent = false) {
  if (typeof window === "undefined") return;
  const fresh = [...urls].filter((u) => u && !kept.has(u) && !waiting.includes(u));
  if (!fresh.length) return;
  if (urgent) waiting.unshift(...fresh);
  else waiting.push(...fresh);
  idle(next);
}

const SECTORS = Array.from({ length: 23 }, (_, i) => 108 + i);

/**
 * What every page may draw: each character's pixel sprite, every Sector's backdrop, road and well, and the small card
 * pictures (the hand, the card lists). About 6 MB; started once the first page has drawn.
 */
export function preloadCommon() {
  const sprites = new Set<string>();
  for (const c of CARDS) {
    const s = pixelSprite(c);
    if (s) sprites.add(s);
  }
  preload(sprites);
  preload(SECTORS.flatMap((n) => [`/backdrops/${n}.png`, `/board/path/${n}.png`, `/board/well/${n}.png`]));
  preload(CARDS.map((c) => cardImage(c, "sm")));
  // The mat and the seam between the two sides, under every match.
  preload(["/playmat.webp", "/board/seam.png"], true);
}

/**
 * What one match draws, first: the large pictures of every card in both decks (read on the table), their sprites, and
 * the road pieces between the Sectors it is played on.
 */
export function preloadMatch(s: GameState) {
  const ids = new Set<string>();
  for (const p of s.players) for (const id of [...p.deck, ...p.hand, ...p.discard, ...p.sectors, p.bossId]) ids.add(id);
  for (const i of s.inst) ids.add(i.cardId);
  const cards = [...ids].map((id) => {
    try {
      return card(id);
    } catch {
      return undefined;
    }
  });
  const sectors = new Set<number>();
  for (const c of cards) {
    const n = Number(/ks-bs-(\d+)/.exec(c?.id ?? "")?.[1] ?? 0);
    if (c?.type === "sector" && n >= 108 && n <= 130) sectors.add(n);
  }
  const joins: string[] = [];
  // Each pair's join, and each land's own seam (<n>-<n>, drawn wherever its art repeats).
  for (const a of sectors) for (const b of sectors) joins.push(`/board/trans/${a}-${b}.png`);
  preload(
    cards.flatMap((c) => (c ? [pixelSprite(c), cardImage(c, "md")] : [])).filter((u): u is string => !!u),
    true,
  );
  preload(joins, true);
  preload(SECTORS.map((n) => `/backdrops/${n}.png`));
}
