// The sandbox's TABLE COMPANION (owner, 2026-12-21): set the board from a paper game, then ask what the AI would play
// for whoever decides now, and why. The work is in src/engine/companion.ts.
import { suggest, type Suggestion } from "@/engine/companion";
import type { Level } from "@/engine/ai";
import type { GameAction, GameState } from "@/engine/types";
import { useEffect, useState } from "react";

const LEVELS: { id: Level; label: string; note: string }[] = [
  { id: "easy", label: "Easy", note: "a new player's move" },
  { id: "normal", label: "Normal", note: "knows its cards, weighs every move" },
  { id: "hard", label: "Hard", note: "plays its best moves out to the next turn (about 2 s)" },
];

export function Companion({ state, onPlay, onAsk }: { state: GameState; onPlay: (a: GameAction) => void; onAsk: (a: GameAction) => void }) {
  const [level, setLevel] = useState<Level>("normal");
  const [g, setG] = useState<Suggestion | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  // A suggestion is for the board it was asked on: a changed board clears it.
  useEffect(() => setG(undefined), [state, level]);

  function ask() {
    setBusy(true);
    // Let the "thinking" line draw before Hard's search holds the page.
    setTimeout(() => {
      setG(suggest(state, level, 1500));
      setBusy(false);
    }, 20);
  }

  return (
    <div className="flex flex-col gap-2 text-xs text-[#f4ead2]">
      <p className="text-muted">Set this board from a paper game (place cards, damage, levels, XP, the hand), then ask what to play. The engine checks every move, so a suggestion is always legal; the AI reads only the deciding explorer's view.</p>
      <div className="flex flex-wrap items-center gap-1" role="radiogroup" aria-label="AI level">
        {LEVELS.map((l) => (
          <button
            key={l.id}
            type="button"
            role="radio"
            aria-checked={level === l.id}
            title={l.note}
            onClick={() => setLevel(l.id)}
            className={`min-h-7 border-2 px-2 py-0.5 ${level === l.id ? "border-[#06120d] bg-[#8bd448] text-[#06120d]" : "border-[#f3973a]/60 bg-[#0f1730] hover:border-[#f3973a]"}`}
          >
            {l.label}
          </button>
        ))}
        <button type="button" onClick={ask} disabled={busy} className="ml-auto min-h-7 border-2 border-[#8bd448] bg-[#17203a] px-3 py-0.5 hover:bg-[#8bd448] hover:text-[#06120d] disabled:opacity-50">
          {busy ? "Thinking…" : "Suggest a move"}
        </button>
      </div>
      <div aria-live="polite">
        {g === null && <p className="text-muted">Nobody can act: the game is over.</p>}
        {g && (
          <div className="border-t-2 border-[#f3973a]/40 pt-2">
            <p>
              <span className="text-muted">For {g.who} ({g.level}, {g.options} legal move{g.options === 1 ? "" : "s"}):</span>{" "}
              <span className="font-medium text-[#8bd448]">{g.did}</span>
            </p>
            {g.why.length > 0 && (
              <ul className="ml-4 mt-1 list-disc text-[#cfd6e6]">
                {g.why.map((w, k) => (
                  <li key={k}>{w}</li>
                ))}
              </ul>
            )}
            {g.next && <p className="mt-1 text-[#d7b56d]">Then: {g.next}</p>}
            {g.passed.length > 0 && (
              <>
                <p className="mt-2 text-muted">Passed over (how much lower it scored):</p>
                <ul className="ml-4 list-disc text-[#cfd6e6]">
                  {g.passed.map((p, k) => (
                    <li key={k}>
                      {p.did} <span className="text-muted">({p.by === 0 ? "a tie" : p.by >= 1000 ? "far lower" : `-${p.by}`})</span>
                    </li>
                  ))}
                </ul>
              </>
            )}
            <div className="mt-2 flex gap-1">
              <button type="button" onClick={() => onPlay(g.action)} className="min-h-7 border-2 border-[#f3973a]/60 bg-[#0f1730] px-2 hover:border-[#8bd448]">
                Play it
              </button>
              <button type="button" onClick={() => onAsk(g.action)} className="min-h-7 border-2 border-[#f3973a]/60 bg-[#0f1730] px-2 hover:border-[#8bd448]">
                Rules answer for it
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
