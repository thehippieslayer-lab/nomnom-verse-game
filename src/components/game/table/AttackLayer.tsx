/**
 * Each card's own attack, drawn over the table from the attacker to its target, and its fall when KO'd (owner,
 * 2026-12-05: "attack and death animations based on each card"). The style and colour come from attackFx.ts. Drawn
 * in screen space over everything, from card to card in their slots (as the Attack arrow runs), so zoom and scroll do not
 * matter. A KO'd card has left the board by the time it is drawn: where it stood is remembered from the frame before.
 */
/* eslint-disable react-refresh/only-export-components -- rememberPlaces is called from the table so a KO can be drawn after the card has left */
import { faceImage, CARD_BY_ID } from "@/data/cards";
import { GENE_RULE } from "@/data/geneRules";
import { geneIcon } from "@/components/game/icons";
import { useLayoutEffect, useState, type CSSProperties } from "react";
import { attackStyle, type AttackKind } from "./attackFx";
import { placeOf } from "./Arrows";
import type { Fx } from "./marks";

type Pt = { x: number; y: number };
const centre = (r: DOMRect): Pt => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });

/** Where every card on the board stood at the last frame (for a KO, drawn after the card has gone). */
const lastSeen = new Map<string, DOMRect>();
/** The Sector each card's marker stood beside at the last frame (a Bugadon's bomb goes off there). */
const lastSector = new Map<string, DOMRect>();
export function rememberPlaces() {
  lastSeen.clear();
  lastSector.clear();
  const sectors = [...document.querySelectorAll<HTMLElement>('[data-key^="sector:"]')].map((el) => el.getBoundingClientRect());
  for (const el of document.querySelectorAll<HTMLElement>('[data-key^="inst:"][data-kind="marker"], [data-key^="inst:"][data-kind="card"]')) {
    const id = el.getAttribute("data-key")!.slice(5);
    const r = el.getBoundingClientRect();
    // The card in its slot wins over its marker on the Dungeon: it is large enough to see the fall.
    if (el.getAttribute("data-kind") === "card" || !lastSeen.has(id)) lastSeen.set(id, r);
    if (el.getAttribute("data-kind") === "marker" && sectors.length) {
      const c = centre(r);
      const near = sectors.reduce((best, x) => (Math.hypot(centre(x).x - c.x, centre(x).y - c.y) < Math.hypot(centre(best).x - c.x, centre(best).y - c.y) ? x : best));
      lastSector.set(id, near);
    }
  }
}

export function AttackLayer({ fx, cardOf, anim }: { fx: Fx[]; cardOf: (instId: string) => string | undefined; anim: boolean }) {
  // Mounted only while something is showing: an idle full-screen overlay still made the browser repaint the page.
  if (!anim || !fx.length) return null;
  return (
    <svg className="nn-fx pointer-events-none fixed inset-0 z-[45] h-full w-full overflow-visible" style={{ willChange: "transform", contain: "strict" }} aria-hidden>
      {fx.map((f) =>
        f.kind === "attack" && f.by && f.target ? (
          <Attack key={f.key} by={f.by} target={f.target} cardId={cardOf(f.by)} />
        ) : f.kind === "ko" && f.target ? (
          <Fall key={f.key} target={f.target} cardId={f.cardId} />
        ) : f.kind === "gene" && f.target && f.gene ? (
          <GenePop key={f.key} target={f.target} gene={f.gene} />
        ) : f.kind === "ability" && f.target && f.cardId ? (
          <LinePop key={f.key} target={f.target} cardId={f.cardId} on={f.on ?? ""} cardOf={cardOf} />
        ) : f.kind === "slayer" && f.target ? (
          <Slayer key={f.key} target={f.target} seed={f.key} />
        ) : f.kind === "equip" && f.target && f.cardId ? (
          <Equip key={f.key} target={f.target} cardId={f.cardId} role={f.role} />
        ) : f.kind === "stat" && f.target && f.stat && f.amount ? (
          <StatPop key={f.key} target={f.target} stat={f.stat} delta={f.amount} order={fx.filter((x) => x.kind === "stat" && x.target === f.target && x.key < f.key).length} />
        ) : f.kind === "level" && f.target ? (
          <LevelUp key={f.key} target={f.target} level={f.amount ?? 0} />
        ) : null,
      )}
    </svg>
  );
}

function Attack(props: { by: string; target: string; cardId?: string }) {
  const [at, setAt] = useState<Pt | null>(null);
  useLayoutEffect(() => {
    const eb = placeOf(`inst:${props.target}`, "card");
    if (eb) setAt(centre(eb.getBoundingClientRect()));
  }, [props.target]);
  const blast = props.cardId ? attackStyle(props.cardId).blast : false;
  return (
    <>
      <AttackDrawn {...props} />
      {blast && at && <Explosion at={at} size={1.1} delay={480} seed={props.by.length * 7 + props.target.length} />}
    </>
  );
}

function AttackDrawn({ by, target, cardId }: { by: string; target: string; cardId?: string }) {
  const [pts, setPts] = useState<{ a: Pt; b: Pt } | null>(null);
  useLayoutEffect(() => {
    // Card to card, as the Attack arrow runs: the markers on a Sector stand too close together to see it between them.
    const ea = placeOf(`inst:${by}`, "card");
    const eb = placeOf(`inst:${target}`, "card");
    if (ea && eb) setPts({ a: centre(ea.getBoundingClientRect()), b: centre(eb.getBoundingClientRect()) });
  }, [by, target]);
  if (!pts || !cardId) return null;
  const st = attackStyle(cardId);
  // Only a card whose face gives it range attacks from afar (owner, 2026-12-13: "a lot of projectile for cards that
  // don't have long range or targeting effects"). Any other card strikes up close: its effect starts right beside the
  // target, so nothing flies across the board.
  const b = pts.b;
  const far = Math.hypot(b.x - pts.a.x, b.y - pts.a.y) || 1;
  const close = Math.min(70, far);
  const a = st.ranged ? pts.a : { x: b.x - ((b.x - pts.a.x) / far) * close, y: b.y - ((b.y - pts.a.y) / far) * close };
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const ang = (Math.atan2(dy, dx) * 180) / Math.PI;
  const c = st.color;
  // Big enough to see at any zoom, and a Boss's bigger still.
  const big = (st.boss ? 1.6 : 1) * 1.8;
  const glow = { filter: `drop-shadow(0 0 6px ${c})` } as CSSProperties;
  const anim = (name: string, ms: number, delay = 0): CSSProperties => ({ animation: `${name} ${Math.round(ms * 1.4)}ms ease-out ${Math.round(delay * 1.4)}ms both` });
  // The card's emblem: thrown or fired at the target from afar, swung onto it up close.
  const thrown = !!st.ranged && ["shot", "beam", "zap", "flame", "wave", "sonic", "sting", "wail", "frost", "magic"].includes(st.kind);
  const fs = 36 * (st.boss ? 1.4 : 1);
  const emblem = st.token ? (
    <g style={{ filter: `drop-shadow(0 0 5px ${c}) drop-shadow(2px 2px 0 #000)${st.hue ? ` hue-rotate(${st.hue}deg)` : ""}` }}>
      {thrown && (
        <text x={a.x} y={a.y} fontSize={fs} textAnchor="middle" dominantBaseline="central" style={{ ["--dx" as string]: `${dx}px`, ["--dy" as string]: `${dy}px`, ...anim("nn-fly", 380) }}>
          {st.token}
        </text>
      )}
      <g transform={`translate(${b.x} ${b.y - 6})`}>
        <text fontSize={fs * 1.5} textAnchor="middle" dominantBaseline="central" style={anim("nn-pop-fade", 620, thrown ? 330 : 60)}>
          {st.token}
        </text>
      </g>
    </g>
  ) : null;
  return (
    <>
      {drawing(st.kind)}
      {emblem}
    </>
  );
  function drawing(kind: AttackKind) {
  switch (kind) {
    case "slash":
      return (
        <g transform={`translate(${b.x} ${b.y}) rotate(-35) scale(${big})`} style={glow}>
          {[-14, 0, 14].map((o, k) => (
            <line key={k} x1={-34} y1={o} x2={34} y2={o} stroke={c} strokeWidth={5} strokeLinecap="round" pathLength={1} strokeDasharray="1" style={anim("nn-draw", 380, k * 60)} />
          ))}
        </g>
      );
    case "bite":
      return (
        <g transform={`translate(${b.x} ${b.y}) scale(${big})`} style={glow}>
          <path d="M-30 -6 Q0 -40 30 -6 L22 -12 L14 -4 L6 -12 L-2 -4 L-10 -12 L-18 -4 Z" fill={c} style={anim("nn-jaw-top", 420)} />
          <path d="M-30 6 Q0 40 30 6 L22 12 L14 4 L6 12 L-2 4 L-10 12 L-18 4 Z" fill={c} style={anim("nn-jaw-bottom", 420)} />
        </g>
      );
    case "zap": {
      const n = 7;
      const d = Array.from({ length: n + 1 }, (_, k) => {
        const t = k / n;
        const j = k === 0 || k === n ? 0 : (k % 2 ? 1 : -1) * 14;
        return `${a.x + dx * t - (dy / len) * j},${a.y + dy * t + (dx / len) * j}`;
      }).join(" ");
      return (
        <g style={glow}>
          <polyline points={d} fill="none" stroke="#fff" strokeWidth={6 * big} style={anim("nn-flicker", 500)} />
          <polyline points={d} fill="none" stroke={c} strokeWidth={3 * big} style={anim("nn-flicker", 500)} />
        </g>
      );
    }
    case "beam":
      return (
        <g style={glow}>
          <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={c} strokeWidth={14 * big} strokeLinecap="round" opacity={0.6} pathLength={1} strokeDasharray="1" style={anim("nn-beam", 600)} />
          <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#fff" strokeWidth={4 * big} strokeLinecap="round" pathLength={1} strokeDasharray="1" style={anim("nn-beam", 600)} />
        </g>
      );
    case "shot":
      return (
        <g style={glow}>
          {[0, 1, 2].map((k) => (
            <circle key={k} r={6 * big} fill={c} cx={a.x} cy={a.y} style={{ ["--dx" as string]: `${dx}px`, ["--dy" as string]: `${dy}px`, ...anim("nn-fly", 320, k * 90) }} />
          ))}
          <Burst at={b} color={c} delay={300} size={big} />
        </g>
      );
    case "punch":
      return <Burst at={b} color={c} size={1.5 * big} star />;
    case "tackle":
      return (
        <g style={glow}>
          {[-10, 0, 10].map((o, k) => (
            <line key={k} x1={a.x - (dy / len) * o} y1={a.y + (dx / len) * o} x2={b.x - (dy / len) * o} y2={b.y + (dx / len) * o} stroke={c} strokeWidth={3} pathLength={1} strokeDasharray="1" opacity={0.7} style={anim("nn-dash", 360, k * 40)} />
          ))}
          <Burst at={b} color={c} delay={280} size={1.2 * big} star />
        </g>
      );
    case "flame":
      return (
        <g style={glow}>
          {[0, 1, 2, 3, 4].map((k) => (
            <circle key={k} r={(8 + k * 4) * big} fill={k % 2 ? c : "#ff7a1a"} opacity={0.85} cx={a.x} cy={a.y} style={{ ["--dx" as string]: `${dx}px`, ["--dy" as string]: `${dy}px`, ...anim("nn-fly-fade", 420, k * 50) }} />
          ))}
        </g>
      );
    case "wave":
      return (
        <g transform={`translate(${b.x} ${b.y})`} style={glow}>
          {[0, 1, 2].map((k) => (
            <circle key={k} r={30 * big} fill="none" stroke={c} strokeWidth={4} style={anim("nn-ring", 600, k * 120)} />
          ))}
          {/* Placed by its parent group: an animated transform would replace a transform on the shape itself. */}
          {[0, 60, 120, 180, 240, 300].map((r, k) => (
            <g key={`d${k}`} transform={`rotate(${r})`}>
              <circle r={4 * big} fill={c} cx={0} cy={0} style={anim("nn-drop", 600, 100)} />
            </g>
          ))}
        </g>
      );
    case "frost":
      return (
        <g transform={`translate(${b.x} ${b.y}) scale(${big})`} style={glow}>
          {[0, 60, 120].map((r, k) => (
            <line key={k} x1={-30} y1={0} x2={30} y2={0} transform={`rotate(${r})`} stroke={c} strokeWidth={4} strokeLinecap="round" pathLength={1} strokeDasharray="1" style={anim("nn-draw", 400, k * 70)} />
          ))}
          <circle r={10} fill="#fff" style={anim("nn-pop-fade", 500, 200)} />
        </g>
      );
    case "magic":
      return (
        <g transform={`translate(${b.x} ${b.y})`} style={glow}>
          {Array.from({ length: 8 }, (_, k) => (
            <g key={k} transform={`rotate(${k * 45}) translate(0 ${-38 * big}) scale(${big})`}>
              <path d="M0 -7 L2 -2 L7 0 L2 2 L0 7 L-2 2 L-7 0 L-2 -2 Z" fill={k % 2 ? c : "#fff"} style={anim("nn-spiral", 650, k * 30)} />
            </g>
          ))}
        </g>
      );
    case "sting":
      return (
        <g style={glow}>
          <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={c} strokeWidth={2.5 * big} pathLength={1} strokeDasharray="0.15 1" style={anim("nn-needle", 260)} />
          <Burst at={b} color={c} delay={220} size={0.8 * big} />
        </g>
      );
    case "quake":
      return (
        <g transform={`translate(${b.x} ${b.y})`} style={glow}>
          {[0, 1, 2].map((k) => (
            <ellipse key={k} rx={44 * big} ry={18 * big} fill="none" stroke={c} strokeWidth={5} style={anim("nn-ring", 700, k * 140)} />
          ))}
          <Burst at={{ x: 0, y: 0 }} color={c} size={big} star />
        </g>
      );
    case "sonic":
      return (
        <g transform={`translate(${a.x} ${a.y}) rotate(${ang})`} style={glow}>
          {[0, 1, 2, 3].map((k) => (
            <path key={k} d={`M ${len * 0.2} -26 Q ${len * 0.2 + 18} 0 ${len * 0.2} 26`} fill="none" stroke={c} strokeWidth={4 * big} style={{ ["--dx" as string]: `${len * 0.75}px`, ["--dy" as string]: "0px", ...anim("nn-fly-fade", 520, k * 90) }} />
          ))}
        </g>
      );
    case "wail": {
      const d = `M ${a.x} ${a.y} ` + Array.from({ length: 6 }, (_, k) => `Q ${a.x + dx * ((k + 0.5) / 6) - (dy / len) * (k % 2 ? 18 : -18)} ${a.y + dy * ((k + 0.5) / 6) + (dx / len) * (k % 2 ? 18 : -18)} ${a.x + dx * ((k + 1) / 6)} ${a.y + dy * ((k + 1) / 6)}`).join(" ");
      return <path d={d} fill="none" stroke={c} strokeWidth={8 * big} opacity={0.6} strokeLinecap="round" pathLength={1} strokeDasharray="1" style={{ ...glow, ...anim("nn-beam", 700) }} />;
    }
    case "rocket":
      // The rocket, nose first, with puffs of smoke left behind it; the blast is drawn on the target.
      return (
        <g>
          <g style={{ ["--dx" as string]: `${dx}px`, ["--dy" as string]: `${dy}px`, ...anim("nn-fly", 340) }}>
            <g transform={`translate(${a.x} ${a.y}) rotate(${ang}) scale(${big})`} style={glow}>
              <path d="M-14 -5 L8 -5 L16 0 L8 5 L-14 5 Z" fill="#e8e8e8" stroke="#222" strokeWidth={1.5} />
              <path d="M-14 -5 L-19 -10 L-10 -5 Z M-14 5 L-19 10 L-10 5 Z" fill={c} />
              <path d="M-14 -3 L-26 0 L-14 3 Z" fill="#ffd34a" />
            </g>
          </g>
          {[0.2, 0.4, 0.6, 0.8].map((f, k) => (
            <circle key={k} cx={a.x + dx * f} cy={a.y + dy * f} r={7 * big} fill="#cfcfcf" opacity={0.7} style={anim("nn-pop-fade", 520, 60 + f * 300)} />
          ))}
        </g>
      );
    case "chainsaw":
      // Two passes of a toothed blade, and sparks thrown off.
      return (
        <g transform={`translate(${b.x} ${b.y}) rotate(-30) scale(${big})`} style={glow}>
          {[-8, 8].map((o, k) => (
            <polyline key={k} points={Array.from({ length: 13 }, (_, i) => `${-36 + i * 6},${o + (i % 2 ? -5 : 5)}`).join(" ")} fill="none" stroke={k ? c : "#fff"} strokeWidth={3.5} strokeLinejoin="miter" pathLength={1} strokeDasharray="1" style={anim("nn-draw", 420, k * 110)} />
          ))}
          {Array.from({ length: 7 }, (_, k) => (
            <g key={`s${k}`} transform={`rotate(${-70 + k * 22})`}>
              <line x1={0} y1={0} x2={0} y2={-10} stroke="#ffd34a" strokeWidth={2.5} strokeLinecap="round" style={anim("nn-drop", 380, 120 + k * 25)} />
            </g>
          ))}
        </g>
      );
    case "notes":
      // Banjo music: notes fly across, rain falls on the target.
      return (
        <g style={glow}>
          {["♪", "♫", "♪", "♬"].map((ch, k) => (
            <text key={k} x={a.x} y={a.y + (k % 2 ? -14 : 10)} fontSize={26 * big} fill={k % 2 ? c : "#fff"} stroke="#000" strokeWidth={1} style={{ ["--dx" as string]: `${dx}px`, ["--dy" as string]: `${dy}px`, ...anim("nn-fly", 520, k * 90) }}>
              {ch}
            </text>
          ))}
          {Array.from({ length: 7 }, (_, k) => (
            <line key={`r${k}`} x1={b.x - 40 + k * 13} y1={b.y - 50} x2={b.x - 46 + k * 13} y2={b.y - 34} stroke={c} strokeWidth={2.5} strokeLinecap="round" style={{ ["--dx" as string]: "-8px", ["--dy" as string]: "60px", ...anim("nn-fly", 520, 300 + (k % 3) * 70) }} />
          ))}
        </g>
      );
  }
  }
}

function Burst({ at, color, delay = 0, size = 1, star = false }: { at: Pt; color: string; delay?: number; size?: number; star?: boolean }) {
  const d = star ? "M0 -30 L8 -9 L30 -9 L12 4 L19 26 L0 13 L-19 26 L-12 4 L-30 -9 L-8 -9 Z" : "M0 -18 L5 -5 L18 0 L5 5 L0 18 L-5 5 L-18 0 L-5 -5 Z";
  return (
    <g transform={`translate(${at.x} ${at.y}) scale(${size})`}>
      <path d={d} fill={color} stroke="#fff" strokeWidth={2} style={{ animation: `nn-pop-fade 600ms ease-out ${delay * 1.4}ms both`, filter: `drop-shadow(0 0 8px ${color})` }} />
    </g>
  );
}

/** A card KO'd: its face where it stood, falling the way it falls. */
/**
 * Where a card stood, read once as its drawing is made: the table forgets the places of cards gone from the board on
 * its next frame (and in development React runs each effect twice, so an effect would read them already forgotten).
 */
function useStoodAt(target: string, prefer: "live" | "remembered" = "remembered"): DOMRect | null {
  const [first] = useState<DOMRect | null>(() => (prefer === "remembered" ? (lastSeen.get(target) ?? null) : null));
  const [at, setAt] = useState<DOMRect | null>(first);
  useLayoutEffect(() => {
    if (first) return;
    setAt(placeOf(`inst:${target}`, "card")?.getBoundingClientRect() ?? lastSeen.get(target) ?? null);
  }, [target, first]);
  return at;
}

function Fall({ target, cardId }: { target: string; cardId?: string }) {
  const at = useStoodAt(target);
  const [sector] = useState<DOMRect | null>(() => lastSector.get(target) ?? null);
  if (!at || !cardId) return null;
  const st = attackStyle(cardId);
  if (st.death === "bomb") return <Bomb target={target} cardId={cardId} at={sector ?? at} />;
  const size = Math.max(80, Math.min(150, 1.6 * Math.max(at.width, at.height)));
  const p = centre(at);
  const img = faceImage(CARD_BY_ID[cardId]);
  const half = size / 2;
  const anim = (name: string, ms: number, delay = 0): CSSProperties => ({ animation: `${name} ${ms}ms ease-in ${delay}ms both`, transformBox: "fill-box", transformOrigin: "center" });
  const pieces = st.death === "shatter" || st.death === "explode";
  return (
    <g transform={`translate(${p.x} ${p.y})`}>
      {pieces ? (
        [
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ].map(([sx, sy], k) => (
          <g key={k} style={{ ["--sx" as string]: `${sx! * 50}px`, ["--sy" as string]: `${sy! * 50}px`, ...anim("nn-shard", 800) }}>
            <clipPath id={`clip-${target}-${k}`}>
              <rect x={sx! < 0 ? -half : 0} y={sy! < 0 ? -half : 0} width={half} height={half} />
            </clipPath>
            <image href={img} x={-half} y={-half} width={size} height={size} clipPath={`url(#clip-${target}-${k})`} />
          </g>
        ))
      ) : (
        <image href={img} x={-half} y={-half} width={size} height={size} style={anim(st.death === "ghost" ? "nn-ghost" : st.death === "wilt" ? "nn-wilt" : st.death === "splash" ? "nn-melt" : "nn-poof", 900)} />
      )}
      {st.death === "explode" &&
        [0, 1, 2].map((k) => <circle key={k} r={size * 0.6} fill="none" stroke={k ? "#ffd34a" : "#ff5a1f"} strokeWidth={6} style={{ animation: `nn-ring 700ms ease-out ${k * 110}ms both` }} />)}
      {st.death === "poof" &&
        [0, 1, 2, 3, 4].map((k) => (
          <g key={k} transform={`rotate(${k * 72}) translate(0 ${-size * 0.3})`}>
            <circle r={size * 0.25} fill="#e8e8f0" opacity={0.8} style={{ animation: `nn-pop-fade 700ms ease-out ${k * 40}ms both` }} />
          </g>
        ))}
      {st.death === "splash" && [0, 1].map((k) => <circle key={k} r={size * 0.5} fill="none" stroke="#5ad1ff" strokeWidth={4} style={{ animation: `nn-ring 700ms ease-out ${k * 150}ms both` }} />)}
      <text y={size * 0.62} textAnchor="middle" className="nn-pixel" fontSize={12} fill="#ff5d8f" stroke="#000" strokeWidth={3} paintOrder="stroke" style={{ animation: "nn-pop-fade 1000ms ease-out both" }}>
        KO
      </text>
    </g>
  );
}

/** A little random from a seed, the same every time it is drawn. */
function rnd(seed: number) {
  let x = seed * 9301 + 49297;
  return () => ((x = (x * 9301 + 49297) % 233280) / 233280);
}

/**
 * An explosion: a white flash, a fireball, a shockwave, flying debris and smoke (owner, 2026-12-05: Zoe's and Alpha
 * Bugadon's attacks; a Bugadon's KO, bigger, is a bomb going off in the Sector).
 */
function Explosion({ at, size = 1, delay = 0, seed = 1, boom = false }: { at: Pt; size?: number; delay?: number; seed?: number; boom?: boolean }) {
  const r = rnd(seed);
  const R = 60 * size;
  const a = (name: string, ms: number, d = 0, ease = "ease-out"): CSSProperties => ({ animation: `${name} ${ms}ms ${ease} ${delay + d}ms both`, transformBox: "fill-box", transformOrigin: "center" });
  return (
    <g transform={`translate(${at.x} ${at.y})`}>
      <circle r={R * 1.3} fill="#fff" style={a("nn-flash", 260)} />
      <circle r={R} fill="#ff5a1f" style={a("nn-boom", 750, 40)} />
      <circle r={R * 0.75} fill="#ffb02e" style={a("nn-boom", 650, 60)} />
      <circle r={R * 0.45} fill="#fff4c0" style={a("nn-boom", 500, 80)} />
      <circle r={R * 1.1} fill="none" stroke="#fff" strokeWidth={6} style={a("nn-ring", 600, 60)} />
      <circle r={R * 1.4} fill="none" stroke="#ffb02e" strokeWidth={4} style={a("nn-ring", 800, 140)} />
      {Array.from({ length: 14 }, (_, k) => {
        const ang = (k / 14) * Math.PI * 2 + r() * 0.4;
        const d = R * (1.4 + r() * 1.4);
        const w = 4 + r() * 6;
        return (
          <g key={`d${k}`} style={{ ["--dx" as string]: `${Math.cos(ang) * d}px`, ["--dy" as string]: `${Math.sin(ang) * d}px`, ...a("nn-debris", 800 + r() * 400, 60) }}>
            <rect x={-w / 2} y={-w / 2} width={w} height={w} fill={k % 3 ? "#5a3a2a" : "#ffd34a"} />
          </g>
        );
      })}
      {Array.from({ length: 6 }, (_, k) => (
        <g key={`s${k}`} transform={`translate(${(r() - 0.5) * R * 1.2} ${(r() - 0.5) * R * 0.6})`}>
          <circle r={R * (0.35 + r() * 0.25)} fill={k % 2 ? "#4a4a58" : "#6a6a78"} style={{ ["--dx" as string]: `${(r() - 0.5) * 40}px`, ...a("nn-smoke", 1400, 300 + k * 60, "ease-out") }} />
        </g>
      ))}
      {boom && (
        <text y={-R * 0.2} textAnchor="middle" className="nn-pixel" fontSize={Math.round(18 * size)} fill="#ffd34a" stroke="#3a0a00" strokeWidth={5} paintOrder="stroke" style={a("nn-gene-pop", 1400, 120)}>
          BOOM!
        </text>
      )}
    </g>
  );
}

/** A Bugadon KO'd: a bomb goes off in its Sector, the card's face blown away in it. */
function Bomb({ target, cardId, at }: { target: string; cardId: string; at: DOMRect }) {
  const where = at;
  const p = centre(where);
  const size = Math.max(1.6, Math.min(3, Math.max(where.width, where.height) / 55));
  const img = faceImage(CARD_BY_ID[cardId]);
  const half = 40;
  return (
    <g>
      <Explosion at={p} size={size} seed={target.length * 13 + 7} boom />
      <g transform={`translate(${p.x} ${p.y})`}>
        <image href={img} x={-half} y={-half} width={half * 2} height={half * 2} style={{ ["--sx" as string]: "0px", ["--sy" as string]: "-90px", animation: "nn-shard 700ms ease-in both", transformBox: "fill-box", transformOrigin: "center" }} />
      </g>
    </g>
  );
}

const GENE_COLOR: Record<string, string> = {
  "tough-skin": "#c8d0e0", siphon: "#ff4a8a", "defense-mechanism": "#ffb02e", "quick-reflexes": "#5fe3ff", focus: "#ffe14d", hunter: "#8bd448",
  boost: "#8bd448", imposing: "#ff5a3c", digger: "#c08a4a", genius: "#bff4ff", flying: "#e0f0ff", reach: "#b9a6ff", "long-range": "#ff7a4a", nimble: "#9aff6a",
};

/** A gene taking effect: its icon and name pop up over the card, with a ring in its colour. */
function GenePop({ target, gene }: { target: string; gene: string }) {
  const at = useStoodAt(target, "live");
  if (!at) return null;
  const p = centre(at);
  const c = GENE_COLOR[gene] ?? "#ffffff";
  const name = (GENE_RULE.get(gene)?.name ?? gene).toUpperCase();
  const icon = geneIcon(gene as never);
  const a = (n: string, ms: number, d = 0): CSSProperties => ({ animation: `${n} ${ms}ms ease-out ${d}ms both`, transformBox: "fill-box", transformOrigin: "center" });
  return (
    <g transform={`translate(${p.x} ${p.y - at.height * 0.25})`}>
      <circle r={34} fill="none" stroke={c} strokeWidth={4} style={a("nn-ring", 700)} />
      <g style={a("nn-gene-pop", 1600, 60)}>
        {icon && <image href={icon} x={-22} y={-46} width={44} height={44} />}
        <text y={16} textAnchor="middle" className="nn-pixel" fontSize={14} fill={c} stroke="#000" strokeWidth={5} paintOrder="stroke">
          {name}!
        </text>
      </g>
    </g>
  );
}

/**
 * A card's own printed line resolving (audit 2026-12-21: it had a sound and no mark). The gene pop's quieter sibling:
 * one thin ring and the line's trigger as the face prints it (REST, ENTER, START); when the line is printed on another
 * card, an Item it carries or the Sector it stands in, that card's name beneath. No icon and a smaller ring, since a
 * line fires about twice as often as a gene.
 */
function LinePop({ target, cardId, on, cardOf }: { target: string; cardId: string; on: string; cardOf: (instId: string) => string | undefined }) {
  const at = useStoodAt(target, "live");
  if (!at) return null;
  const p = centre(at);
  const c = "#ffe08a";
  const from = cardOf(target) === cardId ? null : (CARD_BY_ID[cardId]?.name ?? null);
  const a = (n: string, ms: number, d = 0): CSSProperties => ({ animation: `${n} ${ms}ms ease-out ${d}ms both`, transformBox: "fill-box", transformOrigin: "center" });
  return (
    <g transform={`translate(${p.x} ${p.y + at.height * 0.2})`}>
      <circle r={24} fill="none" stroke={c} strokeWidth={2.5} style={a("nn-ring", 600)} />
      <g style={a("nn-gene-pop", 1400, 60)}>
        <text y={4} textAnchor="middle" className="nn-pixel" fontSize={11} fill={c} stroke="#000" strokeWidth={4} paintOrder="stroke">
          {on.replace(/_/g, " ")}
        </text>
        {from && (
          <text y={20} textAnchor="middle" fontSize={11} fontWeight={700} fill="#fff" stroke="#000" strokeWidth={3.5} paintOrder="stroke">
            {from}
          </text>
        )}
      </g>
    </g>
  );
}

/**
 * SLAYER (owner, 2026-12-05: "dramatic slash marks and blood splatters"): three great claw slashes torn across the
 * KO'd card, blood sprayed and dripping, a red flash over the table, and SLAYER!
 */
function Slayer({ target, seed }: { target: string; seed: number }) {
  const at = useStoodAt(target);
  if (!at) return null;
  const p = centre(at);
  const S = Math.max(90, Math.min(200, 1.9 * Math.max(at.width, at.height)));
  const r = rnd(seed);
  const a = (n: string, ms: number, d = 0, ease = "ease-out"): CSSProperties => ({ animation: `${n} ${ms}ms ${ease} ${d}ms both`, transformBox: "fill-box", transformOrigin: "center" });
  const blood = "#b0001a";
  return (
    <g>
      <rect x={0} y={0} width="100%" height="100%" fill="url(#nn-slayer-flash)" style={a("nn-flash", 700, 330)} />
      <defs>
        <radialGradient id="nn-slayer-flash">
          <stop offset="40%" stopColor="#ff0020" stopOpacity={0} />
          <stop offset="100%" stopColor="#8a0010" stopOpacity={0.55} />
        </radialGradient>
      </defs>
      <g transform={`translate(${p.x} ${p.y})`}>
        {/* Blood: splats, a spray of drops, and drips running down. */}
        {Array.from({ length: 9 }, (_, k) => {
          const x = (r() - 0.5) * S * 1.1;
          const y = (r() - 0.5) * S * 0.9;
          const rr = 6 + r() * 16;
          return <circle key={`b${k}`} cx={x} cy={y} r={rr} fill={k % 3 ? blood : "#7a0010"} style={a("nn-splat", 1700, 330 + k * 25)} />;
        })}
        {Array.from({ length: 18 }, (_, k) => {
          const ang = r() * Math.PI * 2;
          const d = S * (0.35 + r() * 0.5);
          return <circle key={`s${k}`} cx={Math.cos(ang) * d} cy={Math.sin(ang) * d} r={1.5 + r() * 3} fill={blood} style={a("nn-splat", 1600, 360 + k * 10)} />;
        })}
        {Array.from({ length: 5 }, (_, k) => {
          const x = (r() - 0.5) * S * 0.8;
          const y = (r() - 0.3) * S * 0.4;
          return <rect key={`d${k}`} x={x} y={y} width={3 + r() * 3} height={18 + r() * 30} rx={2} fill={blood} style={{ ...a("nn-drip", 1700, 500 + k * 60, "ease-in"), transformOrigin: "top" }} />;
        })}
        {/* The slashes: three long tapered streaks torn across. */}
        <g transform="rotate(-38)">
          {[-1, 0, 1].map((k) => {
            const y = k * S * 0.16;
            const L = S * 0.75;
            return (
              <g key={k}>
                <path d={`M ${-L} ${y} Q 0 ${y - 7} ${L} ${y}`} fill="none" stroke="#fff" strokeWidth={9} strokeLinecap="round" pathLength={1} strokeDasharray="1" style={{ ...a("nn-slash", 1300, k * 90 + 90), filter: "drop-shadow(0 0 6px #ff2040)" }} />
                <path d={`M ${-L} ${y} Q 0 ${y - 7} ${L} ${y}`} fill="none" stroke="#ff2040" strokeWidth={4} strokeLinecap="round" pathLength={1} strokeDasharray="1" style={a("nn-slash", 1300, k * 90 + 90)} />
              </g>
            );
          })}
        </g>
        <text y={S * 0.62} textAnchor="middle" className="nn-pixel" fontSize={16} fill="#ff2040" stroke="#000" strokeWidth={5} paintOrder="stroke" style={a("nn-gene-pop", 1700, 380)}>
          SLAYER!
        </text>
      </g>
    </g>
  );
}

/**
 * An Item equipped (owner, 2026-12-06: "add an animation for equipping an item"): its face drops from above onto its
 * bearer, spinning, shrinks into the card with a flash and a ring of sparks, and EQUIPPED! pops up. A Companion joins,
 * a Hex curses (in purple), a packed Item is stowed.
 */
function Equip({ target, cardId, role }: { target: string; cardId: string; role?: string }) {
  const at = useStoodAt(target, "live");
  if (!at) return null;
  const p = centre(at);
  const c = role === "hex" ? "#c86bff" : role === "companion" ? "#8bd448" : "#ffe14d";
  const word = role === "hex" ? "HEXED!" : role === "companion" ? "COMPANION!" : role === "packed" ? "PACKED!" : "EQUIPPED!";
  const w = Math.max(44, Math.min(90, at.width * 0.75));
  const img = faceImage(CARD_BY_ID[cardId]);
  const a = (n: string, ms: number, d = 0, ease = "ease-out"): CSSProperties => ({ animation: `${n} ${ms}ms ${ease} ${d}ms both`, transformBox: "fill-box", transformOrigin: "center" });
  return (
    <g transform={`translate(${p.x} ${p.y})`}>
      <image href={img} x={-w / 2} y={-w * 0.7} width={w} height={w * 1.4} style={a("nn-equip-drop", 900, 0, "cubic-bezier(.3,.1,.6,1)")} />
      <circle r={w * 0.55} fill={c} opacity={0.6} style={a("nn-flash-dot", 500, 820)} />
      <circle r={w * 0.6} fill="none" stroke={c} strokeWidth={4} style={a("nn-ring", 700, 820)} />
      {Array.from({ length: 8 }, (_, k) => {
        const ang = (k / 8) * Math.PI * 2;
        return <rect key={k} x={-3} y={-3} width={6} height={6} fill={c} style={{ ...a("nn-spark", 700, 830), ["--sx" as string]: `${Math.cos(ang) * w * 0.9}px`, ["--sy" as string]: `${Math.sin(ang) * w * 0.9}px` }} />;
      })}
      <text y={-at.height * 0.42} textAnchor="middle" className="nn-pixel" fontSize={13} fill={c} stroke="#000" strokeWidth={5} paintOrder="stroke" style={a("nn-gene-pop", 1500, 850)}>
        {word}
      </text>
    </g>
  );
}

const STAT_NAME: Record<string, string> = { power: "POWER", hearts: "HEARTS", ap: "AP", move: "MOVE", utility: "UTILITY" };

/**
 * A stat raised or lowered (owner, 2026-12-06: "animations for stats and stat boosts"): a boost glows gold and rises
 * with sparkles, ▲ +1 POWER; a loss sinks in purple, ▼ −2 MOVE. Several on one card stack.
 */
function StatPop({ target, stat, delta, order }: { target: string; stat: string; delta: number; order: number }) {
  const at = useStoodAt(target, "live");
  if (!at) return null;
  const p = centre(at);
  const up = delta > 0;
  const c = up ? "#ffe14d" : "#c86bff";
  const a = (n: string, ms: number, d = 0, ease = "ease-out"): CSSProperties => ({ animation: `${n} ${ms}ms ${ease} ${d}ms both`, transformBox: "fill-box", transformOrigin: "center" });
  const d = 150 + order * 220;
  return (
    <g transform={`translate(${p.x} ${p.y})`}>
      {order === 0 && <rect x={-at.width / 2} y={-at.height / 2} width={at.width} height={at.height} rx={6} fill="none" stroke={c} strokeWidth={4} style={{ ...a("nn-aura", 1200, 0), filter: `drop-shadow(0 0 8px ${c})` }} />}
      {order === 0 &&
        Array.from({ length: 7 }, (_, k) => (
          <rect key={k} x={-at.width / 2 + ((k + 0.5) / 7) * at.width - 2} y={up ? at.height * 0.3 : -at.height * 0.4} width={4} height={4} fill={c} style={{ ...a(up ? "nn-rise" : "nn-sink", 1000, k * 70) }} />
        ))}
      <text y={-at.height * 0.15 + order * 18} textAnchor="middle" className="nn-pixel" fontSize={12} fill={c} stroke="#000" strokeWidth={5} paintOrder="stroke" style={a("nn-gene-pop", 1700, d)}>
        {up ? "▲ +" : "▼ −"}
        {Math.abs(delta)} {STAT_NAME[stat] ?? stat.toUpperCase()}
      </text>
    </g>
  );
}

/** A Level-Up: a pillar of light over the card, a flash, LEVEL n! */
function LevelUp({ target, level }: { target: string; level: number }) {
  const at = useStoodAt(target, "live");
  if (!at) return null;
  const p = centre(at);
  const a = (n: string, ms: number, d = 0, ease = "ease-out"): CSSProperties => ({ animation: `${n} ${ms}ms ${ease} ${d}ms both`, transformBox: "fill-box", transformOrigin: "bottom" });
  return (
    <g transform={`translate(${p.x} ${p.y})`}>
      <rect x={-at.width * 0.35} y={-at.height * 2} width={at.width * 0.7} height={at.height * 2.5} fill="url(#nn-pillar)" style={a("nn-pillar", 1300)} />
      <defs>
        <linearGradient id="nn-pillar" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="#fff6b0" stopOpacity={0} />
          <stop offset="70%" stopColor="#fff6b0" stopOpacity={0.75} />
          <stop offset="100%" stopColor="#ffe14d" stopOpacity={0.95} />
        </linearGradient>
      </defs>
      <text y={-at.height * 0.55} textAnchor="middle" className="nn-pixel" fontSize={15} fill="#fff6b0" stroke="#000" strokeWidth={5} paintOrder="stroke" style={{ ...a("nn-gene-pop", 1800, 200), transformOrigin: "center" }}>
        LEVEL {level}!
      </text>
    </g>
  );
}
