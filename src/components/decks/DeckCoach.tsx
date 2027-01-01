// The deck builder's COACH (owner, 2026-12-21): what the deck holds, the owner's advice that applies to it, the coach's
// own readings (marked), and cards it could add. The work is in src/engine/coach.ts.
import { coach, type CoachSource } from "@/engine/coach";
import type { Deck } from "@/data/deckbook";
import { Button } from "@/components/ui/button";
import { useMemo } from "react";

function Source({ s }: { s: CoachSource }) {
  const text = s.kind === "rule" ? (/^p\d\d$/.test(s.ref) ? `rulebook ${s.ref}` : s.ref) : s.kind === "owner" ? `owner, ${s.ref}` : "the coach's reading, not ruled on";
  return <span className={`ml-1 text-[11px] ${s.kind === "reading" ? "text-[#f2c47a]" : "text-muted"}`}>({text})</span>;
}

export function DeckCoach({ deck, onAdd, onLook, canAdd }: { deck: Pick<Deck, "cards" | "sectors" | "boss" | "style">; onAdd: (id: string) => void; onLook: (id: string) => void; canAdd: boolean }) {
  const c = useMemo(() => coach(deck), [deck]);
  return (
    <div className="flex flex-col gap-3 text-sm">
      <section aria-label="Facts">
        <h3 className="nn-pixel !text-[9px] text-[#f2c47a]">FACTS</h3>
        <p className="text-[11px] text-muted">Counted from the cards and the rulebook. No win rates: nothing here is guessed.</p>
        {c.facts.map((f) => (
          <div key={f.title} className="mt-2">
            <p className="text-[11px] uppercase text-muted">{f.title}</p>
            <ul className="ml-4 list-disc">
              {f.lines.map((l, k) => (
                <li key={k}>
                  {l.text}
                  <Source s={l.source} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <section aria-label="Advice">
        <h3 className="nn-pixel !text-[9px] text-[#f2c47a]">ADVICE</h3>
        <p className="text-[11px] text-muted">The owner's advice where the deck holds the cards it speaks of, then the coach's readings.</p>
        <ul className="ml-4 mt-1 list-disc">
          {c.advice.map((l, k) => (
            <li key={k} className="mb-1">
              {l.text}
              <Source s={l.source} />
            </li>
          ))}
        </ul>
      </section>

      <section aria-label="Cards it could add">
        <h3 className="nn-pixel !text-[9px] text-[#f2c47a]">CARDS IT COULD ADD</h3>
        {c.suggestions.length ? (
          <ul className="mt-1 flex flex-col gap-1">
            {c.suggestions.map((s) => (
              <li key={s.cardId} className="flex items-center gap-2">
                <button type="button" onClick={() => onLook(s.cardId)} className="min-w-0 flex-1 truncate text-left underline decoration-dotted">
                  {s.name}
                </button>
                <span className="min-w-0 flex-[2] text-[11px] text-muted">
                  {s.why} Room for {s.room} more.
                </span>
                {canAdd && (
                  <Button variant="ghost" onClick={() => onAdd(s.cardId)} aria-label={`Add ${s.name}`}>
                    Add
                  </Button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-[11px] text-muted">None: the coach finds no gap to fill. Only cards the deck may still take are ever suggested.</p>
        )}
      </section>
    </div>
  );
}
