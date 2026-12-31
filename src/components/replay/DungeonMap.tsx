/**
 * A saved match watched as an old video game (owner, 2026-12-06: "when replays are saved, add an option to watch the
 * match like it was a real dungeon map; animate the pixel art characters to represent themselves in the replay; animate
 * the replay like watching an old video game"). The ten Sectors are rooms in a row, each in its own 8-bit scene, the
 * two Lanes two corridors through them: the near explorer's Party walks left to right on the lower one, the far
 * explorer's right to left on the upper one, each Boss waiting at its own end. Every card in play is its pixel sprite
 * (src/data/pixel): it bobs while it waits (a Boss breathes, a Flying card hovers), hops space to space as it Moves,
 * winds up and attacks its own way (PixelFx.tsx: Zoe's rocket, Ralph's chainsaw, …), is knocked back and flashes when
 * hit, dodges a miss, cheers a KO, sees stars when Stunned and goes down its own way; an Item drops onto its bearer and
 * is carried at its side; a stat raised or lowered pops up over it (owner, 2026-12-06). A text box tells what happened,
 * letter by letter.
 */
import { CARD_BY_ID, card, pixelSprite } from "@/data/cards";
import { laneOf, laneSectors, sectorAt } from "@/engine/board";
import { heartsLeft } from "@/engine/engine";
import type { GameEvent } from "@/engine/journal";
import type { GameState, Inst } from "@/engine/types";
import { changes } from "@/engine/changes";
import { genes, stat } from "@/engine/stats";
import { attackStyle } from "@/components/game/table/attackFx";
import SIZES from "@/data/pixel/sizes.json";
import PATHS_DRAWN from "@/data/paths.json";
import TRANSITIONS from "@/data/transitions.json";
import { JOIN_MID, JOIN_ROWS } from "@/components/game/rowLayout";
import { primaryOfSynergy } from "@/data/regions";
import { useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ReplayClock } from "./clock";
import { AttackFx, Burst, Death, Die, Dizzy, EquipFx, LevelFx, OUTLINE, Reticle, StatFx, Word, beats, isRanged } from "./PixelFx";

const SPACE = 44;
const PAD = 4;
/** A Boss lair's least width; it widens to hold the Boss as the sprites grow. */
const END = 64;
const TOP = 14;
const BOTTOM = 6;
/** The rooms' least height; they grow to fill the screen's height (owner, 2026-12-08: "make the rooms taller to fill the empty space"). */
const ROOM_MIN = 190;
/** The two corridors' heights in a room, as a share of its height. */
const ROWS: Record<0 | 1, number> = { 1: 62 / 190, 0: 142 / 190 };
type Geo = { roomH: number; rowY: Record<0 | 1, number>; end: number };
function geoOf(roomH: number, end: number): Geo {
  return { roomH, end, rowY: { 1: Math.round(TOP + roomH * ROWS[1]), 0: Math.round(TOP + roomH * ROWS[0]) } };
}
const SPRITE = 44;
/** The Sectors whose road is drawn for the board (scripts/pixel-draw/paths.py). */
const PATHS = new Set<number>(PATHS_DRAWN);
/** The drawn joins between two Sectors' roads, "<upper>-<lower>" as the board stands them (scripts/pixel-draw/joins.py). */
const JOINS = new Set<string>(TRANSITIONS);
/** A Sector card's number (108-130), 0 for a face-down one. */
function sectorNo(cardId: string): number {
  const c = CARD_BY_ID[cardId];
  return c && c.virtual !== "hidden" ? Number(/ks-bs-(\d+)/.exec(c.id)?.[1] ?? 0) : 0;
}
/** A room's primary colour, its region's. */
function roomColour(cardId: string): string {
  const c = CARD_BY_ID[cardId];
  return c && c.virtual !== "hidden" ? primaryOfSynergy(c.synergy) : "#3b2c52";
}
/** The road's thickness across a corridor, map units; the board's path images run 200 of their 320 pixels across it. */
const ROAD = 84;

type Spot = { x: number; y: number; face: 1 | -1 };

/** Where each room sits, left to right: the near explorer's Sectors S5 to S1, then the far explorer's S1 to S5. */
function rooms(s: GameState, end = END) {
  const lane = laneSectors(s, 0);
  let x = end;
  return lane.map((sec) => {
    const w = sec.spaces * SPACE + PAD * 2;
    const r = { ...sec, x, w };
    x += w;
    return r;
  });
}

/** An explorer's last Sector on the map: their S5, at their end of the corridor. */
function bossRoom(rs: ReturnType<typeof rooms>, owner: number) {
  return rs.filter((r) => r.owner === owner).reduce((a, r) => (r.index > a.index ? r : a));
}

function spotOf(s: GameState, i: Inst, rs: ReturnType<typeof rooms>, g: Geo): Spot | null {
  const ROW_Y = g.rowY;
  const END = g.end;
  // A Boss stands in its explorer's last Sector, as on the board (owner, 2026-12-08: "put bosses in the last sector like
  // the board"), on its own lane there: the left one on the bottom lane, the right one on the top lane ("the boss on the
  // left would be on the bottom lane and the boss on the right in the top lane").
  if (i.loc === "boss") {
    const room = bossRoom(rs, i.owner);
    return { x: room.x + room.w / 2, y: ROW_Y[i.owner === 0 ? 0 : 1], face: i.owner === 0 ? 1 : -1 };
  }
  if (i.loc !== "party" && i.loc !== "nomster") return null;
  const lane = laneOf(i);
  const face: 1 | -1 = lane === 0 ? 1 : -1;
  if (i.space < 0) return lane === 0 ? { x: END - 22, y: ROW_Y[0], face } : { x: rs[rs.length - 1]!.x + rs[rs.length - 1]!.w + 22, y: ROW_Y[1], face };
  const sec = sectorAt(s, lane, i.space);
  if (!sec) return null;
  const k = lane === 0 ? sec.k : rs.length - 1 - sec.k;
  const room = rs[k]!;
  const o = i.space - sec.first;
  const slot = lane === 0 ? o : sec.spaces - 1 - o;
  return { x: room.x + PAD + (slot + 0.5) * SPACE, y: ROW_Y[lane], face };
}

export function DungeonMap({ state: s, prev, did, speed }: { state: GameState; prev: GameState | null; did: string | null; speed: number; actor?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ w: 1000, h: 420 });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setView({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // The rooms as tall as the screen's shape allows once the whole corridor fits across it; the sprites grow with them
  // (owner, 2026-12-08: "make the sprites bigger too"), and the Boss lairs widen to hold their Boss.
  const roomHFor = (w: number) => Math.max(ROOM_MIN, Math.floor((w * view.h) / Math.max(1, view.w)) - TOP - BOTTOM);
  const bare = rooms(s);
  const grow = Math.min(1.7, Math.max(1, roomHFor(bare[bare.length - 1]!.x + bare[bare.length - 1]!.w + END) / 300));
  // Past each end of the corridor, one space for the pieces waiting at the Entrance.
  const end = SPACE;
  const rs = useMemo(() => rooms(s, end), [s, end]);
  const width = rs[rs.length - 1]!.x + rs[rs.length - 1]!.w + end;
  const g = geoOf(roomHFor(width), end);
  const ROOM_H = g.roomH;
  const ROW_Y = g.rowY;
  const height = TOP + ROOM_H + BOTTOM;
  // Text on the map grows with the sprites so it stays readable: a room's sign, its name, a body's hearts and power.
  const SIGN = Math.round(8 * grow);
  const NAME = Math.round(6.5 * grow);
  // A body's tag is sized to the sprite, which fits its space.
  // At least about 9 screen pixels, however small the map is drawn.
  const TAG = Math.max(8, 9 / Math.max(0.1, Math.min(view.w / width, view.h / height)));
  // An effect drawn at one spot grows there with the sprites (they fit their spaces, so a little less than the text).
  const fxk = Math.min(grow, 1.25);
  const big = (key: string, at: { x: number; y: number }, el: ReactNode) => (
    <g key={key} transform={`translate(${at.x} ${at.y}) scale(${fxk}) translate(${-at.x} ${-at.y})`}>
      {el}
    </g>
  );
  const events = (s.events ?? []) as GameEvent[];
  const bodies = s.inst.filter((i) => i.loc === "party" || i.loc === "nomster" || i.loc === "boss");
  // Cards KO'd this step are gone from the state: drawn where they stood, going down their own way.
  const fallen = events.flatMap((e) => (e.type === "ko" ? [prev?.inst.find((i) => i.id === e.target)].filter((x): x is Inst => !!x) : []));
  // An Attack is declared in one step (the attacker readies, the target is marked) and lands in a later one, once the
  // Response window closes: the blow is drawn when its damage comes, from its source.
  const declared = events.flatMap((e) => (e.type === "attack" ? [{ by: e.attacker, target: e.target }] : []));
  const attacks = events.flatMap((e) => (e.type === "damage" && e.kind === "attack" && e.source && e.source !== e.target ? [{ by: e.source, target: e.target }] : []));
  const attackers = new Map(attacks.map((a) => [a.by, a.target] as const));
  const struck = new Map<string, number>();
  for (const e of events) if (e.type === "damage") struck.set(e.target, (struck.get(e.target) ?? 0) + e.amount);
  // Damage from a card's line (not its Attack): a burst in the source's colour on the target.
  const zaps = events.flatMap((e) => (e.type === "damage" && e.kind !== "attack" && e.amount > 0 ? [{ target: e.target, color: e.source ? attackStyle(cardOfId(s, prev, e.source)).color : "#ff5d5d" }] : []));
  const roll = events.find((e) => e.type === "roll");
  const ch = useMemo(() => changes(prev, s), [prev, s]);
  // The beats of this step: an Attack winds up, flies and lands; damage from anything else lands at once.
  const T = speed;
  const fight = attacks.length > 0;
  const bt = beats(T);
  const tHit = fight ? bt.I : Math.round(T * 0.15);
  const tKO = fight ? bt.KO : Math.round(T * 0.35);
  const tAfter = fight ? bt.KO + 150 : Math.round(T * 0.2);
  const pops = events.flatMap((e) =>
    e.type === "damage" ? [{ id: e.target, text: e.amount ? `-${e.amount}` : "0", color: "#ff5d5d", at: tHit }] : e.type === "heal" ? [{ id: e.target, text: `+${e.amount}`, color: "#8bd448", at: 0 }] : e.type === "ko" ? [{ id: e.target, text: "KO!", color: "#ffe14d", at: tKO }] : [],
  );
  const victors = new Set(attacks.filter((a) => fallen.some((f) => f.id === a.target)).map((a) => a.by));
  const fresh = new Set(prev ? bodies.filter((b) => !prev.inst.some((p) => p.id === b.id && (p.loc === "party" || p.loc === "nomster" || p.loc === "boss"))).map((b) => b.id) : []);
  // A big blow shakes the screen: 3 or more damage, a blast, a quake, a Boss KO'd.
  const shake = [...struck.values()].some((v) => v >= 3) || attacks.some((a) => { const st = attackStyle(cardOfId(s, prev, a.by)); return st.blast || st.kind === "quake"; }) || fallen.some((f) => f.loc === "boss");
  // Each step's animations start afresh: the groups that play them are keyed by the step.
  const stepIds = useRef(new WeakMap<GameState, number>());
  const stepSeq = useRef(0);
  if (!stepIds.current.has(s)) stepIds.current.set(s, ++stepSeq.current);
  const sid = stepIds.current.get(s)!;
  // The sprites are made once and kept; a new step restarts their animations by switching between two copies of each
  // (retro.css, "-b"), since a sprite made again each step flickered while its picture loaded (owner, 2026-12-09).
  const nm = (name: string) => (sid % 2 ? name + "-b" : name);
  // Several on one space stand side by side, drawn smaller so each stays clear (owner, 2026-12-06).
  const spots = new Map<string, Spot>();
  const crowd = new Map<string, number>();
  const base = new Map<string, Spot>();
  for (const b of [...bodies, ...fallen]) {
    const sp = spotOf(b.id && fallen.includes(b) ? prev! : s, b, b.id && fallen.includes(b) && prev ? rooms(prev, end) : rs, g);
    if (!sp) continue;
    base.set(b.id, sp);
    crowd.set(`${sp.x}|${sp.y}`, (crowd.get(`${sp.x}|${sp.y}`) ?? 0) + 1);
  }
  // Each sprite fits its space (owner, 2026-12-08: "make the sprites fit the space"): one alone takes the space's width;
  // several on one space share it, overlapping a little, all inside it. A Boss fits its lair.
  const FIT = SPACE * 0.96;
  const fitW = new Map<string, number>();
  // In a crowd, every other piece's plate drops a row so the plates do not cover each other.
  const staggered = new Set<string>();
  const lowered = new Set<string>();
  const at = new Map<string, number>();
  for (const [id, sp] of base) {
    const key = `${sp.x}|${sp.y}`;
    const many = crowd.get(key)!;
    const n = at.get(key) ?? 0;
    at.set(key, n + 1);
    const w = FIT / (1 + (many - 1) * 0.6);
    const gap = many > 1 ? (FIT - w) / (many - 1) : 0;
    const body = [...bodies, ...fallen].find((b) => b.id === id);
    fitW.set(id, body?.loc === "boss" ? bossRoom(rs, body.owner).w - 8 : w);
    spots.set(id, { ...sp, x: sp.x + (n - (many - 1) / 2) * gap, y: sp.y + (n % 2 ? 4 : 0) });
    if (many > 1) staggered.add(id);
    if (many > 1 && n % 2) lowered.add(id);
  }
  const step = Math.round(speed * 0.8);
  // The whole dungeon fits the screen and holds still (owner, 2026-12-08: "during replay the screen bounces back and
  // forth a lot, can you make the replay fit the screen without having to pan back and forth", and, of the one long
  // strip fitted across the screen, "I want it to still look like this"): drawn as large as the box allows, centred,
  // never scrolled.
  const scale = Math.min(view.w / width, view.h / height);
  const left = Math.max(0, (view.w - width * scale) / 2);
  const top = Math.max(0, (view.h - height * scale) / 2);
  return (
    <div className="nn-dungeon relative flex h-full w-full select-none flex-col overflow-hidden bg-[#07060d]">
      <div ref={box} className="relative min-h-0 flex-1 overflow-hidden">
      <svg viewBox={`0 0 ${width} ${height}`} width={width * scale} height={height * scale} className="absolute block max-w-none" style={{ left, top, imageRendering: "pixelated", ["--step" as string]: `${step}ms` }} aria-label="The match as a dungeon map">
        {/* The rooms: each Sector's 8-bit scene, darkened, in a stone frame; its name over the door. */}
        {rs.map((r) => {
          const c = CARD_BY_ID[r.cardId];
          const n = Number(/ks-bs-(\d+)/.exec(r.cardId)?.[1] ?? 0);
          const hidden = !c || c.virtual === "hidden";
          return (
            <g key={r.k}>
              <rect x={r.x} y={TOP} width={r.w} height={ROOM_H} fill="#120d1c" />
              {!hidden && n >= 108 && n <= 130 && <image href={`/backdrops/${n}.png`} x={r.x} y={TOP} width={r.w} height={ROOM_H} preserveAspectRatio="xMidYMid slice" opacity={0.55} style={{ imageRendering: "pixelated" }} />}
              {/* The two corridors: the Sector's own road from the board (owner, 2026-12-08: "add the sector road from the
                  board"), turned to run across the room and repeated along it, with its space markers set in under each
                  space. A Sector without a drawn road keeps a floor of tiles. */}
              {([1, 0] as const).map((lane) => {
                const cy = ROW_Y[lane] + Math.round(14 * grow);
                if (hidden || !PATHS.has(n))
                  return (
                    <g key={lane}>
                      <rect x={r.x + 4} y={cy - 5} width={r.w - 8} height={10} fill="#2b2238" stroke="#0a0710" strokeWidth={2} />
                      {Array.from({ length: r.spaces }, (_, k) => (
                        <rect key={k} x={r.x + PAD + k * SPACE + 6} y={cy - 3} width={SPACE - 12} height={6} fill={lane === 0 ? "#3a5a9a" : "#9a3a4a"} opacity={0.7} />
                      ))}
                    </g>
                  );
                const k = ROAD / 200;
                const along = 180 * k;
                const across = 320 * k;
                const clip = `road-${r.k}-${lane}`;
                return (
                  <g key={lane}>
                    <clipPath id={clip}>
                      <rect x={r.x} y={cy - (230 * k) / 2} width={r.w} height={230 * k} />
                    </clipPath>
                    <g clipPath={`url(#${clip})`}>
                      {Array.from({ length: Math.ceil(r.w / along) + 1 }, (_, t) => {
                        const x0 = r.x + t * along;
                        return (
                          <image key={t} href={`/board/path/${n}.png`} x={-across / 2} y={-along / 2} width={across} height={along} preserveAspectRatio="none"
                            transform={`translate(${x0 + along / 2} ${cy}) rotate(90)`} style={{ imageRendering: "pixelated" }} />
                        );
                      })}
                    </g>
                    {Array.from({ length: r.spaces }, (_, j) => {
                      const w = SPACE * 0.92;
                      const h = (w * 40) / 96;
                      return <image key={j} href={`/board/well/${n}.png`} x={r.x + PAD + (j + 0.5) * SPACE - w / 2} y={cy - h / 2} width={w} height={h} style={{ imageRendering: "pixelated" }} />;
                    })}
                  </g>
                );
              })}
              {/* Its frame, with an inner line of its region's colour, as the board frames its Sectors. */}
              <rect x={r.x} y={TOP} width={r.w} height={ROOM_H} fill="none" stroke="#3b2c52" strokeWidth={4} />
              {!hidden && <rect x={r.x + 2.5} y={TOP + 2.5} width={r.w - 5} height={ROOM_H - 5} fill="none" stroke={roomColour(r.cardId)} strokeWidth={1} opacity={0.55} />}
              {/* Its sign: the board's round number badge in its region's colour, the owner's letter beside it. */}
              <g transform={`translate(${r.x + r.w / 2} ${TOP + 8 + SIGN * 0.9})`}>
                <circle r={SIGN * 1.05} fill="#000" />
                <circle r={SIGN * 0.95} fill="#5a2a08" />
                <circle r={SIGN * 0.82} fill={hidden ? "#3b2c52" : roomColour(r.cardId)} />
                <circle r={SIGN * 0.68} fill="#1a1430" />
                <text y={SIGN * 0.36} textAnchor="middle" className="nn-px-label" style={{ fontSize: SIGN * 0.9 }} fill="#f6eedd">
                  {r.index + 1}
                </text>
                <text x={-SIGN * 1.25} y={SIGN * 0.36} textAnchor="end" className="nn-px-label" style={{ fontSize: SIGN * 0.8 }} stroke="#000" strokeWidth={SIGN / 4} paintOrder="stroke" fill={r.owner === 0 ? "#9fd0ff" : "#ff9fb0"}>
                  {r.owner === 0 ? "A" : "B"}
                </text>
              </g>
              {(() => {
                // Its name over the door, on up to two lines.
                const lines = hidden ? ["???"] : nameLines(c!.name.toUpperCase(), Math.max(3, Math.floor((r.w - 8) / NAME)));
                return (
                  <text x={r.x + r.w / 2} y={TOP + ROOM_H - 8 - (lines.length - 1) * (NAME + 3)} textAnchor="middle" className="nn-px-label" style={{ fontSize: NAME }} stroke="#000" strokeWidth={NAME / 3} paintOrder="stroke" fill="#f2c47a">
                    {lines.map((l, k) => (
                      <tspan key={k} x={r.x + r.w / 2} dy={k ? NAME + 3 : 0}>
                        {l}
                      </tspan>
                    ))}
                  </text>
                );
              })()}
            </g>
          );
        })}
        {/* Where two rooms meet, the board's drawn join between their roads (owner, 2026-12-08: "add the pathway
            transitions"): turned to run across, one land's ground running into the next, its rain, snow or water
            moving in four frames. The board stands the upper land first; turned clockwise, that is the room on the
            right. */}
        {rs.slice(1).map((r, j) => {
          const a = sectorNo(rs[j]!.cardId);
          const b = sectorNo(r.cardId);
          // Two rooms of the same Sector have no join here (the <n>-<n> strips are the board's own seams).
          if (!a || !b || a === b || !PATHS.has(a) || !PATHS.has(b)) return null;
          const cw = JOINS.has(`${b}-${a}`);
          const key = cw ? `${b}-${a}` : `${a}-${b}`;
          if (!JOINS.has(key)) return null;
          const k = ROAD / 200;
          return ([1, 0] as const).map((lane) => {
            const cy = ROW_Y[lane] + Math.round(14 * grow);
            const clip = `join-${j}-${lane}`;
            return (
              <g key={`${j}-${lane}`} transform={`translate(${r.x} ${cy}) rotate(${cw ? 90 : -90})`}>
                <clipPath id={clip}>
                  <rect x={-100 * k} y={-JOIN_MID * k} width={200 * k} height={JOIN_ROWS * k} />
                </clipPath>
                <g clipPath={`url(#${clip})`}>
                  <image href={`/board/trans/${key}.png`} x={-156 * k} y={-JOIN_MID * k} width={312 * k} height={JOIN_ROWS * 4 * k} preserveAspectRatio="none"
                    className="nn-px-join" style={{ imageRendering: "pixelated", ["--jf" as string]: `${-JOIN_ROWS * 4 * k}px` }} />
                </g>
              </g>
            );
          });
        })}
        {/* The two ends: each explorer's Entrance, a dark doorway in their colour. */}
        {([0, 1] as const).map((p) => {
          const x = p === 0 ? 0 : width - end;
          const c = p === 0 ? "#5ab0ff" : "#ff5a7a";
          const lane = p === 0 ? 0 : 1;
          const cy = ROW_Y[lane] + Math.round(14 * grow);
          return (
            <g key={p}>
              <rect x={x} y={TOP} width={end} height={ROOM_H} fill={p === 0 ? "#0d1830" : "#300d18"} stroke="#3b2c52" strokeWidth={4} />
              {/* The way in, on its explorer's lane: a lit doorway in their colour, its name running up the wall. */}
              <rect x={x + end * 0.2} y={cy - SPACE * 0.9} width={end * 0.6} height={SPACE * 1.1} rx={end * 0.3} fill="#05040a" stroke={c} strokeWidth={2} className="nn-px-door" />
              <text transform={`translate(${x + end / 2} ${TOP + ROOM_H / 2}) rotate(-90)`} textAnchor="middle" className="nn-px-label" style={{ fontSize: NAME }} fill={c} opacity={0.8}>
                ENTRANCE
              </text>
            </g>
          );
        })}
        <g style={shake ? { animation: `${nm("nn-px-shake")} 420ms steps(7) ${tHit}ms both` } : undefined}>
        {/* The cards in play, as their pixel sprites. */}
        {[...bodies, ...fallen].map((b) => {
          const sp = spots.get(b.id);
          if (!sp) return null;
          const c = card(b.cardId);
          const src = pixelSprite(c);
          const ko = fallen.includes(b);
          const style = attackStyle(b.cardId);
          // Drawn at the same height on the map whatever its pixel count (owner, 2026-12-07: the sprites redrawn larger, with
          // more detail): 48 map units for a Champion or Nomster, 60 for a Transformation, 72 for a Boss.
          const num = Number(/drawn\/(\d+)/.exec(src ?? "")?.[1] ?? 0);
          const dim = (SIZES as unknown as Record<string, [number, number]>)[String(num)] ?? [32, 32];
          const tall = (b.loc === "boss" ? 72 : c.type === "transformation" ? 60 : 48) * grow;
          const PX = Math.min(tall / dim[1], (fitW.get(b.id) ?? FIT) / dim[0]);
          const size = dim[1] * PX;
          const wide = dim[0] * PX;
          const left = ko ? 0 : heartsLeft(s, b);
          const power = ko ? null : statOf(s, b, "power");
          const flying = !ko && b.loc !== "boss" && hasGene(s, b, "flying");
          // What it does this step.
          const target = attackers.get(b.id);
          const ts = target ? spots.get(target) : undefined;
          const foe = attacks.find((a) => a.target === b.id);
          const fs = foe ? spots.get(foe.by) : undefined;
          const away = fs ? Math.sign(sp.x - fs.x) || 1 : 1;
          const was = prev?.inst.find((p) => p.id === b.id);
          const walked = !ko && was && was.loc === b.loc && was.space !== b.space && b.space >= 0 && was.space >= 0 ? Math.abs(was.space - b.space) : 0;
          let act: CSSProperties | undefined;
          let cls = "";
          if (ko) {
            const d = style.death;
            const name = nm(d === "ghost" ? "nn-px-rise-away" : d === "wilt" ? "nn-px-wilt" : d === "splash" ? "nn-px-sinkdown" : "nn-px-fadeout");
            act = { animation: `${name} 600ms steps(6) ${tKO}ms both`, transformBox: "fill-box", transformOrigin: "bottom" };
          } else if (fresh.has(b.id)) cls = "nn-px-spawn";
          else if (target && ts) {
            const dist = ts.x - sp.x;
            const lx = isRanged(style.kind) ? Math.sign(dist) * 10 : Math.sign(dist) * Math.min(Math.abs(dist) * 0.6, 40);
            // It glows in its attack's colour while it winds up, so the eye finds who is attacking.
            act = { animation: `${nm(isRanged(style.kind) ? "nn-px-recoil" : "nn-px-strike")} ${bt.I + 160}ms steps(10) 0ms both, ${nm("nn-px-glow")} ${bt.I}ms steps(6) 0ms both`, ["--lx" as string]: `${lx}px`, ["--gc" as string]: style.color };
          } else if (foe) {
            const dealt = struck.get(b.id) ?? 0;
            act = { animation: `${nm("nn-px-knock")} 460ms steps(6) ${tHit}ms both`, ["--kx" as string]: `${away * (dealt ? 14 : 5)}px` };
          } else if (struck.get(b.id)) act = { animation: `${nm("nn-px-knock")} 420ms steps(6) ${tHit}ms both`, ["--kx" as string]: "5px" };
          else if (declared.some((d) => d.by === b.id)) act = { animation: `${nm("nn-px-cheer")} 360ms steps(4) 0ms 1 both` };
          if (victors.has(b.id)) act = { ...act, animation: `${act?.animation ? act.animation + ", " : ""}${nm("nn-px-cheer")} 500ms steps(4) ${tKO + 250}ms 2 forwards` };
          const walk: CSSProperties | undefined = walked ? { animation: `${nm("nn-px-hop")} ${Math.max(120, Math.round((speed * 0.8) / walked))}ms steps(4) 0ms ${walked}` } : undefined;
          const idle = b.resting ? "nn-px-rest" : b.loc === "boss" ? "nn-px-breathe" : flying ? "nn-px-hover" : "nn-px-idle";
          const flash = (struck.get(b.id) ?? 0) > 0 ? `${nm("nn-px-flashwhite")} 600ms steps(6) ${tHit}ms both` : ch.some((x) => x.kind === "level" && x.target === b.id) ? `${nm("nn-px-flashwhite")} 600ms steps(6) ${tAfter}ms both` : undefined;
          const gear = ko ? [] : b.gear.filter((g) => g.role === "equipped" || g.role === "companion").slice(0, 3);
          return (
            <g key={b.id} className="nn-px-walk" style={{ transform: `translate(${sp.x}px, ${sp.y}px)` }}>
              {/* Aimed at, as a target is lit on the board: a lime ring that breathes under it while the blow comes. */}
              {!ko && (declared.some((d) => d.target === b.id) || foe) && (
                <ellipse key={`tgt${sid}`} cx={0} cy={size * 0.45} rx={Math.min(wide, size) * 0.55} ry={Math.max(4, size * 0.13)} fill="none" stroke="#8bd448" strokeWidth={2} className="nn-px-tgt" />
              )}
              {/* Arriving on a space (a move or a Call), it lights under the piece in its Sector's colour, as a space you
                  can move to lights on the board. */}
              {(walked > 0 || fresh.has(b.id)) && (
                <ellipse key={`arrive${sid}`} cx={0} cy={size * 0.45} rx={SPACE * 0.48} ry={SPACE * 0.16} fill={roomColour(rs.find((q) => sp.x >= q.x && sp.x < q.x + q.w)?.cardId ?? "")} className="nn-px-arrive" style={{ animationDelay: `${walked ? Math.round(speed * 0.6) : 300}ms` }} />
              )}
              <g className={cls} style={act}>
                <g style={walk}>
                  <g className={idle} style={{ animationDelay: `${(b.id.length * 97) % 700}ms` }}>
                    <ellipse cx={0} cy={size * 0.45 + (flying ? 6 : 0)} rx={Math.min(wide, size) * (flying ? 0.22 : 0.32)} ry={flying ? 3 : 4} fill="#000" opacity={0.45} />
                    {src ? (
                      <image href={src} x={-wide / 2} y={size * 0.45 - size} width={wide} height={size} style={{ imageRendering: "pixelated", transform: sp.face < 0 ? "scaleX(-1)" : undefined, transformBox: "fill-box", transformOrigin: "center", animation: flash }} />
                    ) : (
                      <rect x={-10} y={-10} width={20} height={20} fill={b.owner === 0 ? "#3a8aff" : "#ff3a5a"} />
                    )}
                    {/* What it carries, at its side: each Item's or Companion's own sprite. */}
                    {gear.map((g, k) => {
                      const gs = pixelSprite(card(g.cardId));
                      return gs ? <image key={g.id} href={gs} x={(sp.face < 0 ? -1 : 1) * (wide / 2 - 2) - 6 * grow} y={size * 0.45 - 14 * grow - k * 11 * grow} width={12 * grow} height={12 * grow} style={{ imageRendering: "pixelated" }} /> : null;
                    })}
                  </g>
                </g>
              </g>
              {b.stunned && !ko && <Dizzy y={size * 0.45 - size - 4} />}
              {/* Its owner's colour underfoot, its hearts and power. */}
              <rect x={-size * 0.3} y={size * 0.46} width={size * 0.6} height={3} fill={b.owner === 0 ? "#5ab0ff" : "#ff5a7a"} />
              {!ko && b.loc !== "boss" && <StatPlate y={size * 0.46 + 4 + (lowered.has(b.id) ? TAG * 1.6 : 0)} t={staggered.has(b.id) ? TAG * 0.85 : TAG} hearts={left} hurt={left < (statOf(s, b, "hearts") ?? left)} power={power} near={b.owner === 0} />}
              {b.loc === "boss" && (
                <text x={0} y={size * 0.5 + 5 + TAG} textAnchor="middle" className="nn-px-label" style={{ fontSize: TAG }} stroke="#000" strokeWidth={TAG / 3} paintOrder="stroke" fill="#ffe14d">
                  {s.players[b.owner]!.name.toUpperCase().slice(0, 10)}
                  <tspan x={0} dy={TAG + 2}>
                    BOSS ♥{left}
                  </tspan>
                </text>
              )}
              {b.resting && !ko && (
                <text x={10 * grow} y={-size / 2} className="nn-px-label nn-px-zzz" style={{ fontSize: TAG }} fill="#cfe9ff">
                  z
                </text>
              )}
            </g>
          );
        })}
        {/* Each Attack, its own way: a missile or a blow, and the impact. */}
        {attacks.map((a, k) => {
          const pa = spots.get(a.by);
          const pt = spots.get(a.target);
          if (!pa || !pt) return null;
          const st = attackStyle(cardOfId(s, prev, a.by));
          // Drawn larger (owner, 2026-12-08: "make the attack missiles bigger too"): scaled up around the attacker, aimed short
          // by the same factor so it still lands on the target.
          const aim = { x: pa.x + (pt.x - pa.x) / fxk, y: pa.y + (pt.y - pa.y) / fxk };
          return big(`${sid}-a${k}`, pa, <AttackFx kind={st.kind} color={st.color} from={pa} to={aim} T={T} blast={st.blast} seed={sid * 31 + k} landed={(struck.get(a.target) ?? 0) > 0} />);
        })}
        {roll && roll.type === "roll" && attacks[0] && spots.get(attacks[0].by) && big(`${sid}-die`, spots.get(attacks[0].by)!, <Die at={spots.get(attacks[0].by)!} value={roll.value} T={T} />)}
        {attacks.map((a, k) => {
          const pt = spots.get(a.target);
          if (!pt || struck.get(a.target) !== 0) return null;
          return big(`${sid}-m${k}`, pt, <Word at={pt} text="BLOCK!" color="#9fd0ff" delay={tHit} />);
        })}
        {/* An Attack declared: a target marked on the card it is aimed at. */}
        {declared.map((d, k) => {
          const pt = spots.get(d.target);
          if (!pt) return null;
          return big(`${sid}-r${k}`, pt, <Reticle at={pt} />);
        })}
        {zaps.map((z, k) => {
          const pt = spots.get(z.target);
          return pt ? big(`${sid}-z${k}`, pt, <Burst at={{ x: pt.x, y: pt.y - 12 }} color={z.color} delay={tHit} seed={sid * 17 + k} n={8} size={0.8} />) : null;
        })}
        <g style={OUTLINE}>
        {/* Each card KO'd going down its own way. */}
        {fallen.map((f) => {
          const sp = spots.get(f.id);
          if (!sp) return null;
          const st = attackStyle(f.cardId);
          return big(`${sid}-d${f.id}`, sp, <Death kind={st.death} at={sp} delay={tKO} color={st.color} seed={sid * 7 + f.id.length} />);
        })}
        {/* Items equipped, stats raised or lowered, Level-Ups. */}
        {ch.map((x, k) => {
          const sp = spots.get(x.target);
          if (!sp) return null;
          if (x.kind === "equip") return big(`${sid}-c${k}`, sp, <EquipFx at={sp} src={pixelSprite(card(x.cardId))} role={x.role} delay={tAfter} seed={sid * 13 + k} />);
          if (x.kind === "level") return big(`${sid}-c${k}`, sp, <LevelFx at={sp} level={x.level} delay={tAfter} />);
          const order = ch.filter((y, j) => j < k && y.kind === "stat" && y.target === x.target).length;
          const eq = ch.some((y) => y.kind === "equip" && y.target === x.target);
          return big(`${sid}-c${k}`, sp, <StatFx at={sp} stat={x.key} delta={x.delta} order={order} delay={tAfter + (eq ? 700 : 0)} />);
        })}
        </g>
        {/* Damage, heals and KOs in pixel numbers. */}
        {pops.map((p, k) => {
          const sp = spots.get(p.id);
          if (!sp) return null;
          return (
            <text key={`${sid}-p${k}`} x={sp.x + (k % 2) * 8 * fxk} y={sp.y - (SPRITE * grow) / 2 - 4} textAnchor="middle" className="nn-px-pop" fill={p.color} stroke="#000" strokeWidth={3 * fxk} paintOrder="stroke" style={{ animationDelay: `${p.at}ms`, fontSize: Math.round(11 * fxk) }}>
              {p.text}
            </text>
          );
        })}
        </g>
      </svg>
      </div>
      <Dialogue text={did ?? "THE HUNT BEGINS…"} turn={s.turn} who={s.players[s.active]!.name} />
      <div className="nn-px-scan pointer-events-none absolute inset-0" aria-hidden />
    </div>
  );
}

/** The text box at the bottom, typed out letter by letter like an old game's. */
function Dialogue({ text, turn, who }: { text: string; turn: number; who: string }) {
  const clock = useContext(ReplayClock);
  const [typed, setN] = useState(0);
  const live = clock === null;
  // Typed at a pace that can be read (two letters every 36 ms), and the line before stays up, dimmed, above it.
  const TICK = 36;
  useEffect(() => {
    if (!live) return;
    setN(0);
    const t = setInterval(() => setN((k) => (k >= text.length ? (clearInterval(t), k) : k + 2)), TICK);
    return () => clearInterval(t);
  }, [text, live]);
  const [lines, setLines] = useState<{ now: string; before: string | null }>({ now: text, before: null });
  if (lines.now !== text) setLines({ now: text, before: lines.now });
  // In a video, two letters every TICK ms of the video's own clock since this text came up.
  const [since, setSince] = useState<{ text: string; at: number } | null>(null);
  if (!live && since?.text !== text) setSince({ text, at: clock });
  const n = live ? typed : Math.min(text.length, Math.floor((clock - (since?.text === text ? since.at : clock)) / TICK) * 2);
  return (
    <div className="m-2 flex items-start gap-3 border-4 border-double border-[#f4ead2] bg-[#0b0a18] px-3 py-2 font-['Press_Start_2P',monospace] text-[10px] leading-[1.6] text-[#f4ead2]">
      <span className="shrink-0 text-[#f2c47a]">
        T{turn} · {who.toUpperCase()}
      </span>
      <span className="flex min-h-[3.2em] flex-col">
        {lines.before && <span className="opacity-45">{lines.before.toUpperCase()}</span>}
        <span>
          {text.slice(0, n).toUpperCase()}
          {n < text.length && <span className="nn-blink">▌</span>}
        </span>
      </span>
    </div>
  );
}

/**
 * A piece's hearts and power on the board's stat plate: a dark plate with cut corners, rimmed in its owner's colour, the
 * card's red heart badge with the hearts left (darker when hurt), and its power in yellow.
 */
function StatPlate({ y, t, hearts, hurt, power, near }: { y: number; t: number; hearts: number; hurt: boolean; power: number | null; near: boolean }) {
  const w = t * (power === null ? 2.8 : 5);
  const h = t * 1.9;
  const c = t * 0.35;
  const hx = -w / 2 + t * 1.35;
  return (
    <g transform={`translate(0 ${y})`}>
      <polygon points={`${-w / 2 + c},0 ${w / 2},0 ${w / 2},${h - c} ${w / 2 - c},${h} ${-w / 2},${h} ${-w / 2},${c}`} fill="#1c1633" stroke={near ? "#6ab0f0" : "#f06a78"} strokeWidth={1} />
      <path d={`M ${hx} ${h * 0.86} L ${hx - t * 0.8} ${h * 0.42} Q ${hx - t * 0.8} ${h * 0.12} ${hx - t * 0.4} ${h * 0.12} Q ${hx} ${h * 0.12} ${hx} ${h * 0.32} Q ${hx} ${h * 0.12} ${hx + t * 0.4} ${h * 0.12} Q ${hx + t * 0.8} ${h * 0.12} ${hx + t * 0.8} ${h * 0.42} Z`} fill={hurt ? "#9a1a2a" : "#e8343f"} stroke="#5a0010" strokeWidth={0.6} />
      <text x={hx} y={h * 0.62} textAnchor="middle" className="nn-px-label" style={{ fontSize: t * (hearts > 9 ? 0.6 : 0.8) }} fill="#fff">
        {hearts}
      </text>
      {power !== null && (
        <g>
          {/* The board's yellow sword: a blade, a guard and a grip. */}
          <g transform={`translate(${t * 0.35} ${h / 2}) rotate(45) scale(${t / 10})`} fill="#ffd34a" stroke="#5a3a00" strokeWidth={0.8}>
            <rect x={-1.2} y={-7} width={2.4} height={9} />
            <rect x={-3.5} y={2} width={7} height={1.8} />
            <rect x={-1} y={3.8} width={2} height={3} fill="#a0702a" />
          </g>
          <text x={w / 2 - t * 0.3} y={h * 0.7} textAnchor="end" className="nn-px-label" style={{ fontSize: t * 0.85 }} fill="#ffd34a">
            {power}
          </text>
        </g>
      )}
    </g>
  );
}

/** A name on up to two lines of at most `n` letters, by words, the second cut short with "…" if it still does not fit. */
function nameLines(name: string, n: number): string[] {
  if (name.length <= n) return [name];
  const words = name.split(" ");
  let a = "";
  let k = 0;
  while (k < words.length && (a ? a.length + 1 : 0) + words[k]!.length <= n) a = a ? `${a} ${words[k++]}` : words[k++]!;
  if (!a) a = words[k++]!.slice(0, n);
  const rest = words.slice(k).join(" ");
  if (!rest) return [a];
  return [a, rest.length > n ? rest.slice(0, n - 1) + "…" : rest];
}

/** The card an instance shows, this step or (KO'd) the one before. */
function cardOfId(s: GameState, prev: GameState | null, id: string): string {
  return (s.inst.find((i) => i.id === id) ?? prev?.inst.find((i) => i.id === id))?.cardId ?? "";
}

function statOf(s: GameState, i: Inst, key: Parameters<typeof stat>[2]): number | null {
  try {
    return stat(s, i, key);
  } catch {
    return null;
  }
}

function hasGene(s: GameState, i: Inst, gene: string): boolean {
  try {
    return genes(s, i).includes(gene);
  } catch {
    return false;
  }
}
