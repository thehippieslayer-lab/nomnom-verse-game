import { describeAction, snapshot } from "@/engine/debug";
import { Kernel } from "@/engine/kernel";
import type { GameAction, GameState } from "@/engine/types";
import { useState } from "react";

export function DebugConsole({
  state,
  history,
  onApply,
  onAi,
}: {
  state: GameState;
  history: GameAction[];
  onApply: (a: GameAction) => boolean;
  onAi: () => void;
}) {
  const [line, setLine] = useState("");
  const [note, setNote] = useState("");
  const legal = Kernel.legal(state);

  function run(raw: string) {
    const text = raw.trim();
    if (!text) return;
    if (text === "ai") {
      onAi();
      setNote("rival");
      return;
    }
    if (text === "history") {
      setNote(JSON.stringify(history));
      return;
    }
    if (text.startsWith("{")) {
      let action: GameAction;
      try {
        action = JSON.parse(text) as GameAction;
      } catch {
        setNote("not json");
        return;
      }
      setNote(onApply(action) ? describeAction(state, action) : "rejected");
      return;
    }
    const n = Number(text);
    if (!Number.isInteger(n) || n < 0 || n >= legal.length) {
      setNote("use a legal number, ai, history, or a JSON action");
      return;
    }
    const action = legal[n]!;
    setNote(onApply(action) ? describeAction(state, action) : "rejected");
  }

  return (
    <section className="border-t border-line bg-[#16140f] text-[#e7e1d1]">
      <div className="flex items-baseline justify-between px-4 pt-3">
        <p className="font-mono text-xs uppercase tracking-widest text-[#a39880]">Engine</p>
        <p className="font-mono text-xs text-[#a39880]">{Kernel.hash(state)}</p>
      </div>
      <pre className="max-h-56 overflow-auto px-4 py-2 font-mono text-[12px] leading-5 whitespace-pre-wrap">{snapshot(state)}</pre>
      <ol className="max-h-48 overflow-auto px-4 pb-2 font-mono text-[12px] leading-5">
        {legal.map((a, i) => (
          <li key={i}>
            <button type="button" className="text-left hover:text-white" onClick={() => run(String(i))}>
              {i}  {describeAction(state, a)}
            </button>
          </li>
        ))}
        {legal.length === 0 && <li className="text-[#a39880]">no legal actions</li>}
      </ol>
      <form
        className="flex items-center gap-2 border-t border-[#2a261c] px-4 py-2"
        onSubmit={(e) => {
          e.preventDefault();
          run(line);
          setLine("");
        }}
      >
        <span className="font-mono text-[#a39880]">{">"}</span>
        <input
          value={line}
          onChange={(e) => setLine(e.target.value)}
          placeholder="number, ai, history, or JSON"
          className="min-w-0 flex-1 bg-transparent font-mono text-sm outline-none"
          spellCheck={false}
          autoCapitalize="off"
        />
      </form>
      {note && <p className="px-4 pb-3 font-mono text-[12px] text-[#d7b56d] break-all">{note}</p>}
    </section>
  );
}
