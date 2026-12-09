import "@/components/game/table/retro.css";
import { RegionBackdrop } from "@/components/game/table/RegionBackdrop";
import { STAGE_NAME } from "@/components/game/table/tutorial";
import type { TrainReply, TrainRequest } from "@/components/train/trainWorker";
import { Button } from "@/components/ui/button";
import { isMatchRecord } from "@/data/matches";
import { addTrainingGame, removeTrainingGame, saveWeights, stageOf, trainedWeights, trainingGames, type StoredGame } from "@/data/training";
import { DEFAULT_WEIGHTS, WEIGHT_NAMES, type Weights } from "@/engine/ai";
import type { RulesStage } from "@/engine/types";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";

export const Route = createFileRoute("/train")({ component: Train });

/**
 * Training the AI (owner, 2026-12-04: "I'll have to train the bot myself with gameplay info. Make a training routine in
 * the app to train the bot players with games"). Play the AI, and each finished match is kept; train the AI on those
 * games so it chooses what you chose; test the trained AI against the hand-set one; use it in every match at that
 * rules stage, or go back. The work runs in a worker (src/components/train/trainWorker.ts), the method is in
 * src/engine/train.ts.
 */
function Train() {
  const [live, setLive] = useState(false);
  const [stage, setStage] = useState<RulesStage>(1);
  const [games, setGames] = useState<StoredGame[]>([]);
  const [inUse, setInUse] = useState<Partial<Record<RulesStage, Weights>>>({});
  const [busy, setBusy] = useState<{ text: string; done: number; of: number } | null>(null);
  const [result, setResult] = useState<Extract<TrainReply, { kind: "trained" }> | null>(null);
  const [test, setTest] = useState<Extract<TrainReply, { kind: "tested" }> | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const worker = useRef<Worker | null>(null);
  useEffect(() => {
    setLive(true);
    setGames(trainingGames());
    setInUse(trainedWeights());
    return () => worker.current?.terminate();
  }, []);

  const mine = games.filter((g) => stageOf(g) === stage);
  const current = inUse[stage];
  const run = (req: TrainRequest) => {
    worker.current?.terminate();
    const w = new Worker(new URL("../components/train/trainWorker.ts", import.meta.url), { type: "module" });
    worker.current = w;
    setNote(null);
    setBusy({ text: "Starting…", done: 0, of: 1 });
    w.onmessage = (e: MessageEvent<TrainReply>) => {
      const m = e.data;
      if (m.kind === "progress") setBusy({ text: m.text, done: m.done, of: m.of });
      else {
        setBusy(null);
        w.terminate();
        if (m.kind === "trained") {
          setResult(m);
          setTest(null);
        }
        else if (m.kind === "tested") setTest(m);
        else setNote(m.text);
      }
    };
    w.postMessage(req);
  };
  const applyWeights = (w: Weights | null) => {
    saveWeights(stage, w);
    setInUse(trainedWeights());
    setNote(w ? `The AI now plays ${STAGE_NAME[stage]} by the trained weights.` : `The AI plays ${STAGE_NAME[stage]} by the hand-set weights again.`);
  };
  const addFile = async (f: File, seats: (0 | 1)[]) => {
    try {
      const r = JSON.parse(await f.text());
      if (isMatchRecord(r)) {
        setNote(addTrainingGame(r.start, r.actions, seats, r.title) ? `Added: ${r.title}.` : "That match is too short, or the browser would not keep it.");
      } else if (r && typeof r === "object" && "partyBase" in r) {
        applyWeights({ ...DEFAULT_WEIGHTS, ...r });
      } else setNote("That file is not a saved match or a weights file.");
    } catch {
      setNote("That file could not be read.");
    }
    setGames(trainingGames());
  };
  const download = (w: Weights) => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(w, null, 2)], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `nomnom-weights-${STAGE_NAME[stage].toLowerCase().replace(/ /g, "-")}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const [seatPick, setSeatPick] = useState<"0" | "1" | "both">("0");
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  const shown = result?.weights ?? current;

  return (
    <div className="nn-retro flex min-h-dvh flex-col">
      <RegionBackdrop region="tundra" />
      <header className="nn-layer flex items-center gap-3 border-b-[3px] border-[#f3973a] bg-[#0f1730]/90 px-3 py-2">
        <a href="/" className="nn-chrome text-[14px] leading-none">
          TRAIN
        </a>
        <p className="hidden text-sm text-muted sm:block">Teach the AI to play like you.</p>
        <nav className="nn-pixel ml-auto flex gap-3 !text-[8px] text-[#f2c47a]">
          <a href="/">TITLE</a>
          <a href="/play">PLAY</a>
        </nav>
      </header>
      <main className="nn-layer mx-auto flex w-full max-w-3xl flex-col gap-3 p-4">
        <section className="nn-panel p-4 text-sm leading-relaxed">
          <p className="nn-pixel nn-neon-acid !text-[11px]">HOW IT WORKS</p>
          <ol className="mt-2 list-decimal space-y-1 pl-5">
            <li>
              <b>Play the AI.</b> Every match against it is kept here when it ends (or when you press Save at the table). Your seat is the teacher.
            </li>
            <li>
              <b>Train.</b> At each choice you made, the AI plays out every move you could have made, and learns how to weigh the board so that it would have chosen what you chose.
            </li>
            <li>
              <b>Test, then use it.</b> Ten games, the trained AI against the hand-set one. Use the trained AI for every match at that stage, or go back to the hand-set one at any time.
            </li>
          </ol>
          <p className="mt-2 text-xs text-muted">Each rules stage learns on its own: Basics games teach the Basics AI. A few games teach a little; it keeps close to the hand-set AI until there is more to learn from.</p>
        </section>

        <div className="flex gap-1" role="radiogroup" aria-label="Rules stage">
          {([1, 2, 3] as RulesStage[]).map((r) => (
            <button
              key={r}
              type="button"
              role="radio"
              aria-checked={stage === r}
              onClick={() => (setStage(r), setResult(null), setTest(null))}
              className={`nn-pixel flex-1 border-2 px-1 py-2 !text-[9px] ${stage === r ? "border-[#5ee0ff] bg-[#5ee0ff] text-[#06120d]" : "border-[#f3973a] bg-[#17203a] text-[#f4ead2]"}`}
            >
              {STAGE_NAME[r].toUpperCase()}
              {live && inUse[r] ? " · TRAINED" : ""}
            </button>
          ))}
        </div>
        {live && <p className="text-xs text-muted">{current ? `The AI plays ${STAGE_NAME[stage]} by trained weights.` : `The AI plays ${STAGE_NAME[stage]} by the hand-set weights.`}</p>}

        <section className="nn-panel flex flex-col gap-2 p-4">
          <p className="nn-pixel nn-neon-acid !text-[11px]">GAMES TO LEARN FROM · {mine.length}</p>
          {mine.length === 0 ? (
            <p className="text-sm text-muted">
              None yet at {STAGE_NAME[stage]}. Play the AI at this stage (from the <a href="/" className="underline">title screen</a>) and finish the match, or add a saved match file below.
            </p>
          ) : (
            <ul className="flex flex-col gap-1 text-sm">
              {mine.map((g) => (
                <li key={g.savedAt} className="flex items-center gap-2 border-b border-[#2b3a5e] py-1">
                  <span className="flex-1">
                    {g.title} <span className="text-xs text-muted">· {g.actions.length} moves · teacher {g.seats.map((x) => (x === 0 ? "A" : "B")).join("+")} · {g.savedAt.slice(0, 10)}</span>
                  </span>
                  <button type="button" className="text-xs text-muted underline" onClick={() => (removeTrainingGame(g.savedAt), setGames(trainingGames()))}>
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span>Add a saved match file, teacher:</span>
            <select aria-label="Which seat in the match to learn from" value={seatPick} onChange={(e) => setSeatPick(e.target.value as "0" | "1" | "both")} className="border-2 border-[#f3973a] bg-[#17203a] px-1 py-0.5 text-[#f4ead2]">
              <option value="0">seat A</option>
              <option value="1">seat B</option>
              <option value="both">both seats</option>
            </select>
            <input type="file" aria-label="A saved match file to learn from" accept=".json,application/json" onChange={(e) => e.target.files?.[0] && addFile(e.target.files[0], seatPick === "both" ? [0, 1] : [Number(seatPick) as 0 | 1])} className="text-xs" />
          </div>
        </section>

        <section className="nn-panel flex flex-col gap-2 p-4">
          <p className="nn-pixel nn-neon-acid !text-[11px]">TRAIN</p>
          <Button disabled={!!busy || !mine.length} onClick={() => run({ kind: "train", stage, games: mine.map(({ start, actions, seats }) => ({ start, actions, seats })) })}>
            Train the {STAGE_NAME[stage]} AI on {mine.length} game{mine.length === 1 ? "" : "s"}
          </Button>
          {busy && (
            <div aria-live="polite">
              <p className="text-xs">{busy.text}</p>
              <div className="mt-1 h-2 w-full bg-[#17203a]">
                <div className="h-2 bg-[#8bd448]" style={{ width: `${Math.round((100 * busy.done) / Math.max(1, busy.of))}%` }} />
              </div>
            </div>
          )}
          {result && (
            <div className="text-sm">
              <p>
                Learned from <b>{result.decisions}</b> of your decisions. The AI would have chosen what you chose <b>{pct(result.before)}</b> of the time before, <b>{pct(result.after)}</b> after.
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <Button onClick={() => applyWeights(result.weights)}>Use it for {STAGE_NAME[stage]}</Button>
                <Button variant="ghost" disabled={!!busy} onClick={() => run({ kind: "test", stage, weights: result.weights, games: 10 })}>
                  Test it: 10 games against the hand-set AI
                </Button>
              </div>
            </div>
          )}
          {test && (
            <p className="text-sm">
              Test, {test.games} games: trained AI won <b>{test.trained}</b>, hand-set AI <b>{test.handSet}</b>
              {test.unfinished ? `, ${test.unfinished} unfinished` : ""}.
            </p>
          )}
          {note && <p className="text-xs text-[#f2c47a]">{note}</p>}
        </section>

        {shown && (
          <section className="nn-panel p-4">
            <p className="nn-pixel nn-neon-acid !text-[11px]">WHAT IT VALUES · {result ? "JUST TRAINED" : "IN USE"}</p>
            <table className="mt-2 w-full text-xs">
              <thead>
                <tr className="text-left text-muted">
                  <th className="py-1">On the board</th>
                  <th>Hand-set</th>
                  <th>Trained</th>
                  <th>Change</th>
                </tr>
              </thead>
              <tbody>
                {(Object.keys(DEFAULT_WEIGHTS) as (keyof Weights)[])
                  .map((k) => ({ k, a: DEFAULT_WEIGHTS[k], b: shown[k] }))
                  .sort((x, y) => Math.abs(y.b / y.a - 1) - Math.abs(x.b / x.a - 1))
                  .map(({ k, a, b }) => (
                    <tr key={k} className="border-t border-[#2b3a5e]">
                      <td className="py-1">{WEIGHT_NAMES[k]}</td>
                      <td>{a.toFixed(2)}</td>
                      <td>{b.toFixed(2)}</td>
                      <td className={b > a * 1.05 ? "text-[#8bd448]" : b < a * 0.95 ? "text-[#ff8aa8]" : "text-muted"}>{b === a ? "–" : `${b > a ? "+" : ""}${Math.round((b / a - 1) * 100)}%`}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button variant="ghost" onClick={() => download(shown)}>
                Save these weights as a file
              </Button>
              {current && (
                <Button variant="ghost" onClick={() => applyWeights(null)}>
                  Back to the hand-set AI
                </Button>
              )}
            </div>
            <p className="mt-2 text-xs text-muted">A weights file can be added above (as a match file is) to use it on another device, or sent to be built into the game.</p>
          </section>
        )}
      </main>
    </div>
  );
}
