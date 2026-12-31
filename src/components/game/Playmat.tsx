/* eslint-disable react-refresh/only-export-components -- pointAt is shared with the table that renders this mat */
import { CardBack } from "@/components/game/table/CardBack";
import type { Fx } from "@/components/game/table/useMatch";
import { CARD_BY_ID, card, cardImage, faceImage, pixelSprite } from "@/data/cards";
import { REGION, primaryOfSynergy, regionOfSynergy } from "@/data/regions";
import { heartsLeft } from "@/engine/engine";
import { genes, stat } from "@/engine/stats";
import { GENE_RULE } from "@/data/geneRules";
import PATHS_DRAWN from "@/data/paths.json";
import STAT_BOXES from "@/data/stat-boxes.json";
import { geneIcon } from "@/components/game/icons";
import type { GameState, Inst } from "@/engine/types";
import { firstAndMore, statesOf } from "@/components/game/table/states";
import { useSyncExternalStore } from "react";
import { PINS, PLATE_H, SLOT_H } from "./rowLayout";
import { BoardText } from "@/components/game/FaceText";
import { faceOf } from "@/data/faces";

/**
 * T3: what the board may be touched for. `sources` start an action, `targets` are where the selected one lands
 * (keys as in table/intents.ts). Without it the board is for looking only (a tap inspects).
 */
export type Pick = {
  sources: Set<string>;
  targets: Set<string>;
  selected: string | null;
  onKey: (key: string) => void;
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
export function ring(key: string, pick?: Pick, focus?: Set<string>): string {
  // B6 (owner's plan, 2026-12-07): what the picked card can reach glows lime and breathes; the rest dims (nn-picking).
  if (pick?.selected === key) return "nn-sel ring-[3px] ring-sky-300 z-10";
  if (pick?.targets.has(key)) return "nn-tgt ring-[3px] ring-[#8bd448] z-10";
  if (focus?.has(key)) return "ring-2 ring-red-400";
  if (pick?.sources.has(key)) return "ring-2 ring-emerald-400/90";
  return "";
}

/** Floating marks over a card: damage, heals, a KO. */
export function Marks({ id, fx, upright }: { id: string; fx?: Fx[]; upright: boolean }) {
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
 * The board's pieces (owner, 2026-12-14: the board is now one row, RowBoard.tsx, laid out by rowLayout.ts): a card in
 * its slot with its plate, its sprite on a path, a Sector's face, a land's look. The old two-mat board that used to
 * live here was removed when the row took its place.
 */
/** The face on its side as wide as its slot is tall: 7:5, in shares of the slot's height (cqh). */
const FACE_CQH = 140;
/** The Sectors whose path is drawn (scripts/pixel-draw/paths.py). */
export const PATHS = new Set<number>(PATHS_DRAWN);
/** A Sector's space marker (scripts/pixel-draw/paths.py): a thing of its place, a stump, a lily pad, a hatch. */
export function wellOf(sid: string, _up: boolean): string | null {
  const n = sectorNo(sid);
  return PATHS.has(n) ? `url(/board/well/${n}.png)` : null;
}
/** A Sector's card number (108-130), 0 for a face-down or virtual one. */
export function sectorNo(sid: string): number {
  const c = CARD_BY_ID[sid];
  return c && c.virtual !== "hidden" ? Number(/ks-bs-(\d+)/.exec(c.id)?.[1] ?? 0) : 0;
}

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
 * A card standing in its slot: its whole printed face (owner, 2026-12-06), and under it a plate with its name, hearts, Power, AP, level, genes and
 * state (owner, 2026-12-05: "make sure the overlay isn't blocking the card art, set it on the outside of the art
 * frame"). The plate sits in the gap the mat leaves under each slot; it stays under the card in the mat's own frame, so
 * on the far mat it shows above the card, where that mat has room.
 */
export function SlotCard({ inst, state, upright, onInspect, pick, fx, focus, plateSide }: { inst: Inst; state: GameState; upright: boolean; onInspect: (id: string) => void; pick?: Pick; fx?: Fx[]; focus?: Set<string>; /** A card standing tall (rowLayout plates): its plate beside it, this % of the card's width, not below it. */ plateSide?: number }) {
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
  const states = hidden ? { short: [], long: [], compact: [] } : statesOf(state, inst);
  // The words are the slot button's hover title; the tags themselves take no pointer.
  const status = states.long.join(" · ");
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
        {/* At the whole-board zoom its level and state stand on the card's top right corner, so its name strip below
            keeps the plate's whole width (batch 7; shown only at .nn-zfull). */}
        {!hidden && (inst.level > 0 || status) && (
          <span className="nn-cardtags">
            {inst.level > 0 && <span className="nn-stat-lvl">Lvl.{inst.level}</span>}
            {/* One short tag per state, stacked down the corner: a row of them would cross the card. */}
            {states.short.map((t) => (
              <span key={t} className="nn-stat-tag whitespace-nowrap">
                {t}
              </span>
            ))}
          </span>
        )}
        <Marks id={inst.id} fx={fx} upright={false} />
      </button>
      {!hidden && (
        <span
          style={plateSide ? { left: "100%", top: 0, width: `${plateSide}%`, height: "100%" } : { height: `${(PLATE_H / SLOT_H) * 100}%` }}
          // B4 (owner's plan, 2026-12-07): the plate takes the card's own parts: its name on a name plate, hearts in a
          // red heart badge, AP as the card's blue pills, the level as a green Lvl tag; edged blue for the near seat's
          // bodies and red for the far seat's.
          className={`nn-stat pointer-events-none absolute z-[2] flex flex-col whitespace-nowrap ${plateSide ? "nn-stat-side ml-[2px] justify-start" : "inset-x-[-3%] top-full mt-[2px] justify-evenly"} px-[3px] font-['Press_Start_2P',monospace] leading-none text-[#f4ead2] ${
            inst.owner === 0 ? "nn-stat-near" : "nn-stat-far"
          } ${upright ? "rotate-180" : ""}`}
        >
          {/* Its name, level and state. */}
          <span className="nn-stat-head flex min-w-0 items-center gap-[3px] overflow-hidden">
            <span className="nn-stat-name min-w-0 flex-1 truncate text-[length:8.5cqw]">{c.label ?? c.name}</span>
            {inst.level > 0 && (
              <span key={`lv${inst.level}`} className="nn-stat-lvl shrink-0 animate-[nn-pop_0.6s_ease-out] text-[length:8.5cqw] leading-none" title={`Level ${inst.level}`}>
                Lvl.{inst.level}
              </span>
            )}
            {status && (
              <span className="nn-stat-tag shrink-0 text-[length:8.5cqw] leading-none" title={status}>
                {firstAndMore(states.short)}
              </span>
            )}
          </span>
          {/* Hearts and damage, Power and AP, big enough to read at a glance (owner, 2026-12-05). */}
          <span className="nn-stat-nums flex min-w-0 items-center gap-[4px] overflow-hidden text-[length:10cqw] [&>*]:shrink-0">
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
          <span className="nn-stat-genes pointer-events-auto flex min-h-[1.2em] min-w-0 items-center gap-[3px] overflow-hidden text-[length:8.5cqw] text-[#cfe9ff]">
            {gs.length === 0 ? (
              <span className="nn-nogenes text-white/35">NO GENES</span>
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
export function primaryOf(sid: string): string {
  const c = CARD_BY_ID[sid];
  return c && c.virtual !== "hidden" ? primaryOfSynergy(c.synergy) : "#8bd448";
}

export function bandLook(sid: string): { background: string; accent: string } {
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
/**
 * A card in play as its sprite in the Lane: for looking at, not for pressing (owner, 2026-12-10: a card is chosen at
 * its slot on the table, "instead of clicking or cycling through the sprites in the lanes"). It still lights up with
 * its card, and a Move onto its space is chosen on the space.
 */
/**
 * A piece's tag at the whole-board zoom (batch 7; owner, 2026-12-15): its name cut to fit, its Power, its hearts, edged
 * in its owner's colour. Under its feet when alone on its space; where several share a space the board stacks their
 * tags on the path's outer edge (RowBoard), in short form. Shown only at .nn-zfull (retro.css .nn-tag).
 */
export function PieceTag({ inst, state, className = "", short = false }: { inst: Inst; state: GameState; className?: string; short?: boolean }) {
  const c = card(inst.cardId);
  if (c.virtual === "hidden") return null;
  const hearts = heartsLeft(state, inst);
  const power = stat(state, inst, "power");
  // Its timed states as compact codes (SHLD, -ATK): the tag was fitted to the spaces' width (RowBoard).
  const { compact } = statesOf(state, inst);
  return (
    <span className={`nn-tag ${inst.owner === 0 ? "nn-tag-near" : "nn-tag-far"} ${short ? "nn-tag-tight" : ""} ${className}`}>
      <span className="nn-tag-name">{c.label ?? c.name}</span>
      {power > 0 && !short && <span className="text-[#ffe14d]">⚔{power}</span>}
      <span className={hearts < stat(state, inst, "hearts") ? "text-[#ff8fa3]" : "text-[#ffd0da]"}>♥{hearts}</span>
      {compact.length > 0 && <span className="nn-stat-tag">{firstAndMore(compact)}</span>}
    </span>
  );
}

export function Marker({ inst, state, upright, pick, fx, focus, size = 100, stats = true, stacked = false, tag }: { inst: Inst; state: GameState; upright: boolean; pick?: Pick; fx?: Fx[]; focus?: Set<string>; size?: number; stats?: boolean; /** One of several on its space: their full-zoom tags are drawn together by the board, off the sprites (PieceTag). */ stacked?: boolean; /** Its full-zoom tag beside a crowded neighbour: short, and on which row under its feet. */ tag?: { short: boolean; row: number } }) {
  const key = `inst:${inst.id}`;
  const c = card(inst.cardId);
  const lit = usePointed(inst.id);
  const hidden = c.virtual === "hidden";
  const sprite = hidden ? null : pixelSprite(c);
  const hearts = hidden ? null : heartsLeft(state, inst);
  const power = hidden ? 0 : stat(state, inst, "power");
  return (
    <span
      title={hidden ? "Face-down card" : `${c.label ?? c.name} (${slotName(inst)}: ${hearts} hearts, Power ${power})${pick?.why?.has(key) ? ` (${pick.why.get(key)})` : ""}`}
      data-key={key}
      data-kind="marker"
      style={{ height: `${size}%`, ["--pf" as string]: `max(6px, min(${(size * 0.46).toFixed(1)}cqh, 7cqw))`, ...(stats ? { [upright ? "marginLeft" : "marginRight"]: "calc(var(--pf) * 3.2)" } : {}) }}
      className={`group pointer-events-none relative flex shrink-0 items-stretch leading-none transition-[transform,margin] duration-150 ${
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
            "bottom-0"
          }`}
        >
          {/* A crowded space shows only each card's hearts, so the numbers do not pile into each other. */}
          {stats && <span className={inst.owner === 0 ? "text-sky-200" : "text-red-200"}>{slotName(inst)}</span>}
          {stats && power > 0 && <span className="text-[#ffe14d]"><Sword />{power}</span>}
          {hearts !== null && <span className={hearts < stat(state, inst, "hearts") ? "text-[#ff8fa3]" : "text-[#ffd0da]"}>♥{hearts}</span>}
        </span>
      )}
      {/* At the whole-board zoom the floating numbers are too small to read (2-7px on a 1600x900 screen), so the piece
          wears one tag under its feet instead: its name, cut to fit, its Power when it has the room, and its hearts
          (retro.css .nn-tag, shown only at .nn-zfull; owner, 2026-12-15, batch 7). */}
      {!hidden && !stacked && <PieceTag inst={inst} state={state} className={`nn-tag-under ${tag?.row ? "nn-tag-row2" : ""}`} short={tag?.short} />}
      <Marks id={inst.id} fx={fx} upright={false} />
    </span>
  );
}



/** A Sector's pin colours as its face prints them. */
const PIN_COLOUR: Record<string, string> = { green: "#8bd448", yellow: "#ffd23a", "light blue": "#8fe3ff", blue: "#3f7dff", red: "#ff4d4d", orange: "#ff9a3c" };

/**
 * A Sector in its slot (owner, 2026-12-14: "keep as much of the actual card in view as possible ... Overly on top of
 * the cards existing text when it becomes unreadable, only extent the the slot if the text is too long"): the whole
 * face on its side, the row's full height, at the slot's left; its name drawn readable over its name plate and its
 * rules (in the board's shorthand) over its text box, growing up over the region plate and the art only as far as the
 * words need; the slot reaches past the card only by what the longest Sector's words need (SECTOR_W). The overlays
 * go when the board is close enough to read the print (.nn-zread). On the far mat it is turned back to read upright.
 */
export function SectorFace({ cardId, name, upright, basics, ends = false }: { cardId: string; name: string; upright: boolean; basics: boolean; ends?: boolean }) {
  const face = faceOf(cardId);
  const c = CARD_BY_ID[cardId];
  const pins = PINS[face?.spaces ?? 0] ?? [];
  const pin = PIN_COLOUR[face?.pin ?? ""] ?? "#f2a541";
  // Shares of the face on its side, measured on the faces (the card turned a quarter left): the name plate starts
  // after the symbol circle at 34.5% across and spans 6-18% down; the text box starts 17% across, ends 96% down.
  return (
    <span className={`nn-sector absolute inset-0 overflow-hidden rounded-[4px] bg-[#120d22] text-left ${upright ? "rotate-180" : ""}`}>
      {c && (
        <span className={`absolute left-0 top-0 h-full overflow-hidden ${basics ? "opacity-50 grayscale" : ""}`} style={{ width: `${FACE_CQH}cqh` }}>
          <img src={cardImage(c, "md")} alt="" draggable={false} className="absolute max-w-none -rotate-90" style={{ width: "100cqh", height: `${FACE_CQH}cqh`, left: `${(FACE_CQH - 100) / 2}cqh`, top: `${(100 - FACE_CQH) / 2}cqh` }} />
        </span>
      )}
      <span className="nn-sector-ov nn-sector-name absolute" style={{ left: `${FACE_CQH * 0.345}cqh`, top: "6cqh", right: "2cqh" }}>
        {name}
        {basics && <span className="ml-[0.5em] opacity-80">· off in Basics</span>}
      </span>
      {!basics && (
        <span className="nn-sector-ov nn-sector-rules absolute flex flex-col justify-end" style={{ left: `${FACE_CQH * 0.17}cqh`, right: "3cqh", bottom: "4cqh", maxHeight: "60cqh" }}>
          <BoardText cardId={cardId} />
        </span>
      )}
      {/* Its space pins: on the one-row board on the card's top and bottom edges, under the paths' spaces (owner,
          2026-12-14: "translate their pins to the top and bottoms of the cards for the lanes"); on the column board
          again on the slot's right edge, level with the Nomster Lane's spaces. */}
      {ends
        ? pins.flatMap((f, k) => [
            <i key={`t${k}`} aria-hidden className="nn-sector-pin nn-sector-pin-end top-0" style={{ left: `${f * FACE_CQH}cqh`, background: pin }} />,
            <i key={`b${k}`} aria-hidden className="nn-sector-pin nn-sector-pin-end bottom-0" style={{ left: `${f * FACE_CQH}cqh`, background: pin }} />,
          ])
        : pins.map((f, k) => <i key={k} aria-hidden className="nn-sector-pin right-0" style={{ top: `${(upright ? 1 - f : f) * 100}%`, background: pin }} />)}
    </span>
  );
}
