/**
 * The card pop-up: tap any card and it opens beside it. A picture large enough to read the card, its live numbers
 * (hearts left of its maximum, AP left, Power, Move, Utility, level), its Genetics explained, the Items it carries,
 * and its state. It is for reading: a card's actions are in the table's action menu (keyboard and controller, 2026-12-09).
 */
import { geneIcon } from "@/components/game/icons";
import { GENE_RULE } from "@/data/geneRules";
import { CARD_BY_ID, card, cardImage } from "@/data/cards";
import { faceOf } from "@/data/faces";
import { FaceText } from "@/components/game/FaceText";
import { heartsLeft } from "@/engine/engine";
import { explain, genes, stat, type Part } from "@/engine/stats";
import type { StatKey } from "@/engine/types";
import type { GameState, Inst } from "@/engine/types";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { CardFace } from "@/components/ui/CardFace";

const IMG = 250;
const INFO = 240;
const W = IMG + INFO + 24;

function Stat({ label, value, tone = "" }: { label: string; value: string | number; tone?: string }) {
  return (
    <span className="flex flex-col items-center rounded-[6px] bg-black/40 px-1 py-0.5">
      <span className={`text-sm font-bold tabular-nums ${tone}`}>{value}</span>
      <span className="nn-pixel !text-[9px] uppercase text-muted">{label}</span>
    </span>
  );
}

/**
 * T2: where a number comes from. "Power 5: printed 2, Dino Blood +2, Rain Master's Canopy +1." Shown for every number
 * that is not simply as printed; damage shows against hearts.
 */
function Sources({ state, inst }: { state: GameState; inst: Inst }) {
  const keys: [StatKey, string][] = [
    ["hearts", "Hearts"],
    ["ap", "AP"],
    ["power", "Power"],
    ["move", "Move"],
    ["utility", "Utility"],
  ];
  const fmt = (p: Part) => (p.source === "printed" ? `${p.amount} printed` : p.source === "X" ? `${p.amount} (X: cards of its name)` : `${p.source} ${p.amount > 0 ? "+" : ""}${p.amount}${p.min !== undefined ? ` (min ${p.min})` : ""}`);
  const rows = keys
    .filter(([k]) => k !== "utility" || inst.loc === "party")
    .map(([k, label]) => {
      const parts = explain(state, inst, k);
      const extra = parts.length > 1 || parts[0]?.source !== "printed";
      const text = parts.map(fmt).join(", ");
      if (k === "hearts" && inst.damage > 0) return `${label} ${stat(state, inst, "hearts")}: ${text}; ${inst.damage} damage taken`;
      return extra ? `${label} ${stat(state, inst, k)}: ${text}` : null;
    })
    .filter((r): r is string => !!r);
  if (!rows.length) return <p className="text-[10px] text-muted">Every number as printed.</p>;
  return (
    <ul className="rounded-[6px] bg-black/30 px-1.5 py-1 text-[10px] leading-snug text-muted" aria-label="Where the numbers come from">
      {rows.map((r) => (
        <li key={r}>{r}</li>
      ))}
    </ul>
  );
}

/**
 * A card in play, live: hearts left of its maximum, AP left, Power, Move, Utility and level; where each number that is
 * not as printed comes from; Resting, Stunned or Digging; its Genetics explained; the Items it carries. One piece for
 * the side panel and the pop-up (owner, 2026-12-09: card info and visibility).
 */
export function LiveInfo({ state, inst, cardId }: { state: GameState; inst?: Inst; cardId: string }) {
  const gs = inst ? genes(state, inst) : card(cardId).genetics;
  return (
    <>
        {inst && (inst.loc === "party" || inst.loc === "nomster" || inst.loc === "boss" || inst.loc === "relic") && (
          <div className="grid grid-cols-3 gap-1">
            <Stat label="Hearts" value={`${heartsLeft(state, inst)}/${stat(state, inst, "hearts")}`} tone="text-rose-300" />
            <Stat label="AP" value={`${inst.ap}/${stat(state, inst, "ap")}`} tone="text-amber-300" />
            <Stat label="Power" value={stat(state, inst, "power")} />
            <Stat label="Move" value={stat(state, inst, "move")} />
            {inst.loc === "party" && <Stat label="Utility" value={stat(state, inst, "utility")} />}
            {inst.level > 0 && <Stat label="Level" value={inst.level} tone="text-amber-200" />}
          </div>
        )}
        {inst && (inst.loc === "party" || inst.loc === "nomster" || inst.loc === "boss") && (
          <Sources state={state} inst={inst} />
        )}
        {inst && (inst.resting || inst.stunned || inst.digging) && (
          <p className="text-xs font-semibold uppercase tracking-wide text-amber-200">{[inst.resting && "Resting", inst.stunned && "Stunned", inst.digging && "Digging"].filter(Boolean).join(" · ")}</p>
        )}
        {gs.length > 0 && (
          <ul className="flex flex-col gap-1">
            {gs.map((g) => {
              const rule = GENE_RULE.get(g);
              const url = geneIcon(g);
              return (
                <li key={g} className="flex gap-1.5 text-[11px] leading-snug">
                  {url ? <img src={url} alt="" className="mt-[1px] h-4 w-4 shrink-0 rounded-full bg-white/90 p-[1px]" /> : null}
                  <span>
                    <b className="font-semibold">{rule?.name ?? g}:</b> <span className="text-muted">{rule?.text}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        {inst && inst.gear.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {inst.gear.map((g, k) => (
              <span key={k} className={`flex items-center gap-1 rounded-[6px] bg-black/40 px-1 py-0.5 text-[10px] ${g.role === "packed" ? "opacity-60" : ""}`} title={g.role}>
                {CARD_BY_ID[g.cardId]?.art ? <img src={cardImage(CARD_BY_ID[g.cardId], "art")} alt="" className="aspect-[5/7] w-5 rounded-[2px] object-cover" /> : null}
                {card(g.cardId).name}
                {g.role === "packed" ? " (packed)" : ""}
              </span>
            ))}
          </div>
        )}
    </>
  );
}

export function CardPopover({
  anchor,
  cardId,
  inst,
  state,
  onRead,
  onClose,
  extra,
}: {
  anchor: Element | null;
  cardId: string;
  /** The card in play it is, for live numbers. */
  inst?: Inst;
  state: GameState;
  onRead: () => void;
  onClose: () => void;
  /** More to read about it: its lore, its full art (the table's links). */
  extra?: ReactNode;
}) {
  const [, redraw] = useState(0);
  // Its real height once drawn, so it is placed wholly on screen.
  const box = useRef<HTMLDivElement>(null);
  const [measured, setMeasured] = useState<number | null>(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- measure after every paint; the body already guards setState
  useLayoutEffect(() => {
    const h = box.current?.offsetHeight ?? null;
    if (h && h !== measured) setMeasured(h);
  });
  useEffect(() => {
    const again = () => redraw((n) => n + 1);
    window.addEventListener("resize", again);
    window.addEventListener("scroll", again, true);
    return () => {
      window.removeEventListener("resize", again);
      window.removeEventListener("scroll", again, true);
    };
  }, []);
  const c = card(cardId);
  if (!anchor || !anchor.isConnected || c.virtual === "hidden") return null;
  const r = anchor.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  // T6: on a phone the pop-up is a sheet along the bottom of the screen, with a smaller picture.
  const narrow = vw < 700;
  const height = measured ?? IMG * 1.4 + 24;
  const clampX = (x: number) => Math.min(Math.max(8, x), vw - W - 8);
  const clampY = (y: number) => Math.min(Math.max(8, y), vh - height - 8);
  const mid = clampY(r.top + r.height / 2 - height / 2);
  // Places to try, best first: beside the card, above it (a card in hand), then the far edges of the screen.
  const tries: { left: number; top: number }[] = [
    { left: r.right + 12, top: mid },
    { left: r.left - W - 12, top: mid },
    { left: clampX(r.left + r.width / 2 - W / 2), top: clampY(r.top - height - 12) },
    { left: 8, top: mid },
    { left: vw - W - 8, top: mid },
    { left: 8, top: 8 },
    { left: vw - W - 8, top: 8 },
  ].filter((t) => t.left >= 8 && t.left + W <= vw - 8);
  // The card it belongs to stays visible.
  const blocked = [r];
  const covers = (t: { left: number; top: number }) =>
    blocked.filter((b) => b.left < t.left + W && b.right > t.left && b.top < t.top + height && b.bottom > t.top).length;
  const best = tries.reduce<{ left: number; top: number } | null>((acc, t) => (acc === null || covers(t) < covers(acc) ? t : acc), null) ?? { left: clampX(r.right + 12), top: mid };
  const { left, top } = best;

  const owner = inst ? state.players[inst.owner]!.name : null;

  return (
    <div
      className="nn-panel fixed z-[35] flex gap-3 p-4"
      style={narrow ? { left: 8, right: 8, bottom: 8, maxHeight: "72dvh" } : { left, top, width: W }}
      role="dialog"
      aria-label={`${c.name}: card`}
      data-popover
      ref={box}
    >
      <button type="button" onClick={onRead} title="Read the card's text" className="shrink-0">
        {CARD_BY_ID[cardId]?.art ? <CardFace card={CARD_BY_ID[cardId]!} className="shadow-lg lg:hidden" width={`${narrow ? Math.round(Math.min(170, (vw - 48) * 0.4)) : IMG}px`} /> : null}
      </button>
      <div className="flex max-h-[min(72dvh,560px)] min-w-0 flex-1 flex-col gap-1.5 overflow-y-auto pr-1" style={narrow ? undefined : { width: INFO }}>
        <div className="flex items-start gap-1">
          <div className="min-w-0 flex-1">
            <p className="nn-pixel nn-neon-acid !text-[11px] leading-snug">{(c.label ?? c.name).toUpperCase()}</p>
            <p className="text-[11px] text-muted">
              <span className="capitalize">{c.type}</span>
              {c.classLine ? ` · ${c.classLine}` : ""}
              {owner ? ` · ${owner}'s` : ""}
              {inst && ((inst.loc === "nomster" && c.type !== "nomster") || (inst.loc === "party" && c.type !== "champion")) ? ` · in the ${inst.loc === "party" ? "Party" : inst.loc === "nomster" ? "Nomster Lane" : inst.loc === "boss" ? "Boss slot" : "Sector"}` : ""}
            </p>
          </div>
          <button type="button" onClick={onClose} className="px-1 text-xl leading-none text-muted" aria-label="Close">
            ×
          </button>
        </div>
        <div className="flex flex-col gap-1">
          <button type="button" onClick={onRead} className="self-start text-[11px] text-muted underline">
            Read the card's text
          </button>
          {extra}
        </div>
        <LiveInfo state={state} inst={inst} cardId={cardId} />
        {/* T7: the printed text, with every rule term and gene tappable for its rule. */}
        {faceOf(cardId)?.text.length ? (
          <div className="rounded-[6px] bg-black/25 px-1.5 py-1 text-[12px] leading-snug [&_.text-sm]:text-[13px]">
            <FaceText cardId={cardId} flavor={false} />
          </div>
        ) : null}
        {faceOf(cardId)?.flavor && <p className="border-l-2 border-[#f3973a] pl-2 text-[11px] italic leading-snug text-[#f2c47a]">{faceOf(cardId)!.flavor}</p>}
      </div>
    </div>
  );
}
