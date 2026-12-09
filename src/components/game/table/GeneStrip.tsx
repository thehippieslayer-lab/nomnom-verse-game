/**
 * Reminders along the edge of the playmat: what each Genetic does. By default the genes of the cards in play; "All"
 * shows the fourteen. The genes of the card under the pointer (or selected) light up.
 */
import { geneIcon } from "@/components/game/icons";
import { GENE_RULES } from "@/data/geneRules";
import { useState } from "react";

export function GeneStrip({ inPlay, lit }: { inPlay: Set<string>; lit: Set<string> }) {
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState(true);
  const list = GENE_RULES.filter((g) => all || inPlay.has(g.id));
  return (
    <div className="nn-panel flex max-h-full w-[min(230px,30vw)] flex-col p-1" aria-label="Genetics">
      <div className="flex items-center justify-between gap-1 px-2 pt-1.5">
        <button type="button" className="nn-neon-cyan text-xs font-semibold uppercase tracking-wide" onClick={() => setOpen((v) => !v)}>
          Genetics {open ? "▾" : "▸"}
        </button>
        {open && (
          <span className="flex gap-1 text-[10px]">
            <button type="button" onClick={() => setAll(false)} className={`rounded px-1 ${!all ? "bg-amber-300 text-black" : "text-muted"}`}>
              In play
            </button>
            <button type="button" onClick={() => setAll(true)} className={`rounded px-1 ${all ? "bg-amber-300 text-black" : "text-muted"}`}>
              All
            </button>
          </span>
        )}
      </div>
      {open && (
        <ul className="min-h-0 flex-1 overflow-auto p-1.5">
          {list.map((g) => {
            const url = geneIcon(g.id);
            const on = lit.has(g.id);
            return (
              <li key={g.id} className={`mb-1 flex gap-1.5 rounded-[8px] p-1 text-[11px] leading-snug transition-colors ${on ? "bg-amber-300/20 ring-1 ring-amber-300" : ""}`}>
                {url ? <img src={url} alt="" className="mt-[1px] h-5 w-5 shrink-0 rounded-full bg-white/90 p-[1px]" draggable={false} /> : null}
                <span>
                  <b className="font-semibold">{g.name}</b>
                  <span className="block text-muted">{g.text}</span>
                </span>
              </li>
            );
          })}
          {list.length === 0 && <li className="p-1 text-[11px] text-muted">No card in play has a Genetic.</li>}
        </ul>
      )}
    </div>
  );
}
