/**
 * The replay map's battle effects, drawn in pixels (owner, 2026-12-06: "work on battle animations for the game replays,
 * work on character animations also; add an animation for equipping an item and animations for stats and stat
 * boosts"). Each card attacks its own way (attackFx.ts: Zoe's rocket, Ralph's chainsaw, Rain Master's banjo notes,
 * claws, bites, bolts, flames, …) and falls its own way; an Item drops onto its bearer; a stat raised or lowered pops
 * up over the card. Everything is squares in the map's units, animated in steps like an old game.
 *
 * Timing, from the step's start (T is the replay's time per step): the attacker winds up until `W`, its attack flies
 * or swings until `I` (the impact), then the damage, the knockback and any KO.
 */
/* eslint-disable react-refresh/only-export-components -- beats, anim, OUTLINE, and isRanged are used by the replay map as well as this module */
import type { AttackKind, DeathKind } from "@/components/game/table/attackFx";
import type { CSSProperties, ReactNode } from "react";

export type Pt = { x: number; y: number };

/** The beats of one attack step, in ms. */
export function beats(T: number) {
  const W = Math.round(T * 0.22);
  const I = Math.round(T * 0.72);
  return { W, I, KO: Math.round(I + T * 0.28), END: Math.round(T * 1.9) };
}

/** An inline animation: `name` for `ms`, after `delay`, in `steps` frames (0 for smooth). */
export function anim(name: string, ms: number, delay = 0, steps = 6, extra: CSSProperties = {}): CSSProperties {
  return { animation: `${name} ${ms}ms ${steps ? `steps(${steps})` : "linear"} ${delay}ms both`, transformBox: "fill-box", transformOrigin: "center", ...extra };
}

/** A tiny random sequence from a seed (the same step draws the same sparks). */
function rnd(seed: number) {
  let x = (seed * 2654435761) >>> 0 || 1;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return ((x >>> 0) % 10000) / 10000;
  };
}

/** A one-pixel black outline round an effect, so it reads over any sprite or backdrop. */
export const OUTLINE: CSSProperties = { filter: "drop-shadow(1px 0 0 #000) drop-shadow(-1px 0 0 #000) drop-shadow(0 1px 0 #000) drop-shadow(0 -1px 0 #000)" };

const RANGED = new Set<AttackKind>(["zap", "beam", "shot", "flame", "wave", "frost", "magic", "sting", "sonic", "wail", "rocket", "notes"]);
/** Whether a kind flies or reaches across (the attacker recoils), or is a blow (the attacker lunges in). */
export const isRanged = (k: AttackKind) => RANGED.has(k);

/** One square pixel of an effect. */
const Px = ({ x, y, s = 3, c, style }: { x: number; y: number; s?: number; c: string; style?: CSSProperties }) => <rect x={x - s / 2} y={y - s / 2} width={s} height={s} fill={c} style={style} />;

/** The projectile of each ranged kind, drawn at the origin facing +x. */
function Missile({ kind, color }: { kind: AttackKind; color: string }) {
  switch (kind) {
    case "shot":
      return (
        <g>
          {[0, -9, -18].map((x, k) => (
            <g key={k}>
              <Px x={x} y={k === 1 ? -2 : 1} s={5} c={color} />
              <Px x={x + 1} y={k === 1 ? -2 : 1} s={2} c="#fff" />
            </g>
          ))}
        </g>
      );
    case "rocket":
      return (
        <g>
          <rect x={-8} y={-2.5} width={12} height={5} fill="#d8d8d8" />
          <rect x={4} y={-2.5} width={3} height={5} fill={color} />
          <rect x={7} y={-1.5} width={2} height={3} fill="#ff4a2a" />
          <rect x={-10} y={-4} width={3} height={8} fill="#7a7a7a" />
          <g style={anim("nn-pxf-flicker", 120, 0, 2, { animationIterationCount: "infinite" })}>
            <Px x={-13} y={0} s={5} c="#ffd34a" />
            <Px x={-17} y={0} s={3} c="#ff7a2a" />
          </g>
        </g>
      );
    case "sting":
      return (
        <g>
          <rect x={-12} y={-1} width={16} height={2} fill="#fff" />
          <rect x={-16} y={-1.5} width={5} height={3} fill={color} />
        </g>
      );
    case "flame":
      return (
        <g style={anim("nn-pxf-flicker", 140, 0, 2, { animationIterationCount: "infinite" })}>
          <Px x={0} y={0} s={9} c="#ff7a2a" />
          <Px x={2} y={-1} s={5} c="#ffd34a" />
          <Px x={-7} y={3} s={5} c="#ff3b1a" />
          <Px x={-11} y={-3} s={4} c="#ff7a2a" />
          <Px x={-15} y={1} s={3} c="#7a2a1a" />
        </g>
      );
    case "wave":
      return (
        <g>
          {[-12, -8, -4, 0, 4].map((x, k) => (
            <Px key={k} x={x} y={-[0, 3, 5, 5, 2][k]!} s={4} c={k === 3 ? "#fff" : color} />
          ))}
          {[-10, -2, 6].map((x, k) => (
            <Px key={`d${k}`} x={x} y={4 + (k % 2) * 3} s={3} c="#9fd0ff" />
          ))}
        </g>
      );
    case "frost":
      return (
        <g>
          {[0, -10, -18].map((x, k) => (
            <rect key={k} x={x - 3} y={(k - 1) * 4 - 3} width={6} height={6} fill={k ? color : "#fff"} transform={`rotate(45 ${x} ${(k - 1) * 4})`} />
          ))}
        </g>
      );
    case "magic":
      return (
        <g style={anim("nn-pxf-spin", 400, 0, 8, { animationIterationCount: "infinite" })}>
          {[0, 1, 2, 3].map((k) => {
            const a = (k / 4) * Math.PI * 2;
            const x = Math.cos(a) * 7;
            const y = Math.sin(a) * 7;
            return (
              <g key={k}>
                <rect x={x - 1} y={y - 4} width={2} height={8} fill={k % 2 ? "#fff" : color} />
                <rect x={x - 4} y={y - 1} width={8} height={2} fill={k % 2 ? "#fff" : color} />
              </g>
            );
          })}
        </g>
      );
    case "notes": {
      // Pixel eighth notes, bobbing on their way.
      const note = (x: number, y: number, k: number) => (
        <g key={k} transform={`translate(${x} ${y})`}>
          <g style={anim("nn-pxf-bob", 300, k * 90, 2, { animationIterationCount: "infinite" })}>
            <rect x={-3} y={2} width={5} height={4} fill={color} />
            <rect x={1} y={-7} width={2} height={10} fill={color} />
            <rect x={3} y={-7} width={3} height={2} fill={color} />
            <rect x={5} y={-5} width={2} height={2} fill={color} />
          </g>
        </g>
      );
      return <g>{[note(0, 0, 0), note(-11, -6, 1), note(-20, 3, 2)]}</g>;
    }
    case "sonic":
    case "wail":
      return (
        <g>
          {[0, 1, 2].map((k) => (
            <circle key={k} r={5 + k * 5} fill="none" stroke={kind === "wail" ? "#cfe9ff" : color} strokeWidth={2.5} strokeDasharray="3 3" opacity={1 - k * 0.25} style={anim("nn-pxf-grow", 300, k * 80, 3, { animationIterationCount: "infinite" })} />
          ))}
        </g>
      );
    default:
      return <Px x={0} y={0} s={6} c={color} />;
  }
}

/** Smoke puffs left on the path (a rocket, a flame, a tackle's dust). */
function Trail({ from, to, n, color, start, span }: { from: Pt; to: Pt; n: number; color: string; start: number; span: number }) {
  return (
    <g>
      {Array.from({ length: n }, (_, k) => {
        const t = (k + 0.5) / n;
        return <rect key={k} x={from.x + (to.x - from.x) * t - 3} y={from.y + (to.y - from.y) * t - 3 + (k % 2 ? 2 : -2)} width={6} height={6} fill={color} style={anim("nn-pxf-puff", 500, start + span * t, 4)} />;
      })}
    </g>
  );
}

/** Squares bursting out from a point: the impact. */
export function Burst({ at, color, delay, size = 1, seed, n = 10 }: { at: Pt; color: string; delay: number; size?: number; seed: number; n?: number }) {
  const r = rnd(seed);
  return (
    <g transform={`translate(${at.x} ${at.y})`}>
      <rect x={-8 * size} y={-8 * size} width={16 * size} height={16 * size} fill="#fff" style={anim("nn-pxf-flash", 220, delay, 3)} />
      {Array.from({ length: n }, (_, k) => {
        const a = (k / n) * Math.PI * 2 + r() * 0.4;
        const d = (18 + r() * 14) * size;
        return <rect key={k} x={-2} y={-2} width={4} height={4} fill={k % 3 ? color : "#fff"} style={anim("nn-pxf-spark", 420, delay, 5, { ["--sx" as string]: `${Math.cos(a) * d}px`, ["--sy" as string]: `${Math.sin(a) * d}px` })} />;
      })}
    </g>
  );
}

/** An explosion: rings of fire squares, then smoke (Zoe's rocket, a Boss's guns, a card blowing up). */
export function Explosion({ at, delay, size = 1, seed }: { at: Pt; delay: number; size?: number; seed: number }) {
  const r = rnd(seed);
  return (
    <g transform={`translate(${at.x} ${at.y})`}>
      {/* Rings of fire, each a square and a diamond (an eight-point star), the hottest in the middle. */}
      {([["#c83a1a", 24], ["#ff7a2a", 18], ["#ffe14d", 12], ["#fff", 6]] as const).map(([c, sz], k) => (
        <g key={k} style={anim("nn-pxf-boom", 520, delay + (3 - k) * 30, 5)}>
          <rect x={-sz * size} y={-sz * size} width={sz * 2 * size} height={sz * 2 * size} fill={c} />
          <rect x={-sz * size} y={-sz * size} width={sz * 2 * size} height={sz * 2 * size} fill={c} transform="rotate(45)" />
        </g>
      ))}
      {Array.from({ length: 6 }, (_, k) => (
        <rect key={`s${k}`} x={(r() - 0.5) * 40 * size - 5} y={(r() - 0.7) * 30 * size - 5} width={10} height={10} fill="#4a4458" style={anim("nn-pxf-puff", 900, delay + 300 + k * 50, 5)} />
      ))}
      <Burst at={{ x: 0, y: 0 }} color="#ffd34a" delay={delay} size={1.6 * size} seed={seed + 3} n={14} />
    </g>
  );
}

/** A blow landing on the target: what each melee kind draws there. */
function Blow({ kind, color, at, delay, dir, seed }: { kind: AttackKind; color: string; at: Pt; delay: number; dir: number; seed: number }) {
  const r = rnd(seed);
  switch (kind) {
    case "slash":
      return (
        <g transform={`translate(${at.x} ${at.y - 10}) scale(${dir} 1)`}>
          {[-8, 0, 8].map((o, k) => (
            <rect key={k} x={-16} y={o - 1.5} width={32} height={3} fill={k === 1 ? "#fff" : color} transform="rotate(-40)" style={anim("nn-pxf-swipe", 300, delay + k * 50, 4, { transformOrigin: "left" })} />
          ))}
        </g>
      );
    case "bite":
      return (
        <g transform={`translate(${at.x} ${at.y - 10})`}>
          {[-1, 1].map((side) => (
            <g key={side} style={anim(side < 0 ? "nn-pxf-jaw-top" : "nn-pxf-jaw-bot", 320, delay, 4)}>
              <rect x={-14} y={side * 10 - (side < 0 ? 4 : 0)} width={28} height={4} fill={color} />
              {[-10, -4, 2, 8].map((x) => (
                <rect key={x} x={x} y={side < 0 ? side * 10 : side * 10 - 4} width={3} height={4} fill="#fff" />
              ))}
            </g>
          ))}
        </g>
      );
    case "chainsaw":
      return (
        <g transform={`translate(${at.x} ${at.y - 8})`}>
          <g style={anim("nn-pxf-show", 520, delay, 0)}>
          <g style={anim("nn-pxf-grind", 120, delay, 2, { animationIterationCount: 4 })}>
            <rect x={-18} y={-3} width={30} height={6} fill="#c8c8c8" />
            {Array.from({ length: 8 }, (_, k) => (
              <rect key={k} x={-18 + k * 4} y={-5} width={2} height={2} fill={color} />
            ))}
            {Array.from({ length: 8 }, (_, k) => (
              <rect key={`b${k}`} x={-16 + k * 4} y={3} width={2} height={2} fill={color} />
            ))}
            <rect x={12} y={-5} width={8} height={10} fill="#3a3a3a" />
          </g>
          </g>
          {Array.from({ length: 10 }, (_, k) => (
            <rect key={`s${k}`} x={-1} y={-1} width={2} height={2} fill={k % 2 ? "#ffd34a" : "#fff"} style={anim("nn-pxf-spark", 300, delay + k * 40, 3, { ["--sx" as string]: `${(r() - 0.5) * 40}px`, ["--sy" as string]: `${-10 - r() * 20}px` })} />
          ))}
        </g>
      );
    case "quake":
      return (
        <g transform={`translate(${at.x} ${at.y + 14})`}>
          <polyline points="-22,0 -14,-3 -8,2 -2,-2 4,3 10,-1 18,2 24,0" fill="none" stroke="#1a1020" strokeWidth={3} style={anim("nn-pxf-crack", 600, delay, 4, { transformOrigin: "center" })} />
          {Array.from({ length: 6 }, (_, k) => (
            <rect key={k} x={-2} y={-2} width={5} height={5} fill="#8a6a4a" style={anim("nn-pxf-spark", 450, delay + k * 30, 5, { ["--sx" as string]: `${(k - 2.5) * 8}px`, ["--sy" as string]: `${-14 - r() * 10}px` })} />
          ))}
        </g>
      );
    case "tackle":
    case "punch":
    default:
      return (
        <g transform={`translate(${at.x} ${at.y - 10})`}>
          {/* A star of impact. */}
          <g style={anim("nn-pxf-star", 360, delay, 4)}>
            {Array.from({ length: 8 }, (_, k) => {
              const a = (k / 8) * Math.PI * 2;
              const L = k % 2 ? 9 : 15;
              return <rect key={k} x={0} y={-1.5} width={L} height={3} fill={k % 2 ? "#fff" : color} transform={`rotate(${(a * 180) / Math.PI})`} />;
            })}
            <rect x={-4} y={-4} width={8} height={8} fill="#fff" />
          </g>
        </g>
      );
  }
}

/**
 * One Attack drawn from `from` to `to`: a ranged kind flies (a rocket with its smoke, bullets, a bolt, notes, rings),
 * a blow lands on the target; then the impact (or an explosion for a blast), timed with the step.
 */
export function AttackFx({ kind, color, from, to, T, blast, seed, landed }: { kind: AttackKind; color: string; from: Pt; to: Pt; T: number; blast?: boolean; seed: number; landed: boolean }) {
  const { W, I } = beats(T);
  const dir = Math.sign(to.x - from.x) || 1;
  const src = { x: from.x + dir * 12, y: from.y - 12 };
  const dst = { x: to.x, y: to.y - 12 };
  const dx = dst.x - src.x;
  const dy = dst.y - src.y;
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
  // Between close neighbours an attack arcs up over the sprites, so it is seen.
  const lift = Math.abs(dx) < 50 ? 28 : 10;
  const parts: ReactNode[] = [];
  if (kind === "zap" || kind === "beam") {
    // A bolt (zigzag) or a beam, flickering across from the wind-up to the impact.
    const pts: string[] = [];
    const n = 7;
    const r = rnd(seed);
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      const j = k === 0 || k === n || kind === "beam" ? 0 : (r() - 0.5) * 16;
      const arc = -(kind === "beam" ? lift * 0.5 : lift) * 4 * t * (1 - t);
      pts.push(`${src.x + dx * t - (dy / Math.hypot(dx, dy || 1)) * j},${src.y + dy * t + (dx / Math.hypot(dx, dy || 1)) * j + arc}`);
    }
    if (kind === "zap") {
      parts.push(
        <g key="bolt" style={anim("nn-pxf-strobe", I - W, W, 6)}>
          <polyline points={pts.join(" ")} fill="none" stroke={color} strokeWidth={8} strokeLinejoin="miter" />
          <polyline points={pts.join(" ")} fill="none" stroke="#fff" strokeWidth={3} strokeLinejoin="miter" />
        </g>,
      );
    } else {
      parts.push(
        <g key="beam" style={anim("nn-pxf-strobe", I - W, W, 4)}>
          <polyline points={pts.join(" ")} fill="none" stroke={color} strokeWidth={12} />
          <polyline points={pts.join(" ")} fill="none" stroke="#fff" strokeWidth={4} />
        </g>,
      );
    }
    parts.push(<rect key="charge" x={src.x - 9} y={src.y - 9} width={18} height={18} fill={color} style={anim("nn-pxf-charge", W, 0, 4)} />);
  } else if (isRanged(kind)) {
    // A charge at the hands, then the missile on its way.
    parts.push(<rect key="charge" x={src.x - 8} y={src.y - 8} width={16} height={16} fill={color} opacity={0.8} style={anim("nn-pxf-charge", W, 0, 4)} />);
    if (kind === "rocket" || kind === "flame") parts.push(<Trail key="trail" from={src} to={dst} n={6} color={kind === "rocket" ? "#6a6478" : "#7a2a1a"} start={W} span={I - W} />);
    parts.push(
      <g key="fly" transform={`translate(${src.x} ${src.y})`}>
        <g style={{ ...anim("nn-pxf-fly", I - W, W, 8), ["--dx" as string]: `${dx}px`, ["--dy" as string]: `${dy}px`, ["--mx" as string]: `${dx / 2}px`, ["--my" as string]: `${dy / 2 - lift}px`, transformBox: "view-box", transformOrigin: "0 0" }}>
          <g style={anim("nn-pxf-show", I - W, W, 0)}>
            <g transform={`rotate(${angle}) scale(2.4)`}>
              <Missile kind={kind} color={color} />
            </g>
          </g>
        </g>
      </g>,
    );
  } else {
    // A blow: the attacker's lunge carries it in; it lands at the impact.
    if (kind === "tackle") parts.push(<Trail key="dust" from={{ x: from.x, y: from.y + 14 }} to={{ x: to.x - dir * 12, y: to.y + 14 }} n={4} color="#8a7a6a" start={W} span={I - W} />);
    parts.push(<Blow key="blow" kind={kind} color={color} at={to} delay={I - 80} dir={dir} seed={seed} />);
  }
  if (landed) {
    if (blast) parts.push(<Explosion key="boom" at={dst} delay={I} seed={seed} />);
    else parts.push(<Burst key="hit" at={dst} color={color} delay={I} seed={seed} size={1.4} n={12} />);
  }
  return <g style={OUTLINE}>{parts}</g>;
}

/** A die rolled over the attacker: it tumbles during the wind-up and lands on its number. */
export function Die({ at, value, T }: { at: Pt; value: number; T: number }) {
  const { W } = beats(T);
  const pips: Record<number, [number, number][]> = {
    1: [[0, 0]],
    2: [[-1, -1], [1, 1]],
    3: [[-1, -1], [0, 0], [1, 1]],
    4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
    5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
    6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
  };
  return (
    <g transform={`translate(${at.x} ${at.y - 46})`}>
      <g style={anim("nn-pxf-hold", W + 1300, 0, 0)}>
      <g style={anim("nn-pxf-die", Math.max(300, W + 200), 0, 8)}>
        <rect x={-8} y={-8} width={16} height={16} fill="#f4ead2" stroke="#1a1020" strokeWidth={2} />
        {(pips[value] ?? []).map(([x, y], k) => (
          <rect key={k} x={x * 4.5 - 1.5} y={y * 4.5 - 1.5} width={3} height={3} fill="#1a1020" />
        ))}
      </g>
      </g>
    </g>
  );
}

/** A card going down its own way (attackFx's death kinds), at the KO beat. The sprite's own fade is the caller's. */
export function Death({ kind, at, delay, color, seed }: { kind: DeathKind; at: Pt; delay: number; color: string; seed: number }) {
  const r = rnd(seed);
  if (kind === "explode" || kind === "bomb") return <Explosion at={{ x: at.x, y: at.y - 14 }} delay={delay} seed={seed} size={kind === "bomb" ? 1.4 : 1} />;
  if (kind === "poof")
    return (
      <g transform={`translate(${at.x} ${at.y - 14})`}>
        {Array.from({ length: 7 }, (_, k) => (
          <rect key={k} x={(r() - 0.5) * 30 - 6} y={(r() - 0.5) * 26 - 6} width={12} height={12} fill={k % 2 ? "#d8d4e0" : "#9a94a8"} style={anim("nn-pxf-puff", 700, delay + k * 40, 5)} />
        ))}
      </g>
    );
  if (kind === "splash")
    return (
      <g transform={`translate(${at.x} ${at.y})`}>
        {Array.from({ length: 10 }, (_, k) => (
          <rect key={k} x={-2} y={-2} width={4} height={4} fill={k % 3 ? "#4aa8ff" : "#cfe9ff"} style={anim("nn-pxf-spark", 600, delay + k * 20, 6, { ["--sx" as string]: `${(k - 4.5) * 6}px`, ["--sy" as string]: `${-18 - r() * 16}px` })} />
        ))}
      </g>
    );
  if (kind === "ghost")
    return (
      <g transform={`translate(${at.x} ${at.y - 20})`}>
        <g style={anim("nn-pxf-ghost", 1100, delay, 8)}>
          <rect x={-7} y={-8} width={14} height={14} fill="#e8f4ff" opacity={0.75} />
          <rect x={-7} y={6} width={4} height={4} fill="#e8f4ff" opacity={0.75} />
          <rect x={3} y={6} width={4} height={4} fill="#e8f4ff" opacity={0.75} />
          <rect x={-4} y={-4} width={2} height={3} fill="#1a1020" />
          <rect x={2} y={-4} width={2} height={3} fill="#1a1020" />
        </g>
      </g>
    );
  if (kind === "wilt")
    return (
      <g transform={`translate(${at.x} ${at.y + 8})`}>
        {Array.from({ length: 6 }, (_, k) => (
          <rect key={k} x={(k - 2.5) * 6 - 2} y={-30} width={4} height={3} fill={k % 2 ? "#8bd448" : "#c08a4a"} style={anim("nn-pxf-fall", 800, delay + k * 60, 6)} />
        ))}
      </g>
    );
  // shatter: the sprite breaks into squares that fly and fall.
  return (
    <g transform={`translate(${at.x} ${at.y - 14})`}>
      {Array.from({ length: 12 }, (_, k) => (
        <rect key={k} x={(k % 4) * 6 - 12} y={Math.floor(k / 4) * 6 - 9} width={5} height={5} fill={k % 3 ? color : "#fff"} style={anim("nn-pxf-shard", 700, delay, 7, { ["--sx" as string]: `${(k % 4 - 1.5) * 14 + (r() - 0.5) * 8}px`, ["--sy" as string]: `${-10 + r() * 30}px` })} />
      ))}
    </g>
  );
}

/** An Item dropping onto its bearer: its pixel sprite falls, spins, lands with a ring of sparks; EQUIP! */
export function EquipFx({ at, src, role, delay, seed }: { at: Pt; src: string | null; role: string; delay: number; seed: number }) {
  const c = role === "hex" ? "#c86bff" : role === "companion" ? "#8bd448" : "#ffe14d";
  const word = role === "hex" ? "HEX!" : role === "companion" ? "JOIN!" : role === "packed" ? "PACK!" : "EQUIP!";
  return (
    <g transform={`translate(${at.x} ${at.y - 18})`}>
      <g style={anim("nn-pxf-drop", 700, delay, 10)}>
        {src ? <image href={src} x={-12} y={-12} width={24} height={24} style={{ imageRendering: "pixelated" }} /> : <rect x={-6} y={-6} width={12} height={12} fill={c} />}
      </g>
      <rect x={-14} y={-14} width={28} height={28} fill="none" stroke={c} strokeWidth={2} style={anim("nn-pxf-ring", 420, delay + 650, 4)} />
      <Burst at={{ x: 0, y: 0 }} color={c} delay={delay + 650} seed={seed} n={8} size={0.8} />
      <text y={-30} textAnchor="middle" className="nn-px-label" fill={c} stroke="#000" strokeWidth={2.5} paintOrder="stroke" style={anim("nn-pxf-word", 1000, delay + 650, 6)}>
        {word}
      </text>
    </g>
  );
}

const SHORT: Record<string, string> = { power: "PWR", hearts: "HP", ap: "AP", move: "MOV", utility: "UTL" };

/** A stat raised (gold, ▲, sparkles rising) or lowered (purple, ▼, sinking), stacked when several change at once. */
export function StatFx({ at, stat, delta, order, delay }: { at: Pt; stat: string; delta: number; order: number; delay: number }) {
  const up = delta > 0;
  const c = up ? "#ffe14d" : "#c86bff";
  return (
    <g transform={`translate(${at.x} ${at.y})`}>
      {order === 0 && (
        <>
          <rect x={-18} y={-40} width={36} height={56} fill="none" stroke={c} strokeWidth={2} strokeDasharray="4 2" style={anim("nn-pxf-aura", 900, delay, 6)} />
          {Array.from({ length: 6 }, (_, k) => (
            <rect key={k} x={(k - 2.5) * 6 - 1.5} y={up ? 8 : -36} width={3} height={3} fill={c} style={anim(up ? "nn-pxf-rise" : "nn-pxf-sink", 800, delay + k * 60, 6)} />
          ))}
        </>
      )}
      <text y={-46 - order * 10} textAnchor="middle" className="nn-px-label" fill={c} stroke="#000" strokeWidth={2.5} paintOrder="stroke" style={anim("nn-pxf-word", 1200, delay + 120 + order * 140, 6)}>
        {up ? "▲" : "▼"}
        {SHORT[stat] ?? stat.toUpperCase()}
        {up ? "+" : "−"}
        {Math.abs(delta)}
      </text>
    </g>
  );
}

/** A Level-Up: a pillar of light, the sprite flashing, LV n! */
export function LevelFx({ at, level, delay }: { at: Pt; level: number; delay: number }) {
  return (
    <g transform={`translate(${at.x} ${at.y})`}>
      {[-12, -6, 0, 6].map((x, k) => (
        <rect key={k} x={x} y={-110} width={6} height={124} fill={k % 2 ? "#fff6b0" : "#ffe14d"} opacity={0.55} style={anim("nn-pxf-pillar", 900, delay + k * 40, 6, { transformOrigin: "bottom" })} />
      ))}
      <text y={-58} textAnchor="middle" className="nn-px-label" fill="#fff6b0" stroke="#000" strokeWidth={2.5} paintOrder="stroke" style={anim("nn-pxf-word", 1300, delay + 200, 6)}>
        LV {level}!
      </text>
    </g>
  );
}

/** A word over a card: MISS!, BLOCK!, KO! */
export function Word({ at, text, color, delay }: { at: Pt; text: string; color: string; delay: number }) {
  return (
    <text x={at.x} y={at.y - 50} textAnchor="middle" className="nn-px-pop" fill={color} stroke="#000" strokeWidth={3} paintOrder="stroke" style={{ animationDelay: `${delay}ms` }}>
      {text}
    </text>
  );
}

/** Stars circling the head of a Stunned card. */
export function Dizzy({ y }: { y: number }) {
  return (
    <g transform={`translate(0 ${y})`}>
      <g className="nn-px-dizzy">
        {[0, 1, 2].map((k) => {
          const a = (k / 3) * Math.PI * 2;
          return (
            <g key={k} transform={`translate(${Math.cos(a) * 10} ${Math.sin(a) * 3})`}>
              <rect x={-1} y={-3} width={2} height={6} fill="#ffe14d" />
              <rect x={-3} y={-1} width={6} height={2} fill="#ffe14d" />
            </g>
          );
        })}
      </g>
    </g>
  );
}

/** A target marked: corner brackets closing in on the card an Attack is declared at, blinking. */
export function Reticle({ at }: { at: Pt }) {
  const c = "#ff3b3b";
  const k = 16;
  return (
    <g transform={`translate(${at.x} ${at.y - 12})`}>
      <g style={anim("nn-pxf-lock", 600, 0, 4)}>
        {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, y], j) => (
          <g key={j}>
            <rect x={x! * k - (x! > 0 ? 6 : 0)} y={y! * k - (y! > 0 ? 2 : 0)} width={6} height={2} fill={c} />
            <rect x={x! * k - (x! > 0 ? 2 : 0)} y={y! * k - (y! > 0 ? 6 : 0)} width={2} height={6} fill={c} />
          </g>
        ))}
      </g>
      <g style={anim("nn-pxf-blink", 300, 600, 2, { animationIterationCount: 4 })}>
        <rect x={-1} y={-4} width={2} height={8} fill={c} />
        <rect x={-4} y={-1} width={8} height={2} fill={c} />
      </g>
    </g>
  );
}
