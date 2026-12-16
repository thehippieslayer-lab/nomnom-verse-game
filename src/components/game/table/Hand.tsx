/** The human's hand, fanned along the bottom of the table: cards that can be played glow; a tap selects one. */
import { CARD_BY_ID, cardImage } from "@/data/cards";

export function Hand({
  cards,
  sources,
  selected,
  onKey,
  onInspect,
}: {
  cards: string[];
  sources: Set<string>;
  selected: string | null;
  onKey: (key: string) => void;
  onInspect: (cardId: string) => void;
}) {
  const n = cards.length;
  return (
    <div className="relative flex h-full items-end justify-center px-2" aria-label="Your hand">
      {cards.map((id, k) => {
        // A key that stays with the card while others come and go, so only a new card is dealt in.
        const copy = cards.slice(0, k).filter((x) => x === id).length;
        const c = CARD_BY_ID[id];
        if (!c) return null;
        const key = `hand:${id}`;
        const live = sources.has(key);
        const sel = selected === key;
        // A gentle fan: cards lean out from the middle and overlap more as the hand grows.
        const mid = (n - 1) / 2;
        const tilt = n > 1 ? ((k - mid) / Math.max(mid, 1)) * Math.min(10, n * 1.2) : 0;
        return (
          <button
            key={`${id}#${copy}`}
            type="button"
            title={c.label ?? c.name}
            data-key={key}
            data-kind="card"
            onClick={() => (live ? onKey(key) : onInspect(id))}
            style={{ transform: `rotate(${tilt}deg) translateY(${sel ? -28 : Math.abs(tilt) * 0.9}px)`, marginLeft: k ? `clamp(-46px, ${-(n - 6) * 4}px, 2px)` : 0, zIndex: sel ? 50 : k }}
            className={`group relative aspect-[5/7] w-[clamp(64px,9vw,118px)] shrink-0 origin-bottom animate-[nn-deal_0.4s_ease-out] rounded-[8px] shadow-xl transition-transform duration-150 hover:z-40 hover:!-translate-y-6 hover:scale-110 ${
              sel ? "ring-[3px] ring-sky-300" : live ? "ring-2 ring-emerald-400" : "brightness-[0.8]"
            }`}
          >
            {/* The illustration, the name and the cost; the whole face is in the sidebar (and the pop-up). */}
            <span className="flex h-full w-full flex-col overflow-hidden rounded-[8px] border-2 border-[#f3973a] bg-[#0f1730]">
              <img src={cardImage(c, "art")} alt={c.label ?? c.name} draggable={false} className="min-h-0 w-full flex-1 object-cover" />
              <span className="flex items-center gap-1 bg-[#0f1730] px-1 py-[3px]">
                {(c.callingCost ?? c.dp) != null && (
                  <span className={`flex h-[1.4em] min-w-[1.4em] shrink-0 items-center justify-center rounded-full font-['Press_Start_2P',monospace] text-[clamp(6px,0.6vw,8px)] text-black ${c.type === "nomster" ? "bg-[#ff6b6b]" : "bg-[#8bd448]"}`}>{c.callingCost ?? c.dp}</span>
                )}
                <span className="truncate text-left font-['Press_Start_2P',monospace] text-[clamp(5px,0.55vw,7px)] leading-tight text-[#f4ead2]">{c.label ?? c.name}</span>
              </span>
            </span>
          </button>
        );
      })}
      {n === 0 && <p className="pb-6 text-sm text-muted">No cards in hand.</p>}
    </div>
  );
}

/**
 * The hand as a list, for the column left of the board (owner, 2026-12-04: the board too small; the hand moved beside
 * it so the board can use the full height). One row a card: its illustration, cost, name and type. Playable cards
 * glow; the whole face is in the sidebar while the pointer is on one.
 */
export function HandList({
  cards,
  sources,
  selected,
  onKey,
  onInspect,
  row = false,
}: {
  cards: string[];
  sources: Set<string>;
  selected: string | null;
  onKey: (key: string) => void;
  onInspect: (cardId: string) => void;
  /** Along the bottom of the screen (the one-row board; owner, 2026-12-14: "move hand back to the bottom screen"):
   * each card's whole face, side by side. */
  row?: boolean;
}) {
  if (!cards.length) return <p className="p-2 text-sm text-muted">No cards in hand.</p>;
  if (row)
    return (
      <ul className="flex h-full items-stretch gap-2" aria-label="Your hand">
        {cards.map((id, k) => {
          const c = CARD_BY_ID[id];
          if (!c) return null;
          const key = `hand:${id}`;
          const live = sources.has(key);
          const sel = selected === key;
          return (
            <li key={`${id}#${k}`} className="h-full shrink-0">
              <button
                type="button"
                title={c.label ?? c.name}
                data-key={key}
                data-kind="card"
                onClick={() => (live ? onKey(key) : onInspect(id))}
                className={`relative block aspect-[5/7] h-full overflow-hidden rounded-[8px] border-2 transition-transform hover:-translate-y-1 ${
                  sel ? "border-sky-300 ring-2 ring-sky-300" : live ? "border-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.6)]" : "border-[#2b3a5e] opacity-85"
                }`}
              >
                <img src={cardImage(c, "md")} alt={c.label ?? c.name} draggable={false} className="absolute inset-0 h-full w-full object-cover" />
              </button>
            </li>
          );
        })}
      </ul>
    );
  return (
    <ul className="flex flex-col gap-1.5" aria-label="Your hand">
      {cards.map((id, k) => {
        const c = CARD_BY_ID[id];
        if (!c) return null;
        const key = `hand:${id}`;
        const live = sources.has(key);
        const sel = selected === key;
        const cost = c.callingCost ?? c.dp;
        return (
          <li key={`${id}#${k}`}>
            <button
              type="button"
              title={c.label ?? c.name}
              data-key={key}
              data-kind="card"
              onClick={() => (live ? onKey(key) : onInspect(id))}
              className={`flex w-full items-center gap-2 rounded-[6px] border-2 bg-[#0f1730]/90 p-1 text-left transition-colors ${
                sel ? "border-sky-300 bg-sky-300/15" : live ? "border-emerald-400 hover:bg-emerald-400/10" : "border-[#2b3a5e] opacity-80 hover:opacity-100"
              }`}
            >
              <img src={cardImage(c, "art")} alt="" draggable={false} className="h-12 w-[60px] shrink-0 rounded-[4px] object-cover" />
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 block text-[14px] font-semibold leading-tight text-[#f4ead2]">{c.label ?? c.name}</span>
                <span className="block truncate text-[12px] capitalize leading-tight text-muted">{c.type}</span>
              </span>
              {cost != null && (
                <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-['Press_Start_2P',monospace] text-[11px] text-black ${c.type === "nomster" ? "bg-[#ff6b6b]" : "bg-[#8bd448]"}`} title={c.type === "nomster" ? `${cost} DP` : `${cost} XP`}>
                  {cost}
                </span>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
