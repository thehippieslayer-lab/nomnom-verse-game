// The sandbox's RULES ANSWER panel (owner, 2026-12-21): pick a legal action and read what the engine says happens, what
// it assumed, and the card lines, rulebook terms and owner rulings it rests on (src/engine/answer.ts).
import { answer, type Answer } from "@/engine/answer";
import type { TermRuling } from "@/data/terms";
import type { GameAction, GameState } from "@/engine/types";
import { useMemo } from "react";

const SURE: Record<Answer["confidence"], { label: string; tone: string }> = {
  high: { label: "HIGH", tone: "border-[#8bd448] text-[#8bd448]" },
  medium: { label: "MEDIUM", tone: "border-[#f2c47a] text-[#f2c47a]" },
  low: { label: "LOW", tone: "border-[#ff6b6b] text-[#ff6b6b]" },
};

function Heading({ children }: { children: string }) {
  return <h3 className="nn-pixel mb-1 mt-3 !text-[8px] text-[#f2c47a]">{children}</h3>;
}

function Rulings({ rulings }: { rulings: TermRuling[] }) {
  if (!rulings.length) return null;
  return (
    <ul className="ml-3 mt-1 list-disc pl-3 text-[#cfd6e6]">
      {rulings.map((r, k) => (
        <li key={k} className="mb-1">
          {r.asked && <span className="block text-muted">Asked: {r.asked}</span>}
          <span>
            Owner{r.date ? `, ${r.date}` : ""}: {r.text}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function RulesAnswer({ state, action }: { state: GameState; action: GameAction }) {
  const r = useMemo(() => answer(state, action), [state, action]);
  const sure = SURE[r.confidence];
  return (
    <div className="text-xs text-[#f4ead2]" aria-live="polite">
      <p className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{r.action}</span>
        <span className={`border-2 px-1 font-mono text-[10px] ${sure.tone}`}>CONFIDENCE {sure.label}</span>
      </p>
      <p className="mt-1 text-[#d7b56d]">{r.why}</p>

      {r.steps.length > 0 && (
        <>
          <Heading>WHAT HAPPENS</Heading>
          <ol className="ml-6 list-decimal text-[#cfd6e6]">
            {r.steps.map((l, k) => (
              <li key={k}>{l}</li>
            ))}
          </ol>
        </>
      )}

      {r.decision && (
        <>
          <Heading>THEN A CHOICE</Heading>
          <p>
            {r.decision.who} decides: {r.decision.prompt}
          </p>
          <ul className="ml-4 list-disc text-[#cfd6e6]">
            {r.decision.options.map((o, k) => (
              <li key={k}>{o}</li>
            ))}
          </ul>
        </>
      )}

      <Heading>THE BOARD</Heading>
      <ul className="ml-4 list-disc text-[#cfd6e6]">
        {r.facts.map((f, k) => (
          <li key={k}>{f}</li>
        ))}
      </ul>

      {r.assumes.length > 0 && (
        <>
          <Heading>ASSUMED</Heading>
          <ul className="ml-4 list-disc text-[#cfd6e6]">
            {r.assumes.map((f, k) => (
              <li key={k}>{f}</li>
            ))}
          </ul>
        </>
      )}

      <Heading>RESTS ON</Heading>
      {r.basis.cards.map((c) => (
        <details key={c.cardId} className="mb-1">
          <summary className="cursor-pointer">
            {c.name}: {c.lines.length} printed line{c.lines.length === 1 ? "" : "s"}, {c.rulings.length} ruling{c.rulings.length === 1 ? "" : "s"}
          </summary>
          <ul className="ml-4 list-disc text-[#cfd6e6]">
            {c.lines.map((l, k) => (
              <li key={k}>{l}</li>
            ))}
          </ul>
          <Rulings rulings={c.rulings} />
        </details>
      ))}
      {r.basis.genes.map((g) => (
        <details key={g.gene} className="mb-1">
          <summary className="cursor-pointer">
            Gene {g.gene}: {g.rulings.length} ruling{g.rulings.length === 1 ? "" : "s"}
          </summary>
          <Rulings rulings={g.rulings} />
        </details>
      ))}
      {r.basis.terms.map((t) => (
        <details key={t.id} className="mb-1">
          <summary className="cursor-pointer">
            {t.name}
            {t.page ? ` (rulebook ${t.page})` : ""}: {t.rulings.length} ruling{t.rulings.length === 1 ? "" : "s"}
          </summary>
          <p className="ml-4 text-[#cfd6e6]">{t.text}</p>
          <Rulings rulings={t.rulings} />
        </details>
      ))}
      {r.basis.pages.length > 0 && <p className="mt-2 text-muted">Rulebook pages: {r.basis.pages.join(", ")}</p>}
    </div>
  );
}
