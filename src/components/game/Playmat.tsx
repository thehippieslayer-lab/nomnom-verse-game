/* eslint-disable react-refresh/only-export-components -- pointAt is shared with the table that renders this mat */
import { CardBack } from "@/components/game/table/CardBack";
import type { Fx } from "@/components/game/table/useMatch";
import { CARD_BY_ID, card, cardImage, faceImage, pixelSprite } from "@/data/cards";
import { laneOf, laneSectors } from "@/engine/board";
import { REGION, primaryOfSynergy, regionOfSynergy } from "@/data/regions";
import { heartsLeft } from "@/engine/engine";
import { genes, stat } from "@/engine/stats";
import { GENE_RULE } from "@/data/geneRules";
import TRANSITIONS from "@/data/transitions.json";
import PATHS_DRAWN from "@/data/paths.json";
import STAT_BOXES from "@/data/stat-boxes.json";
import { geneIcon } from "@/components/game/icons";
import type { GameState, Inst } from "@/engine/types";
import { memo, useSyncExternalStore } from "react";

/**
 * T3: what the board may be touched for. `sources` start an action, `targets` are where the selected one lands
 * (keys as in table/intents.ts). Without it the board is for looking only (a tap inspects).
 */
export type Pick = {
  sources: Set<string>;
  targets: Set<string>;
  selected: string | null;
  onKey: (key: string) => void;
  /** Two places tapped at once (a marker that is a target, standing on a target space): a choice of what lands on either. */
  onKeys?: (keys: string[]) => void;
  /** Nearby Enemies the selected card cannot Attack, and why ("Digging: can't be Attacked"). */
  why?: Map<string, string>;
};

/**
 * The card in play under the cursor, by instance (owner, 2026-12-05: "when you hover over a card in play its pip needs
 * to glow to show where it is on the board"): its pip glows on the Lane, and the other way round. Set by the table's
 * keyboard and controller cursor (2026-12-09), not by tracking the pointer.
 */
let pointed: string | null = null;
const pointedWatchers = new Set<() => void>();
export function pointAt(instId: string | null) {
  if (pointed === instId) return;
  pointed = instId;
  for (const w of pointedWatchers) w();
}
const watchPointed = (w: () => void) => (pointedWatchers.add(w), () => void pointedWatchers.delete(w));
function usePointed(instId: string): boolean {
  return useSyncExternalStore(watchPointed, () => pointed === instId, () => false);
}

/** The ring a card or space wears: selected, a target, able to act, caught in the last Attack. */
function ring(key: string, pick?: Pick, focus?: Set<string>): string {
  // B6 (owner's plan, 2026-12-07): what the picked card can reach glows lime and breathes; the rest dims (nn-picking).
  if (pick?.selected === key) return "nn-sel ring-[3px] ring-sky-300 z-10";
  if (pick?.targets.has(key)) return "nn-tgt ring-[3px] ring-[#8bd448] z-10";
  if (focus?.has(key)) return "ring-2 ring-red-400";
  if (pick?.sources.has(key)) return "ring-2 ring-emerald-400/90";
  return "";
}

/** Floating marks over a card: damage, heals, a KO. */
function Marks({ id, fx, upright }: { id: string; fx?: Fx[]; upright: boolean }) {
  const mine = (fx ?? []).filter((f) => f.target === id && (f.kind === "damage" || f.kind === "heal" || f.kind === "ko"));
  if (!mine.length) return null;
  return (
    <span className={`pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center gap-0.5 ${upright ? "rotate-180" : ""}`}>
      {mine.map((f) => (
        <span
          key={f.key}
          className={`animate-[nn-float_1.5s_ease-out_forwards] border-2 border-black px-1 font-['Press_Start_2P',monospace] text-[clamp(8px,1.3vw,15px)] tabular-nums shadow-[3px_3px_0_#000] ${
            f.kind === "damage" ? "bg-red-600 text-white" : f.kind === "heal" ? "bg-emerald-600 text-white" : "bg-black text-red-300"
          }`}
        >
          {f.kind === "damage" ? (f.amount ? `−${f.amount}` : "Blocked") : f.kind === "heal" ? `+${f.amount}` : "KO"}
        </span>
      ))}
    </span>
  );
}

/**
 * The playmat, laid out as the official one (public/playmat.webp, 823×487; rulebook p.5): Party slots and their Items
 * on the left, the five Sectors down the middle with the Entrance under S5, Nomster slots, Boss, Deck and Discard on
 * the right. Boxes are [x, y, w, h] in the mat's pixels, seen from the mat owner's seat. The slots are a little smaller
 * than the printed ones and drawn by the table itself, so the Lanes beside the Sectors can be wide (owner, 2026-12-05:
 * "the lane can be bigger to make things clearer") and each card has room under it for its plate; the printed mat
 * stays as a soft background.
 */
const W = 963;
const H = 487;
type Box = readonly [number, number, number, number];
const SLOT_W = 75;
const SLOT_H = 105;
/** The plate under each card: name, level and state; hearts, Power and AP; its genes. */
const PLATE_H = 38;
const ROWS = [6, 158, 310] as const;
const ITEMS: Box[] = ROWS.map((y) => [8, y, 150, SLOT_H] as const);
const PARTY: Box[] = ROWS.map((y) => [166, y, SLOT_W, SLOT_H] as const);
const SECTOR_Y = [8, 97, 185, 273, 361] as const;
/**
 * The Sector cards stand narrower than the mat prints them, so each Lane has a strip of its own beside them (owner,
 * 2026-12-05: "don't stack the character pips on top of the Sectors, put them to the side, that's the lane area"): the
 * mat owner's Party Lane on the left, their Nomster Lane (where the enemy Party walks) on the right, each space level
 * with its Sector.
 */
// A Sector lies sideways and shows its whole face (owner, 2026-12-05: "don't crop sectors down, keep them full card
// face"): 101 wide by 72 tall is a card on its side; the Lanes either side take the rest.
const SECTOR: Box[] = SECTOR_Y.map((y) => [431, y + 4, 101, 72] as const);
/** Each Sector's stretch of a Lane: as wide as the mat's gap allows, its full share of the column's height. */
// The Lanes widened (owner, 2026-12-08: "widen the lane and the pathway arts for more room"): the mat is 80 wider and
// the Items row 10 narrower, so each Lane is 140 across; the Sectors stay in the middle so the two mats line up. Again
// (owner, 2026-12-09: "widen the board a little so there's more room in the lanes for sprites to sit"): the mat 60
// wider, each Lane 170 across.
const LANE_W = 170;
const LANE_H = 84;
const LANE_PARTY: Box[] = SECTOR_Y.map((y) => [251, y, LANE_W, LANE_H] as const);
const LANE_NOM: Box[] = SECTOR_Y.map((y) => [542, y, LANE_W, LANE_H] as const);
/** The Sectors whose path is drawn (scripts/pixel-draw/paths.py). */
const PATHS = new Set<number>(PATHS_DRAWN);
/** A Sector's space marker (scripts/pixel-draw/paths.py): a thing of its place, a stump, a lily pad, a hatch. */
function wellOf(sid: string, _up: boolean): string | null {
  const n = sectorNo(sid);
  return PATHS.has(n) ? `url(/board/well/${n}.png)` : null;
}
/** The drawn transitions between two Sectors' lands (scripts/pixel-draw/transitions.py), as "<upper>-<lower>" card numbers. */
const DRAWN = new Set<string>(TRANSITIONS);
/** A Sector's card number (108-130), 0 for a face-down or virtual one. */
function sectorNo(sid: string): number {
  const c = CARD_BY_ID[sid];
  return c && c.virtual !== "hidden" ? Number(/ks-bs-(\d+)/.exec(c.id)?.[1] ?? 0) : 0;
}
/** The transition drawn for the join above Sector `index`, as seen from the mat's own seat or turned round, if any. */
function joinAbove(sectors: readonly string[], index: number, up: boolean): string | null {
  if (index === 0) return null;
  const [hi, lo] = up ? [sectors[index]!, sectors[index - 1]!] : [sectors[index - 1]!, sectors[index]!];
  const key = `${sectorNo(hi)}-${sectorNo(lo)}`;
  return DRAWN.has(key) ? key : null;
}
/** How far a Sector's land reaches up into the one before it, where the two break into each other (mat pixels). */
const SEAM = 14;

/** The width a piece's floating numbers take beside its face, in the mat's pixels. */
const PIP_PLATE = 22;


/**
 * Where a Sector card prints its space pins, as a share of the card's height (measured on every face: one pin sits at
 * the middle, two at a third and two thirds, three at a fifth, the middle and four fifths). A Lane's spaces sit level
 * with them (owner, 2026-12-08: "make sure the sector spaces match up with the pips on the sector cards").
 */
const PINS: Record<number, number[]> = { 1: [0.488], 2: [0.344, 0.64], 3: [0.192, 0.488, 0.8] };
/** The k-th space (top to bottom on screen) of a Sector with n spaces: its top and height as % of the Lane's stretch. */
function pinAt(n: number, k: number, up: boolean): { top: number; height: number; h: number } {
  const fs = PINS[n] ?? Array.from({ length: n }, (_, i) => (i + 0.5) / n);
  // On the far mat the whole mat is turned round: the card's top is at the stretch's bottom.
  const f = up ? 1 - fs[n - 1 - k]! : fs[k]!;
  const [, sy, , sh] = SECTOR[0]!;
  const cy = sy - SECTOR_Y[0] + f * sh; // the pin's height in the stretch, mat pixels
  const h = n === 1 ? 66 : n === 2 ? 30 : 23; // each space's height, mat pixels: as tall as the pins' spacing allows
  return { top: ((cy - h / 2) / LANE_H) * 100, height: (h / LANE_H) * 100, h };
}
/** How the pieces on one space are laid out at its fixed height h (mat pixels): as stretchLayout does for one space. */
function spaceLayout(count: number, h: number): { size: number; stats: boolean } {
  const cols = count <= 2 ? 1 : count <= 4 ? 2 : 3;
  const rows = Math.max(1, Math.ceil(count / cols));
  const cell = (LANE_W * 0.96) / cols - 2;
  const stats = count <= 2;
  const side = Math.min(h / rows - 1, stats ? cell - PIP_PLATE : cell);
  return { size: (side / h) * 100, stats };
}

const ENTRANCE: Box = [411, 448, 140, 26];
/** N1–N6: N1 N3 N5 across the top row, N2 N4 N6 under them. */
const NCOLS = [720, 803, 886] as const;
const NOMSTER: Box[] = NCOLS.flatMap((x) => [ROWS[0], ROWS[1]].map((y) => [x, y, SLOT_W, SLOT_H] as const));
const BOSS: Box = [NCOLS[0], ROWS[2], SLOT_W, SLOT_H];
const DECK: Box = [NCOLS[1], ROWS[2], SLOT_W, SLOT_H];
const DISCARD: Box = [NCOLS[2], ROWS[2], SLOT_W, SLOT_H];

const at = ([x, y, w, h]: Box) => ({
  left: `${(x / W) * 100}%`,
  top: `${(y / H) * 100}%`,
  width: `${(w / W) * 100}%`,
  height: `${(h / H) * 100}%`,
});

function slotName(i: Inst): string {
  return i.loc === "boss" ? "B" : i.loc === "party" ? `P${i.slot + 1}` : `N${i.slot + 1}`;
}


/** A small pixel sword: Power, the damage an Attack deals. */
function Sword() {
  return (
    <svg viewBox="0 0 8 8" className="mr-[1px] inline-block h-[1em] w-[1em] align-[-0.1em]" shapeRendering="crispEdges" aria-hidden>
      <path d="M6 0h2v2h-1v1h-1v1h-1v1h-1v-1h-1v-1h1v-1h1v-1h1z" fill="currentColor" />
      <path d="M1 4h1v1h1v1h1v1h-1v-1h-1v1h-1v1h-1v-1h1v-1h-1v-1h1z" fill="currentColor" />
    </svg>
  );
}

/** Small pixel icons for the stat badges standing out from a card: a boot for move, a star for utility (Sword: power). */
function Boot() {
  return (
    <svg viewBox="0 0 8 8" className="inline-block h-[1em] w-[1em]" shapeRendering="crispEdges" aria-hidden>
      <path d="M2 0h3v4h2v1h1v2h-7v-3h1z" fill="currentColor" />
    </svg>
  );
}
function Star() {
  return (
    <svg viewBox="0 0 8 8" className="inline-block h-[1em] w-[1em]" shapeRendering="crispEdges" aria-hidden>
      <path d="M3 0h2v2h3v2h-1v1h1v3h-2v-1h-2v1h-2v-3h1v-1h-1v-2h3z" fill="currentColor" />
    </svg>
  );
}

/** AP as the card's blue pills: lit for AP left, dark for AP spent (up to the card's AP this turn). */
function Pips({ left, max }: { left: number; max: number }) {
  const n = Math.max(left, max);
  if (n <= 0) return <span className="text-[clamp(6px,0.8vw,9px)] font-semibold text-white/60">0 AP</span>;
  return (
    <span className="flex items-center gap-[2px]" title={`${left} of ${max} AP left`}>
      {Array.from({ length: Math.min(n, 5) }, (_, k) => (
        <span key={k} className={`nn-pill ${k < left ? "" : "nn-pill-spent"}`} />
      ))}
    </span>
  );
}

/**
 * The whole illustration, uncropped (owner, 2026-12-05: "full body for the card faces; the face only for the pips in the
 * Sectors"): the picture is wider than a card, so it sits in the middle at full width over a blurred, darkened copy of
 * itself that fills the card's shape.
 */
function FullArt({ src, alt }: { src: string; alt: string }) {
  return (
    <>
      <img src={src} alt="" aria-hidden draggable={false} className="absolute inset-0 h-full w-full scale-125 object-cover blur-[6px] brightness-[0.45] saturate-150" />
      <img src={src} alt={alt} draggable={false} className="absolute inset-0 h-full w-full object-contain" />
    </>
  );
}

/**
 * A card standing in its slot: its whole printed face (owner, 2026-12-06), and under it a plate with its name, hearts, Power, AP, level, genes and
 * state (owner, 2026-12-05: "make sure the overlay isn't blocking the card art, set it on the outside of the art
 * frame"). The plate sits in the gap the mat leaves under each slot; it stays under the card in the mat's own frame, so
 * on the far mat it shows above the card, where that mat has room.
 */
function SlotCard({ inst, state, upright, onInspect, pick, fx, focus }: { inst: Inst; state: GameState; upright: boolean; onInspect: (id: string) => void; pick?: Pick; fx?: Fx[]; focus?: Set<string> }) {
  const c = card(inst.cardId);
  const key = `inst:${inst.id}`;
  const live = pick && (pick.sources.has(key) || pick.targets.has(key));
  const hidden = c.virtual === "hidden";
  const left = heartsLeft(state, inst);
  const max = hidden ? 0 : stat(state, inst, "hearts");
  const apMax = hidden ? 0 : stat(state, inst, "ap");
  const power = hidden ? 0 : stat(state, inst, "power");
  const hurt = left < max;
  const gs = hidden ? [] : genes(state, inst);
  const status = [inst.resting && "Resting", inst.stunned && "Stunned", inst.digging && "Digging"].filter(Boolean).join(" · ");
  const lit = usePointed(inst.id);
  return (
    <>
      <button
        type="button"
        onClick={() => (live ? pick!.onKey(key) : onInspect(inst.cardId))}
        title={hidden ? "Face-down card" : `${c.label ?? c.name}${status ? ` (${status})` : ""}${pick?.why?.has(key) ? ` (${pick.why.get(key)})` : ""}`}
        data-inst={inst.id}
        data-key={key}
        data-kind="card"
        className={`relative h-full w-full rounded-[6px] border-2 transition-transform ${inst.owner === 0 ? "border-sky-200/80" : "border-red-300/80"} ${upright ? "rotate-180" : ""} ${ring(key, pick, focus)} ${lit ? "nn-lit" : ""}`}
      >
        {/* A Resting card turns sideways, as on the table (tapped); it straightens when it wakes. */}
        <span
          className={`absolute inset-0 overflow-hidden rounded-[4px] ${inst.resting ? "brightness-[0.6] saturate-50" : inst.stunned ? "brightness-75 hue-rotate-[200deg]" : ""}`}
          style={{ transform: inst.resting ? "rotate(90deg) scale(0.7)" : "none", transition: "transform 320ms ease, filter 320ms" }}
        >
          {/* The whole printed card face (owner, 2026-12-06: "use the whole card face, take out the full arts"). */}
          {hidden ? <CardBack /> : <img src={cardImage(c, "md")} alt={c.label ?? c.name} draggable={false} className="absolute inset-0 h-full w-full object-cover" />}
        </span>
        {pick?.why?.has(key) && <WhyNot text={pick.why.get(key)!} />}
        {!hidden && <LiveStats inst={inst} state={state} />}
        <Marks id={inst.id} fx={fx} upright={false} />
      </button>
      {!hidden && (
        <span
          style={{ height: `${(PLATE_H / SLOT_H) * 100}%` }}
          // B4 (owner's plan, 2026-12-07): the plate takes the card's own parts: its name on a name plate, hearts in a
          // red heart badge, AP as the card's blue pills, the level as a green Lvl tag; edged blue for the near seat's
          // bodies and red for the far seat's.
          className={`nn-stat pointer-events-none absolute inset-x-[-3%] top-full z-[2] mt-[2px] flex flex-col justify-evenly whitespace-nowrap px-[3px] font-['Press_Start_2P',monospace] leading-none text-[#f4ead2] ${
            inst.owner === 0 ? "nn-stat-near" : "nn-stat-far"
          } ${upright ? "rotate-180" : ""}`}
        >
          {/* Its name, level and state. */}
          <span className="flex min-w-0 items-center gap-[3px] overflow-hidden">
            <span className="nn-stat-name min-w-0 flex-1 truncate text-[length:7.5cqw]">{c.label ?? c.name}</span>
            {inst.level > 0 && (
              <span key={`lv${inst.level}`} className="nn-stat-lvl shrink-0 animate-[nn-pop_0.6s_ease-out] text-[length:6.5cqw] leading-none" title={`Level ${inst.level}`}>
                Lvl.{inst.level}
              </span>
            )}
            {status && (
              <span className="nn-stat-tag shrink-0 text-[length:6.5cqw] leading-none" title={status}>
                {[inst.resting && "REST", inst.stunned && "STUN", inst.digging && "DIG"].filter(Boolean).join("·")}
              </span>
            )}
          </span>
          {/* Hearts and damage, Power and AP, big enough to read at a glance (owner, 2026-12-05). */}
          <span className="flex min-w-0 items-center gap-[4px] overflow-hidden text-[length:10cqw] [&>*]:shrink-0">
            <span className="flex items-center gap-[2px]" title={`${left} of ${max} hearts`}>
              {/* The card's red heart badge, the hearts left inside it. */}
              <span className={`nn-heart ${hurt ? "nn-heart-hurt" : ""}`}>{left}</span>
              {hurt && <span className="text-[0.7em] text-white/60">/{max}</span>}
            </span>
            {power > 0 && (
              <span className="text-[#ffe14d]" title={`Power ${power}: the damage its Attack deals`}>
                <Sword />{power}
              </span>
            )}
            <span className="ml-auto"><Pips left={inst.ap} max={apMax} /></span>
          </span>
          {/* Its Genetics (owner, 2026-12-05: "the card overlays need to include things like Genetics"): each gene's
              icon, with its name when there is room. */}
          <span className="pointer-events-auto flex min-h-[1.2em] min-w-0 items-center gap-[3px] overflow-hidden text-[length:6cqw] text-[#cfe9ff]">
            {gs.length === 0 ? (
              <span className="text-white/35">NO GENES</span>
            ) : (
              gs.slice(0, 6).map((g, _, shown) => {
                // Names when they fit on the line (about 12 letters), the icons alone when not.
                const named = shown.reduce((t, x) => t + (GENE_RULE.get(x)?.name ?? x).length, 0) <= 12;
                const url = geneIcon(g);
                const name = GENE_RULE.get(g)?.name ?? g;
                return (
                  <span key={g} className="flex shrink-0 items-center gap-[1px]" title={`${name}: ${GENE_RULE.get(g)?.text ?? ""}`}>
                    {url && <img src={url} alt="" className="aspect-square w-[13cqw] rounded-full bg-white/90 p-[1px]" draggable={false} />}
                    {named && <span>{name.toUpperCase()}</span>}
                  </span>
                );
              })
            )}
          </span>
        </span>
      )}
    </>
  );
}

/**
 * A card in play's current stats over its printed ones (owner, 2026-12-08: "add a stat overlay on cards in play to show
 * what their current stats are, when you zoom out they should pop out of the card and stay readable, when you zoom in
 * they jump back inside the card frame and lay on top of the actual card face stats"). Zoomed in (the board's
 * `nn-zin`), each badge sits on the face exactly over the stat it replaces, drawn like it: the red heart, the blue AP
 * pills, the round move, power and XP badges. Zoomed out, the badges stand out from the card's left edge at a size that
 * stays readable whatever the zoom. A stat above what is printed is lit green, below it red.
 */
type SBox = { x: number; y: number; w: number; h: number };
/** Where a card's face prints each stat (scripts/stat-boxes.py: the owner's labelled boxes per card, else its type's). */
const FACE_BOXES = STAT_BOXES as unknown as Record<string, Partial<Record<"hearts" | "ap" | "cost" | "move" | "power" | "utility" | "xp", SBox>>>;
const TYPE_BOXES: Record<string, Record<string, SBox>> = {
  unit: { hearts: { x: 0.085, y: 0.642, w: 0.127, h: 0.095 }, ap: { x: 0.693, y: 0.698, w: 0.081, h: 0.043 }, move: { x: 0.8, y: 0.6, w: 0.15, h: 0.1 }, power: { x: 0.8, y: 0.7, w: 0.15, h: 0.1 }, utility: { x: 0.8, y: 0.8, w: 0.15, h: 0.095 } },
  boss: { hearts: { x: 0.085, y: 0.642, w: 0.127, h: 0.095 }, ap: { x: 0.693, y: 0.698, w: 0.081, h: 0.043 }, power: { x: 0.7883, y: 0.6417, w: 0.157, h: 0.1691 } },
};
function faceBox(c: { id: string; type: string }, k: string): Record<string, string> {
  const n = /ks-bs-(\d+)/.exec(c.id)?.[1] ?? "";
  const b = FACE_BOXES[n]?.[k as "hearts"] ?? TYPE_BOXES[c.type === "boss" ? "boss" : "unit"]![k];
  if (!b) return {};
  return { ["--x"]: `${b.x * 100}%`, ["--y"]: `${b.y * 100}%`, ["--w"]: `${b.w * 100}%`, ["--h"]: `${b.h * 100}%` };
}

function LiveStats({ inst, state }: { inst: Inst; state: GameState }) {
  const c = card(inst.cardId);
  const hearts = heartsLeft(state, inst);
  const maxH = stat(state, inst, "hearts");
  const ap = stat(state, inst, "ap");
  const move = stat(state, inst, "move");
  const power = stat(state, inst, "power");
  const util = stat(state, inst, "utility");
  const base = (k: "move" | "power" | "utility" | "ap") => (c as unknown as Record<string, number | null | undefined>)[k] ?? null;
  const tone = (now: number, was: number | null) => (was === null || now === was ? "" : now > was ? "nn-ls-up" : "nn-ls-down");
  const boss = inst.loc === "boss";
  return (
    // A Resting card lies sideways: its badges stay standing out from it even zoomed in (nn-ls-out).
    <span aria-hidden className={`nn-ls pointer-events-none absolute inset-0 z-[3] ${inst.resting ? "nn-ls-out" : ""}`}>
      <span className={`nn-ls-b nn-ls-heart ${hearts < maxH ? "nn-ls-down" : ""}`} style={faceBox(c, "hearts")}>
        {hearts}
      </span>
      <span className="nn-ls-b nn-ls-ap" style={faceBox(c, "ap")}>
        {Array.from({ length: Math.min(Math.max(ap, inst.ap), 5) }, (_, k) => (
          <i key={k} className={k < inst.ap ? "" : "nn-ls-spent"} />
        ))}
      </span>
      {!boss && move > 0 && (
        <span className={`nn-ls-b nn-ls-round ${tone(move, base("move"))}`} style={faceBox(c, "move")}>
          <b className="nn-ls-ic"><Boot /></b>{move}
        </span>
      )}
      {power > 0 && (
        <span className={`nn-ls-b nn-ls-round ${tone(power, base("power"))}`} style={faceBox(c, "power")}>
          <b className="nn-ls-ic"><Sword /></b>{power}
        </span>
      )}
      {!boss && c.type === "champion" && util > 0 && (
        <span className={`nn-ls-b nn-ls-round ${tone(util, base("utility"))}`} style={faceBox(c, "utility")}>
          <b className="nn-ls-ic"><Star /></b>{util}
        </span>
      )}
    </span>
  );
}

/** On a card the selected one cannot Attack: a no-entry mark and the reason, short. */
function WhyNot({ text, small = false }: { text: string; small?: boolean }) {
  return small ? (
    <span className="absolute inset-0 flex items-center justify-center bg-black/55 text-[clamp(8px,1vw,12px)] text-[#ff5d8f]" title={text} aria-label={text}>
      ⊘
    </span>
  ) : (
    <span className="pointer-events-none absolute inset-x-[-6%] top-[2%] z-20 border-2 border-[#ff5d8f] bg-[#1a0d1f]/95 px-[2px] py-[2px] text-center font-['Press_Start_2P',monospace] text-[clamp(4px,0.55vw,7px)] leading-tight text-[#ffb3c8] shadow" aria-label={text}>
      ⊘ {text.split(":")[0]}
    </span>
  );
}

/** A Sector's band: its region's sky, colour and ground, a faint texture of the land, and its accent for the frame. */
/**
 * A Sector's primary colour, as its card prints its region (owner, 2026-12-08: "when movement spaces are highlighted for
 * moving make them light up with that sector's primary color").
 */
function primaryOf(sid: string): string {
  const c = CARD_BY_ID[sid];
  return c && c.virtual !== "hidden" ? primaryOfSynergy(c.synergy) : "#8bd448";
}

function bandLook(sid: string): { background: string; accent: string } {
  const c = CARD_BY_ID[sid];
  const r = c && c.virtual !== "hidden" ? REGION.get(regionOfSynergy(c.synergy) ?? "city") : undefined;
  const ground = r ? r.colours.ground : "#1a2240";
  const sky = r ? r.colours.sky : "#10162c";
  const accent = r ? r.colours.accent : "#3a4a8a";
  return {
    background: `repeating-linear-gradient(135deg, rgba(255,255,255,0.05) 0 3px, transparent 3px 9px), linear-gradient(to bottom, ${sky}, color-mix(in srgb, ${accent} 38%, ${sky}) 50%, color-mix(in srgb, ${ground} 80%, ${accent}))`,
    accent,
  };
}

/**
 * A location marker (a pip) on a Sector space: the face of the card it stands for, a square never squeezed (`size`: its
 * height as a share of the space's). Its slot, hearts and Power beside it when there is room, else under it on the
 * pointer. It glows while its card is pointed at, on the Lane or in its slot.
 */
function Marker({ inst, state, upright, pick, fx, focus, onInspect, spaceKey, size = 100, stats = true }: { inst: Inst; state: GameState; upright: boolean; pick?: Pick; fx?: Fx[]; focus?: Set<string>; onInspect: (id: string) => void; spaceKey?: string; size?: number; stats?: boolean }) {
  const key = `inst:${inst.id}`;
  const live = pick && (pick.sources.has(key) || pick.targets.has(key));
  const c = card(inst.cardId);
  const lit = usePointed(inst.id);
  const hidden = c.virtual === "hidden";
  const sprite = hidden ? null : pixelSprite(c);
  const hearts = hidden ? null : heartsLeft(state, inst);
  const power = hidden ? 0 : stat(state, inst, "power");
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        const spaceTarget = !!spaceKey && !!pick?.targets.has(spaceKey);
        // A card selected and its space a target (a Move onto an occupied space): the space, unless this card is also a
        // target of the selected one, then a choice of the two (owner, 2026-12-04: a click to Move kept selecting the
        // card standing there instead).
        if (pick?.selected && spaceTarget && pick.targets.has(key)) {
          if (pick.onKeys) pick.onKeys([key, spaceKey!]);
          else pick.onKey(key);
        }
        else if (pick?.selected && spaceTarget) pick.onKey(spaceKey!);
        else if (live) pick!.onKey(key);
        else if (spaceTarget) pick!.onKey(spaceKey!);
        else onInspect(inst.cardId);
      }}
      title={hidden ? "Face-down card" : `${c.label ?? c.name} (${slotName(inst)}: ${hearts} hearts, Power ${power})${pick?.why?.has(key) ? ` (${pick.why.get(key)})` : ""}`}
      data-key={key}
      data-kind="marker"
      style={{ height: `${size}%`, ["--pf" as string]: `min(${(size * 0.46).toFixed(1)}cqh, 7cqw)`, ...(stats ? { [upright ? "marginLeft" : "marginRight"]: "calc(var(--pf) * 3.2)" } : {}) }}
      className={`group pointer-events-auto relative flex shrink-0 items-stretch leading-none transition-[transform,margin] duration-150 hover:z-40 hover:scale-[1.8] ${
        upright ? "rotate-180" : ""
      } ${lit ? "nn-lit z-40 scale-[1.35]" : ""}`}
    >
      {/* The face, clean and square (owner, 2026-12-05: "the overlay shouldn't block the art"). */}
      <span className={`relative block aspect-square h-full overflow-hidden rounded-[5px] border-2 shadow-[1px_1px_0_#000] ${inst.owner === 0 ? "border-sky-300 bg-[radial-gradient(ellipse_at_50%_85%,#2a5a9a,#0c1d3a_70%)]" : "border-red-400 bg-[radial-gradient(ellipse_at_50%_85%,#9a2a3a,#3a0c16_70%)]"} ${ring(key, pick, focus)}`}>
        {/* Its pixel sprite (owner, 2026-12-07: "show sprites on the board in the sectors and cards in the regular card
            zones"), standing on a dark floor; the face crop where a card has no sprite. */}
        {hidden ? <CardBack /> : sprite ? null : c.art ? <img src={faceImage(c)} alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover" /> : <CardBack />}
        {pick?.why?.has(key) && <WhyNot text={pick.why.get(key)!} small />}
      </span>
      {/* The sprite stands on its floor and rises out of the frame (owner, 2026-12-07: "make the sprites bigger"). */}
      {sprite && (
        <img
          src={sprite}
          alt=""
          draggable={false}
          className="pointer-events-none absolute bottom-[4%] left-0 z-[1] aspect-square h-[175%] max-w-none object-contain object-bottom [image-rendering:pixelated] [filter:drop-shadow(1px_0_0_#000)_drop-shadow(-1px_0_0_#000)_drop-shadow(0_1px_0_#000)_drop-shadow(0_-1px_0_#000)]"
          style={{ translate: "-21.43% 0" }}
        />
      )}
      {/* Its numbers float beside the sprite, outlined, with no box (owner, 2026-12-09: "have them float around the
          sprites instead of a big box"): its slot at the top, Power, then hearts at its feet. Where a space is crowded
          they show only while the pointer is on it. */}
      {!hidden && (
        <span
          className={`nn-float pointer-events-none absolute left-[calc(100%+0.15em)] z-[2] flex flex-col items-start gap-[0.2em] whitespace-nowrap font-['Press_Start_2P',monospace] text-[length:var(--pf)] leading-none text-white ${
            stats ? "bottom-0" : "bottom-0 hidden group-hover:flex"
          }`}
        >
          <span className={`text-[0.8em] ${inst.owner === 0 ? "text-sky-200" : "text-red-200"}`}>{slotName(inst)}</span>
          {power > 0 && <span className="text-[#ffe14d]"><Sword />{power}</span>}
          {hearts !== null && <span className={hearts < stat(state, inst, "hearts") ? "text-[#ff8fa3]" : "text-[#ffd0da]"}>♥{hearts}</span>}
        </span>
      )}
      <Marks id={inst.id} fx={fx} upright={false} />
    </button>
  );
}

/**
 * One explorer's playmat. `flipped` turns it to face the far seat; card faces and labels on it are
 * turned back so they still read the right way up.
 *
 * On each Sector the left half is the mat owner's Party lane (they walk it from the Entrance upward,
 * S5 to S1) and the right half is the mat owner's Nomster lane, where the enemy Party walks down
 * (S1 to S5). Each half has as many spaces as the Sector card prints.
 */
/** One explorer's mat. Memoised (below): it redraws only when its props change. */
function PlaymatView({
  state,
  owner,
  flipped,
  onInspect,
  pick,
  fx,
  focus,
}: {
  state: GameState;
  owner: 0 | 1;
  flipped: boolean;
  onInspect: (id: string) => void;
  pick?: Pick;
  fx?: Fx[];
  focus?: Set<string>;
}) {
  const p = state.players[owner]!;
  const enemy = (owner ^ 1) as 0 | 1;
  const bodies = state.inst.filter((i) => i.loc === "party" || i.loc === "nomster" || i.loc === "boss");
  const mine = bodies.filter((i) => i.owner === owner);
  const on = (lane: 0 | 1, space: number) => bodies.filter((b) => laneOf(b) === lane && b.space === space);
  const ownLane = laneSectors(state, owner);
  const nomLane = laneSectors(state, enemy);
  const up = flipped;

  return (
    <div
      className={`relative aspect-[963/487] w-full select-none overflow-hidden rounded-[12px] bg-[#0b1024] ${flipped ? "rotate-180" : ""} ${pick?.selected && pick.targets.size ? "nn-picking" : ""}`}
      aria-label={`${p.name}'s playmat`}
    >
      {/* The printed mat as a soft background (its slots are drawn by the table, a little smaller, to widen the Lanes). */}
      <div aria-hidden className="pointer-events-none absolute inset-[-2%] bg-cover bg-center blur-[3px] brightness-[0.34] saturate-[1.1]" style={{ backgroundImage: "url(/playmat.webp)" }} />
      {/* B1 (owner, 2026-12-07: "keep the playmat"): the mat stays, darker toward its edges so the zones stand out, and
          each side takes its owner's colour, cool for the near seat and warm for the far one, as their cards' frames do. */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(ellipse 75% 70% at 50% 50%, transparent 35%, rgba(4,6,16,0.6)), linear-gradient(${owner === 0 ? "rgba(40,100,200,0.16), rgba(40,100,200,0.06)" : "rgba(200,50,60,0.16), rgba(200,50,60,0.06)"})`,
        }}
      />
      {[
        ...PARTY.map((b, k) => ({ b, label: `P${k + 1}` })),
        ...ITEMS.map((b) => ({ b, label: "ITEMS" })),
        ...NOMSTER.map((b, k) => ({ b, label: `N${k + 1}` })),
        { b: BOSS, label: "BOSS" },
        { b: DECK, label: "DECK" },
        { b: DISCARD, label: "DISCARD" },
        { b: ENTRANCE, label: "ENTRANCE" },
      ].map(({ b, label }, k) => (
        // B3 (owner, 2026-12-08: "turn the card slots into sockets"): each slot is a dark socket set into the mat, cut
        // corners like the card's text box, a riveted metal rim, and its name on a small plate at its foot.
        <div key={`frame${k}`} aria-hidden className={`nn-socket pointer-events-none absolute ${label === "ENTRANCE" ? "nn-socket-flat" : ""}`} style={at(b)}>
          <span className={`nn-socket-plate ${flipped ? "rotate-180" : ""}`}>{label}</span>
        </div>
      ))}
      {PARTY.map((box, n) => {
        const body = mine.find((i) => i.loc === "party" && i.slot === n);
        const gear = body?.gear ?? [];
        return (
          <div key={`p${n}`}>
            <div className="absolute p-[0.3%] [container-type:size]" style={at(box)}>
              {body ? (
                <SlotCard inst={body} state={state} upright={up} onInspect={onInspect} pick={pick} fx={fx} focus={focus} />
              ) : (
                owner === state.active &&
                pick?.targets.has(`slot:party:${n}`) && (
                  <button
                    type="button"
                    data-key={`slot:party:${n}`}
                    onClick={() => pick.onKey(`slot:party:${n}`)}
                    className="nn-tgt nn-call h-full w-full rounded-[6px] text-[clamp(7px,1.1vw,12px)] font-semibold"
                  >
                    <span className={up ? "inline-block rotate-180" : ""}>Call here</span>
                  </button>
                )
              )}
            </div>
            <div className="absolute flex items-center gap-[2%] p-[0.6%]" style={at(ITEMS[n]!)}>
              {gear.map((g) => {
                const c = CARD_BY_ID[g.cardId];
                if (!c) return null;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => onInspect(g.cardId)}
                    title={`${c.label ?? c.name} (${g.role})`}
                    className={`relative h-full overflow-hidden rounded-[4px] border ${g.role === "packed" ? "border-dashed border-muted opacity-60" : g.role === "hex" ? "border-danger" : "border-line"} ${up ? "rotate-180" : ""}`}
                  >
                    <span className="relative block aspect-[5/7] h-full"><FullArt src={cardImage(c, "art")} alt={c.label ?? c.name} /></span>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}

      {/* The Lanes as one landscape (owner, 2026-12-05: "make the lane its own area that corresponds with sector spaces.
          Make lane UI match the sector it's in and blend into the next one like changing landscapes"): each Sector's
          stretch of both Lanes shows its pixel backdrop, fading into the next Sector's above and below, a thin line of
          the region's colour where one Sector's spaces end. */}
      {p.sectors.map((sid, index) => {
        const look = bandLook(sid);
        const n = sectorNo(sid);
        const art = n >= 108 && n <= 130 ? `url(/backdrops/${n}.png)` : "none";
        // Its path up the Lane (owner, 2026-12-08: "the lane needs to look like a pathway or road that cut through the
        // sectors and continues on in the next sector"), drawn over its backdrop at the same scale.
        const path = PATHS.has(n) ? `url(/board/path/${n}.png)` : "none";
        const first = index === 0;
        const last = index === p.sectors.length - 1;
        // A drawn transition takes the join; without one, this land reaches up into the one before with the pixel seam.
        const blend = !first && !joinAbove(p.sectors, index, up);
        return [LANE_PARTY[index]!, LANE_NOM[index]!].map(([x, y, w, h], k) => (
          <div
            key={`land${index}-${k}`}
            aria-hidden
            className={`nn-land pointer-events-none absolute ${up ? "nn-up" : ""} ${blend ? "nn-seamed" : ""}`}
            style={{
              ...at([x - 3, y - (first ? 1 : blend ? SEAM : 0), w + 6, h + (first ? 1 : blend ? SEAM : 0) + (last ? 1 : 0)]),
              ["--land" as string]: art,
              ["--path" as string]: path,
              ["--rail-bg" as string]: look.background,
              ["--accent" as string]: look.accent,
              ["--seam" as string]: blend ? `${((SEAM * 1.3) / (h + SEAM)) * 100}%` : "0%",
            }}
          >
            {/* Where this Sector's spaces begin (owner, 2026-12-07: "make the sector boundaries a little clearer"). */}
            {blend && <span className="nn-land-edge" style={{ top: `${(SEAM / (h + SEAM)) * 100}%` }} />}
          </div>
        ));
      })}
      {/* The drawn transitions (owner, 2026-12-07: "put them on the board"): a strip over each join that has one, the
          upper land's ground running into the lower land's top, drawn at the backdrops' own scale. */}
      {p.sectors.map((_, index) => {
        const key = joinAbove(p.sectors, index, up);
        if (!key) return null;
        // The strip is 56 backdrop rows: 20 over the upper land, 36 over the lower; its row 20 lies on the join.
        // The backdrops fill their Lanes by width now the Lanes are wide (cover: 320 backdrop columns across a Lane).
        const scale = (LANE_W + 6) / 320;
        const tall = 56 * scale;
        return [LANE_PARTY[index]!, LANE_NOM[index]!].map(([x, y, w], k) => (
          <div
            key={`join${index}-${k}`}
            aria-hidden
            className={`nn-join pointer-events-none absolute ${up ? "rotate-180" : ""}`}
            style={{ ...at([x - 3, up ? y - 2 - 36 * scale : y - 2 - 20 * scale, w + 6, tall]), ["--join" as string]: `url(/board/trans/${key}.png)` }}
          />
        ));
      })}
      {/* Each Sector card sits in a frame of the card's orange metal with its number on a round badge (B2). */}
      {p.sectors.map((sid, index) => {
        const look = bandLook(sid);
        const [x, y, w, h] = SECTOR[index]!;
        return (
          <div key={`rail${index}`} aria-hidden className="pointer-events-none absolute" style={{ ...at([x - 3, y - 3, w + 6, h + 6]), ["--accent" as string]: look.accent }}>
            <span className={`nn-rail-badge absolute ${up ? "bottom-0 right-0 translate-x-[40%] translate-y-[40%] rotate-180" : "left-0 top-0 -translate-x-[40%] -translate-y-[40%]"}`}>{index + 1}</span>
          </div>
        );
      })}
      {p.sectors.map((sid, index) => {
        const box = SECTOR[index];
        if (!box) return null;
        const c = CARD_BY_ID[sid];
        return (
          <div key={`s${index}`} className="absolute" style={at(box)}>
            <button
              type="button"
              onClick={() => {
                const key = `sector:${owner}:${index}`;
                if (pick && (pick.sources.has(key) || pick.targets.has(key))) pick.onKey(key);
                else onInspect(sid);
              }}
              title={`${c?.label ?? c?.name ?? ""}${state.stage === 1 ? " (Sector effects are off in Basics)" : ""}`}
              data-key={`sector:${owner}:${index}`}
              className={`absolute inset-0 overflow-hidden rounded-[4px] ${ring(`sector:${owner}:${index}`, pick)}`}
            >
              {c?.virtual === "hidden" ? (
                <span className="absolute inset-[6%] block overflow-hidden rounded-[4px]">
                  <CardBack wide />
                </span>
              ) : c && (
                <img
                  src={cardImage(c, "sm")}
                  alt={c.label ?? c.name}
                  draggable={false}
                  // Basics (rules stage 1): a Sector is only its spaces, its effect off: drawn faded.
                  className={`absolute left-1/2 top-1/2 aspect-[5/7] w-[71.43%] max-w-none -translate-x-1/2 -translate-y-1/2 ${state.stage === 1 ? "opacity-35 grayscale" : ""} ${up ? "rotate-90" : "-rotate-90"}`}
                />
              )}
            </button>
            {/* Relics lie under the Sector (rulebook p.11): shown between the two Lanes. */}
            <div className="pointer-events-none absolute inset-x-[10%] bottom-[4%] flex flex-col items-center gap-[4%]">
              {state.inst
                .filter((r) => r.loc === "relic" && r.sector?.owner === owner && r.sector.index === index)
                .map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    data-relic={r.id}
                    data-key={`inst:${r.id}`}
                    data-kind="marker"
                    onClick={() => {
                      const key = `inst:${r.id}`;
                      if (pick && (pick.sources.has(key) || pick.targets.has(key))) pick.onKey(key);
                      else onInspect(r.cardId);
                    }}
                    title={`${card(r.cardId).name} (Relic, ${state.players[r.owner]!.name})`}
                    className={`pointer-events-auto relative rounded-[3px] px-[3px] text-[clamp(6px,0.9vw,10px)] font-semibold leading-tight tabular-nums shadow ${
                      r.owner === 0 ? "bg-accent text-accent-fg" : "bg-danger text-fg"
                    } ${up ? "rotate-180" : ""} ${ring(`inst:${r.id}`, pick, focus)}`}
                  >
                    R {heartsLeft(state, r)}♥
                    <Marks id={r.id} fx={fx} upright={false} />
                  </button>
                ))}
            </div>
          </div>
        );
      })}
      {/* The Lanes' spaces, beside their Sectors. */}
      {p.sectors.map((_, index) => {
        const own = ownLane.find((x) => x.owner === owner && x.index === index);
        const nom = nomLane.find((x) => x.owner === owner && x.index === index);
        // Party Lane: walking order runs bottom to top. Nomster Lane: top to bottom.
        const partySpaces = own ? Array.from({ length: own.spaces }, (_, j) => own.first + j).reverse() : [];
        const nomSpaces = nom ? Array.from({ length: nom.spaces }, (_, j) => nom.first + j) : [];
        return (
          <div key={`l${index}`}>
            {[
              { spaces: partySpaces, lane: owner, box: LANE_PARTY[index]!, side: "p" },
              { spaces: nomSpaces, lane: enemy, box: LANE_NOM[index]!, side: "n" },
            ].map(({ spaces, lane, box, side }) => (
              <div key={side} style={at(box)} className="pointer-events-none absolute">
                {spaces.map((sp, j, all) => {
                  const key = `space:${lane}:${sp}`;
                  const target = pick?.targets.has(key);
                  const here = on(lane as 0 | 1, sp);
                  // Level with its pin on the Sector card (owner, 2026-12-08: "make sure the sector spaces match up with
                  // the pips on the sector cards"): j counts the spaces top to bottom as the board shows them.
                  const pin = pinAt(all.length, j, up);
                  const lay = spaceLayout(here.length, pin.h);
                  return (
                    <div
                      key={sp}
                      data-space={`${lane}:${sp}`}
                      data-key={key}
                      onClick={target ? () => pick!.onKey(key) : undefined}
                      style={{ position: "absolute", left: "2%", right: "2%", top: `${pin.top}%`, height: `${pin.height}%`, containerType: "size", ["--glow" as string]: primaryOf(p.sectors[index]!) }}
                      className={`nn-space relative flex min-h-0 flex-wrap content-center items-center justify-center gap-[1px] hover:z-30 ${
                        target ? "nn-space-on nn-tgt-space pointer-events-auto cursor-pointer" : ""
                      }`}
                    >
                      {/* B3 (owner, 2026-12-08: "make them look like a part of the environment they are in"): each space
                          is a thing of its Sector drawn on its path (scripts/pixel-draw/paths.py): a stump, a lily pad, a
                          manhole, a hatch, a rune circle; it glows when it can be moved to. */}
                      {wellOf(p.sectors[index]!, side === "p") && (
                        <span aria-hidden className="nn-pit" style={{ backgroundImage: wellOf(p.sectors[index]!, side === "p")!, ["--well" as string]: wellOf(p.sectors[index]!, side === "p")! }} />
                      )}
                      {here.map((b) => (
                        <Marker key={b.id} inst={b} state={state} upright={up} pick={pick} fx={fx} focus={focus} onInspect={onInspect} spaceKey={key} size={lay.size} stats={lay.stats} />
                      ))}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        );
      })}

      <div
        className={`absolute flex items-center justify-center gap-[2%] rounded-[3px] ${pick?.targets.has(`space:${owner}:-1`) ? "nn-space-on nn-tgt cursor-pointer" : ""}`}
        style={{ ...at(ENTRANCE), containerType: "size" }}
        data-space={`${owner}:-1`}
        data-key={`space:${owner}:-1`}
        onClick={pick?.targets.has(`space:${owner}:-1`) ? () => pick.onKey(`space:${owner}:-1`) : undefined}
      >
        {on(owner, -1).map((b) => (
          <Marker key={b.id} inst={b} state={state} upright={up} pick={pick} fx={fx} focus={focus} onInspect={onInspect} spaceKey={`space:${owner}:-1`} />
        ))}
      </div>

      {NOMSTER.map((box, n) => {
        const body = mine.find((i) => i.loc === "nomster" && i.slot === n);
        return (
          <div key={`n${n}`} className="absolute p-[0.3%] [container-type:size]" style={at(box)}>
            {body && <SlotCard inst={body} state={state} upright={up} onInspect={onInspect} pick={pick} fx={fx} focus={focus} />}
          </div>
        );
      })}

      <div className="absolute p-[0.3%] [container-type:size]" style={at(BOSS)}>
        {mine
          .filter((i) => i.loc === "boss")
          .map((b) => (
            <SlotCard key={b.id} inst={b} state={state} upright={up} onInspect={onInspect} pick={pick} fx={fx} focus={focus} />
          ))}
      </div>
      {[
        { box: DECK, n: p.deck.length, label: "deck" },
        { box: DISCARD, n: p.discard.length, label: "discard" },
      ].map(({ box, n, label }) => (
        <div key={label} className="absolute flex items-center justify-center" style={at(box)}>
          <span className={`rounded-[4px] bg-bg/80 px-1 text-[clamp(8px,1.2vw,13px)] tabular-nums ${up ? "rotate-180" : ""}`}>
            {n} {label}
          </span>
        </div>
      ))}
    </div>
  );
}

/** The mat, redrawn only when its state, selection, effects or focus change (owner, 2026-12-09: run on a dual-core). */
export const Playmat = memo(PlaymatView);
