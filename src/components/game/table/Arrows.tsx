/**
 * Arrows over the table. While a target is being chosen, one runs from the selected card to the target under the
 * cursor (red for an Attack, gold otherwise). When an Attack is declared, a red arrow runs from the attacker to its
 * target for a moment. Positions come from the `data-key` each tappable place carries.
 */
/* eslint-disable react-refresh/only-export-components -- placeOf is used by the table and attack layer to find a card on screen */
import { useEffect, useState } from "react";

type Pt = { x: number; y: number };

function centre(el: Element): Pt {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

/** Where a key sits on screen. A card in play prefers its marker on the Dungeon (where it stands). */
export function placeOf(key: string, prefer: "marker" | "card" = "marker"): Element | null {
  const all = [...document.querySelectorAll(`[data-key="${CSS.escape(key)}"]`)];
  return all.find((e) => e.getAttribute("data-kind") === prefer) ?? all[0] ?? null;
}

function Arrow({ from, to, colour, dashed }: { from: Pt; to: Pt; colour: string; dashed?: boolean }) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  // A gentle bow, so arrows along one line stay apart.
  const mx = from.x + dx / 2 - dy * 0.15;
  const my = from.y + dy / 2 + dx * 0.15;
  const id = `head-${colour.replace(/[^a-z0-9]/gi, "")}`;
  return (
    <g>
      <defs>
        <marker id={id} viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" fill={colour} />
        </marker>
      </defs>
      <path d={`M${from.x},${from.y} Q${mx},${my} ${to.x},${to.y}`} fill="none" stroke="black" strokeOpacity={0.55} strokeWidth={7} strokeLinecap="round" />
      <path
        d={`M${from.x},${from.y} Q${mx},${my} ${to.x},${to.y}`}
        fill="none"
        stroke={colour}
        strokeWidth={4}
        strokeLinecap="round"
        strokeDasharray={dashed ? "10 8" : undefined}
        markerEnd={`url(#${id})`}
      />
      <circle cx={from.x} cy={from.y} r={6} fill={colour} stroke="black" strokeWidth={2} />
    </g>
  );
}

export function Arrows({
  source,
  verbOf,
  attacks,
  fixedTarget,
}: {
  /** The selected card's element, where the arrow starts. */
  source: Element | null;
  /** The verb an arrow onto a target stands for ("Attack", "Move"). */
  verbOf: (key: string) => string | undefined;
  /** Attacks to flash: attacker and target instance ids. */
  attacks: { key: number; by: string; target: string }[];
  /** A play shown without a pointer (an AI's): the arrow goes to this key, not to the pointer. */
  fixedTarget?: string | null;
}) {
  // No pointer is tracked (owner, 2026-12-09): the arrow runs to the chosen target only (the keyboard or controller
  // cursor, or an AI's), and is drawn again only when the view resizes or scrolls.
  const [, redraw] = useState(0);
  useEffect(() => {
    const again = () => redraw((n) => n + 1);
    window.addEventListener("resize", again);
    window.addEventListener("scroll", again, true);
    return () => {
      window.removeEventListener("resize", again);
      window.removeEventListener("scroll", again, true);
    };
  }, []);

  let aim: { to: Pt; colour: string; dashed: boolean } | null = null;
  // A play shown on its own (an AI's, about to land): the arrow runs straight to its one target.
  // A target is chosen at its slot card (owner, 2026-12-10), so the arrow ends there.
  const fixed = fixedTarget ? placeOf(fixedTarget, "card") ?? placeOf(fixedTarget, "marker") : null;
  if (source && source.isConnected && fixed) {
    aim = { to: centre(fixed), colour: verbOf(fixedTarget!) === "Attack" ? "#f87171" : "#fcd34d", dashed: false };
  }

  const flashes = attacks
    .map((a) => {
      // Card to card (slot to slot): two markers in one Sector sit too close for an arrow to read.
      const f = placeOf(`inst:${a.by}`, "card");
      const t = placeOf(`inst:${a.target}`, "card");
      return f && t ? { key: a.key, from: centre(f), to: centre(t) } : null;
    })
    .filter((x): x is { key: number; from: Pt; to: Pt } => x !== null);

  if (!aim && !flashes.length) return null;
  return (
    <svg className="pointer-events-none fixed inset-0 z-[25] h-full w-full" aria-hidden>
      {aim && <Arrow from={centre(source!)} to={aim.to} colour={aim.colour} dashed={aim.dashed} />}
      {flashes.map((f) => (
        <g key={f.key} className="animate-pulse">
          <Arrow from={f.from} to={f.to} colour="#ef4444" />
        </g>
      ))}
    </svg>
  );
}
