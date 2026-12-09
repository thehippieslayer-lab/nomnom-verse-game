/**
 * Everything you have, at once (playtester, 2026-12-08: "it's hard for me to focus/learn the game unless i can see it
 * all at once ... some kind of overlay that shows two strips/rows of all your cards laid out like being able to see all
 * your skills in overwatch"). Held open with Tab, or opened from the CARDS button: the top row is what you have in play
 * (your Party, Nomsters, Boss and Relics, each with what it carries and its hearts left), the bottom row your hand. Each
 * card is drawn as large as two rows allow; a click reads it up close.
 */
import { CARD_BY_ID, cardImage } from "@/data/cards";
import type { Inst } from "@/engine/types";

type Props = { inPlay: Inst[]; hand: string[]; heartsOf: (i: Inst) => number; onRead: (cardId: string) => void; onClose: () => void };

const ORDER: Record<string, number> = { boss: 0, party: 1, nomster: 2, relic: 3 };

function Face({ cardId, label, onRead }: { cardId: string; label?: string; onRead: (id: string) => void }) {
  const c = CARD_BY_ID[cardId];
  if (!c) return null;
  return (
    <button type="button" onClick={() => onRead(cardId)} className="nn-allcard group flex h-full shrink-0 flex-col items-center gap-1" title={`Read ${c.label ?? c.name} up close`}>
      <img src={cardImage(c, "md")} alt={c.label ?? c.name} className="h-[calc(100%-22px)] w-auto rounded-[10px] shadow-xl ring-2 ring-transparent transition group-hover:ring-[#f3973a]" draggable={false} />
      <span className="max-w-full truncate text-[13px] text-[#f4ead2]">{label ?? c.label ?? c.name}</span>
    </button>
  );
}

export function AllCards({ inPlay, hand, heartsOf, onRead, onClose }: Props) {
  const play = [...inPlay].sort((a, b) => (ORDER[a.loc] ?? 9) - (ORDER[b.loc] ?? 9) || a.slot - b.slot);
  return (
    <div role="dialog" aria-label="All your cards" className="fixed inset-0 z-50 flex flex-col gap-3 bg-[#05070f]/95 p-4" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="flex items-center gap-3">
        <p className="nn-pixel !text-[12px] text-[#f3973a]">ALL YOUR CARDS</p>
        <p className="text-[13px] text-[#c9c2dd]">Hold Tab to peek, or click a card to read it. Esc or Tab closes.</p>
        <button type="button" onClick={onClose} className="nn-btn ml-auto !px-3 !py-1 !text-[10px]">
          CLOSE
        </button>
      </div>
      {[
        { title: `IN PLAY · ${play.length}`, items: play.flatMap((i) => [{ id: i.cardId, key: i.id, label: `${CARD_BY_ID[i.cardId]?.label ?? CARD_BY_ID[i.cardId]?.name ?? ""} · ♥${heartsOf(i)}` }, ...i.gear.map((g) => ({ id: g.cardId, key: g.id, label: `↳ ${CARD_BY_ID[g.cardId]?.name ?? ""}` }))]) },
        { title: `HAND · ${hand.length}`, items: hand.map((id, k) => ({ id, key: `${id}#${k}`, label: undefined as string | undefined })) },
      ].map((row) => (
        <section key={row.title} className="flex min-h-0 flex-1 flex-col gap-1">
          <p className="nn-pixel !text-[10px] text-[#f2c47a]">{row.title}</p>
          <div className="flex min-h-0 flex-1 gap-3 overflow-x-auto pb-1">
            {row.items.length ? row.items.map((x) => <Face key={x.key} cardId={x.id} label={x.label} onRead={onRead} />) : <p className="self-center text-[14px] text-[#c9c2dd]">None.</p>}
          </div>
        </section>
      ))}
    </div>
  );
}
