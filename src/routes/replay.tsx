import { preloadMatch } from "@/lib/preload";
import { Playmat } from "@/components/game/Playmat";
import { DungeonMap } from "@/components/replay/DungeonMap";
import { setMusic, unlockAudio } from "@/components/game/table/audio";
import { canExport, exportDesktop, startExport, type ExportProgress } from "@/components/replay/exporter";
import { stepSounds } from "@/components/replay/sounds";
import { END_CARD_MS, LEAD_MS, TITLE_MS, endHoldMs, replayStates, stepMs, videoName } from "@/components/replay/timeline";
import { canRecord, saveVideo, startRecording, type Recording } from "@/components/replay/recorder";
import { Button } from "@/components/ui/button";
import "@/components/game/table/retro.css";
import { RegionBackdrop } from "@/components/game/table/RegionBackdrop";
import { isMatchRecord, recentMatches, type MatchRecord } from "@/data/matches";
import { describeAction } from "@/engine/debug";
import type { GameAction, GameState } from "@/engine/types";
import { logFor } from "@/engine/view";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";

/** The card an action is about, for the map's camera. */
function actorOf(a: GameAction): string | undefined {
  return "instId" in a && typeof a.instId === "string" ? a.instId : undefined;
}

export const Route = createFileRoute("/replay")({
  component: Replay,
  // `latest`: open the match last kept on this device; `map`: watch it as a dungeon map (from the game over screen).
  validateSearch: (q: Record<string, unknown>): { latest?: number; map?: number } => ({
    ...(q.latest ? { latest: 1 } : {}),
    ...(q.map ? { map: 1 } : {}),
  }),
});

/**
 * P2: a saved match, step by step. The kernel is deterministic: applying the saved actions to the saved start rebuilds
 * every moment exactly. If an action no longer applies (the rules changed, or a bug), the replay says where.
 */
function Replay() {
  const [recent, setRecent] = useState<MatchRecord[]>([]);
  const [rec, setRec] = useState<MatchRecord | null>(null);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const search = Route.useSearch();
  // The dungeon map (owner, 2026-12-06), or the table as it was.
  const [map, setMap] = useState(true);
  // Slowed so the moves and the text can be followed (owner, 2026-12-08: "the animations play so fast and the text goes by so
  // fast it's hard to keep up"): the old Normal is now Fast.
  const [speed, setSpeed] = useState(1400);
  useEffect(() => {
    const all = recentMatches();
    setRecent(all);
    if (search.latest && all[0]) {
      setRec(all[0]);
      setStep(0);
      setPlaying(true);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // The match's music while it plays, from the first touch of the page.
  useEffect(() => {
    if (!rec) return;
    setMusic("match");
    const go = () => unlockAudio();
    window.addEventListener("pointerdown", go);
    window.addEventListener("keydown", go);
    return () => {
      window.removeEventListener("pointerdown", go);
      window.removeEventListener("keydown", go);
      setMusic(null);
    };
  }, [rec]);

  // Every state of the match, from the start; it stops at the first action that does not apply.
  const states = useMemo(() => {
    if (!rec) return [] as GameState[];
    const { states: out, failed } = replayStates(rec.start, rec.actions);
    // This match's pictures first (lib/preload.ts), so the map draws them from memory.
    preloadMatch(rec.start);
    if (failed) setTimeout(() => setProblem(`Action ${failed.index + 1} (${JSON.stringify(rec.actions[failed.index])}) does not replay: ${failed.message}`));
    return out;
  }, [rec]);

  useEffect(() => {
    if (!playing) return;
    if (step >= states.length - 1) {
      setPlaying(false);
      return;
    }
    // On the map a step with a fight in it holds longer (owner, 2026-12-06: battle and stat animations): timeline.ts.
    const t = setTimeout(() => setStep((n) => n + 1), stepMs(states, step, speed, map));
    return () => clearTimeout(t);
  }, [playing, step, states.length, map, speed]); // eslint-disable-line react-hooks/exhaustive-deps -- advance is keyed off states.length; listing states would restart the timer when the array is replaced with the same length

  // Each step played forward is heard: the card's own sound, the hits, the KOs (as at the table).
  const lastStep = useRef(0);
  useEffect(() => {
    const was = lastStep.current;
    lastStep.current = step;
    if (!rec || step !== was + 1) return;
    stepSounds(rec.actions, states, step);
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps

  // Saving the replay as a video (owner, 2026-12-07: "add an option to save replays as videos that can be uploaded to
  // youtube"): from the first step to the last, a title card before and the result after, then the file is saved.
  const viewRef = useRef<HTMLDivElement>(null);
  const recRef = useRef<Recording | null>(null);
  const [recording, setRecording] = useState<number | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const wait = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
  const players = rec ? `${rec.start.players[0]!.name} vs ${rec.start.players[1]!.name}` : "";
  async function record() {
    if (!rec || !viewRef.current || recRef.current) return;
    setProblem(null);
    setSaved(null);
    unlockAudio();
    let r: Recording;
    try {
      r = await startRecording(viewRef.current);
    } catch (e) {
      setProblem(`The recording did not start${(e as Error)?.name === "NotAllowedError" ? ": sharing this tab was declined" : `: ${(e as Error)?.message ?? e}`}. Choose this tab when the browser asks.`);
      return;
    }
    recRef.current = r;
    r.onEnded(() => void finish(false));
    setRecording(Date.now());
    setPlaying(false);
    setStep(0);
    lastStep.current = 0;
    r.card({ title: "NOMNOM VERSE", lines: [players, rec.title, rec.savedAt.slice(0, 10)] });
    await wait(TITLE_MS);
    if (recRef.current !== r) return;
    r.card(null);
    await wait(LEAD_MS);
    setPlaying(true);
  }
  async function finish(withEnd: boolean) {
    const r = recRef.current;
    if (!r || !rec) return;
    recRef.current = null;
    setPlaying(false);
    const last = states[states.length - 1];
    if (withEnd && last) {
      const won = last.winner !== null ? `${last.players[last.winner]!.name} wins!` : "The end";
      r.card({ title: won.toUpperCase(), lines: [players, `${last.turn} turns`, "Made with NomNom Verse"] });
      await wait(END_CARD_MS);
    }
    const { blob, ext } = await r.stop();
    setRecording(null);
    const name = videoName(rec.title, players, rec.savedAt, ext);
    saveVideo(blob, name);
    setSaved(`${name} (${(blob.size / 1e6).toFixed(1)} MB) saved. To put it on YouTube: youtube.com, Create, Upload video, and pick the file.`);
  }
  // The match played to its end while recording: let the last blow land, then the end card and the file.
  useEffect(() => {
    if (recording === null || !recRef.current || step < states.length - 1) return;
    const t = setTimeout(() => void finish(true), endHoldMs(speed));
    return () => clearTimeout(t);
  }, [recording, step, states.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // A video made in the background by the desktop app (owner, 2026-12-07: "the recording is a bad way to get video file
  // of the match"): no screen recording, nothing to keep in front; it can be left running while you play.
  const [exporting, setExporting] = useState<ExportProgress | null>(null);
  const [asking, setAsking] = useState(false);
  const starting = useRef(false);
  useEffect(() => {
    const d = exportDesktop();
    if (!d?.onExportProgress) return;
    void d.exportStatus?.().then((p) => p && setExporting(p));
    return d.onExportProgress((p) => setExporting(p));
  }, []);
  useEffect(() => {
    if (!exporting) return;
    starting.current = false;
    setAsking(false);
  }, [exporting]);
  const busyPhase = !!exporting && ["starting", "sound", "video", "finishing"].includes(exporting.phase);
  const busyExport = asking || starting.current || busyPhase;
  async function exportVideo() {
    if (!rec || starting.current || asking || busyPhase) return;
    starting.current = true;
    setAsking(true);
    setProblem(null);
    try {
      const r = await startExport(rec, videoName(rec.title, players, rec.savedAt, "x").replace(/\.x$/, ""), speed);
      if (r?.error) setProblem(r.error);
      if (!r?.path) {
        starting.current = false;
        setAsking(false);
      }
    } catch (e) {
      setProblem(`The video could not be started: ${(e as Error)?.message ?? e}`);
      starting.current = false;
      setAsking(false);
    }
  }

  function open(r: MatchRecord) {
    setProblem(null);
    setRec(r);
    setStep(0);
  }
  async function openFile(f: File | undefined) {
    if (!f) return;
    try {
      const r = JSON.parse(await f.text());
      if (isMatchRecord(r)) open(r);
      else setProblem("That file is not a saved NomNom match.");
    } catch {
      setProblem("That file could not be read.");
    }
  }

  const s = states[step];
  const did = rec && step > 0 ? describeAction(states[step - 1]!, rec.actions[step - 1]!) : null;
  return (
    <div className="nn-retro flex h-dvh flex-col overflow-clip">
      <RegionBackdrop region="mountain" />
      <header className="nn-layer flex flex-wrap items-center gap-3 border-b-[3px] border-[#3a4a86] bg-[#0f1730]/90 px-3 py-2">
        <p className="nn-chrome text-[14px] leading-none">REPLAY</p>
        <label className="nn-btn cursor-pointer" data-variant="ghost">
          Open a match file
          <input type="file" accept="application/json,.json" className="hidden" onChange={(e) => openFile(e.target.files?.[0])} />
        </label>
        {recent.length > 0 && (
          <select aria-label="Open a match saved on this device" className="border-2 border-[#3a4a86] bg-[#0f1730] px-2 py-1 text-sm" value="" onChange={(e) => e.target.value && open(recent[Number(e.target.value)]!)}>
            <option value="">Saved on this device…</option>
            {recent.map((r, k) => (
              <option key={k} value={k}>
                {r.title} ({r.savedAt.slice(0, 16).replace("T", " ")})
              </option>
            ))}
          </select>
        )}
        <nav className="nn-pixel ml-auto flex gap-3 !text-[9px] text-[#f2c47a]">
          <Link to="/play">PLAY</Link>
          <Link to="/decks">DECKS</Link>
        </nav>
      </header>
      <div className="nn-layer flex min-h-0 flex-1 flex-col gap-2 p-2">
        {problem && <p className="nn-panel p-2 text-sm text-[#ffb08a]">{problem}</p>}
        {!rec && <p className="nn-panel p-4 text-sm">Open a saved match (Save on the table keeps one here and gives you its file). It plays back exactly, step by step.</p>}
        {rec && s && (
          <>
            <div className="nn-panel flex flex-wrap items-center gap-2 p-2">
              <Button variant="ghost" onClick={() => setStep(0)}>
                ⏮
              </Button>
              <Button variant="ghost" onClick={() => setStep((n) => Math.max(0, n - 1))}>
                ◀
              </Button>
              <Button onClick={() => setPlaying((v) => !v)}>{playing ? "Pause" : "Play"}</Button>
              <Button variant="ghost" onClick={() => setStep((n) => Math.min(states.length - 1, n + 1))}>
                ▶
              </Button>
              <Button variant="ghost" onClick={() => setStep(states.length - 1)}>
                ⏭
              </Button>
              <input type="range" min={0} max={states.length - 1} value={step} onChange={(e) => setStep(Number(e.target.value))} className="min-w-40 flex-1 accent-[#8bd448]" aria-label="Step" />
              <span className="tabular-nums text-sm">
                {step}/{states.length - 1}
              </span>
              <div className="flex gap-1" role="radiogroup" aria-label="How to watch">
                {([
                  [true, "MAP"],
                  [false, "TABLE"],
                ] as const).map(([v, label]) => (
                  <button key={label} type="button" role="radio" aria-checked={map === v} onClick={() => setMap(v)} className={`nn-btn !px-2 !py-1 !text-[9px] ${map === v ? "!bg-[#8bd448] !text-[#06120d]" : ""}`}>
                    {label}
                  </button>
                ))}
              </div>
              {canExport() ? (
                busyPhase ? (
                  <Button onClick={() => void exportDesktop()?.cancelExport?.()} className="!bg-[#c8102e]" title="Stop making the video (nothing is saved)">
                    ■ Cancel video
                  </Button>
                ) : (
                  <Button variant="ghost" disabled={busyExport} onClick={() => void exportVideo()} title="Make a video of the whole match (MP4 or WebM) in the background, to upload to YouTube. You can keep playing while it works.">
                    ⬇ Export video
                  </Button>
                )
              ) : recording === null ? (
                canRecord() && (
                  <Button variant="ghost" onClick={() => void record()} title="Play the whole match from the start and save it as a video (MP4 or WebM) to upload to YouTube">
                    ● Record video
                  </Button>
                )
              ) : (
                <Button onClick={() => void finish(false)} className="!bg-[#c8102e]" title="Stop now and save what is recorded">
                  ■ Stop · REC <RecClock since={recording} />
                </Button>
              )}
              {map && (
                <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))} className="border-2 border-[#3a4a86] bg-[#0f1730] px-1 py-1 text-xs" aria-label="Speed">
                  <option value={2200}>Slow</option>
                  <option value={1400}>Normal</option>
                  <option value={700}>Fast</option>
                </select>
              )}
            </div>
            <p className="text-sm">
              <span className="text-muted">
                Turn {s.turn} · {s.phase.replace("_", " ")} ·{" "}
              </span>
              {did ?? "The start."}
              {s.winner !== null && <b className="ml-2 text-[#8bd448]">{s.players[s.winner]!.name} wins.</b>}
            </p>
            {saved && <p className="nn-panel p-2 text-sm text-[#8bd448]">{saved}</p>}
            {exporting && <ExportStatus p={exporting} />}
            {recording !== null && <p className="text-xs text-[#ffb08a]">Recording: keep this tab in front until it ends (the browser records what it shows).</p>}
            {/* While recording, the view is shaped 16:9, as the video is, so the match fills the picture. */}
            <div
              ref={viewRef}
              className={recording !== null ? "mx-auto flex min-h-0 flex-none flex-col" : "flex min-h-0 flex-1 flex-col"}
              style={recording !== null ? { aspectRatio: "16 / 9", width: "min(100%, calc((100dvh - 190px) * 16 / 9))" } : undefined}
            >
            {map && (
              // Edge to edge (owner, 2026-12-08: "extend the map to the edges of the screen"): out past the page's padding.
              <div className={`flex min-h-[320px] flex-1 ${recording === null ? "-mx-2 -mb-2" : ""}`}>
                <DungeonMap state={s} prev={step > 0 ? states[step - 1]! : null} did={did} speed={speed} actor={step > 0 ? actorOf(rec.actions[step - 1]!) : undefined} />
              </div>
            )}
            <div className={`grid min-h-0 flex-1 grid-cols-1 gap-2 lg:grid-cols-[minmax(0,1fr)_320px] ${map ? "hidden" : ""}`}>
              <div className="flex min-h-0 items-start justify-center overflow-auto">
                <div className="flex flex-col gap-1" style={{ width: "min(100%, calc((100dvh - 230px) * 0.901))" }}>
                  <Playmat state={s} owner={1} flipped onInspect={() => undefined} />
                  <Playmat state={s} owner={0} flipped={false} onInspect={() => undefined} />
                </div>
              </div>
              <ul className="nn-panel min-h-0 overflow-auto p-2 text-xs">
                {logFor(s, null)
                  .slice(-60)
                  .reverse()
                  .map((l, k) => (
                    <li key={k} className="border-b border-white/5 py-0.5">
                      {l}
                    </li>
                  ))}
              </ul>
            </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/** The recording's running time. Its own once-a-second update, so the replay page (and its map) is not drawn again
 *  every second while recording. */
function RecClock({ since }: { since: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const s = Math.max(0, Math.floor((now - since) / 1000));
  return (
    <>
      {Math.floor(s / 60)}:{String(s % 60).padStart(2, "0")}
    </>
  );
}

/** How the background video is doing: a bar while it works, where it went when it is done. */
function ExportStatus({ p }: { p: ExportProgress }) {
  const pct = p.total ? Math.min(100, Math.round(((p.done ?? 0) / p.total) * 100)) : 0;
  const label =
    p.phase === "starting" ? "Starting the video…" : p.phase === "sound" ? "Making the sound…" : p.phase === "video" ? `Making the video… ${pct}%` : p.phase === "finishing" ? "Finishing the file…" : p.phase === "done" ? "Video saved:" : p.phase === "canceled" ? "The video was cancelled." : `The video failed: ${p.error ?? "unknown error"}`;
  const working = ["starting", "sound", "video", "finishing"].includes(p.phase);
  const eta = working && p.phase === "video" && p.seconds && p.done ? Math.round((p.seconds / p.done) * ((p.total ?? 0) - p.done)) : null;
  return (
    <div className="nn-panel flex flex-wrap items-center gap-2 p-2 text-sm" role="status">
      <span className={p.phase === "error" ? "text-[#ffb08a]" : p.phase === "done" ? "text-[#8bd448]" : ""}>{label}</span>
      {working && (
        <span className="h-2 w-40 overflow-hidden rounded bg-white/10" aria-hidden>
          <span className="block h-full bg-[#8bd448]" style={{ width: `${pct}%` }} />
        </span>
      )}
      {eta !== null && <span className="text-xs text-muted">about {Math.ceil(eta / 60)} min left · keep playing if you like</span>}
      {p.phase === "done" && (
        <>
          <span className="break-all text-xs">{p.path}</span>
          <button type="button" className="nn-btn !px-2 !py-1 !text-[9px]" onClick={() => void exportDesktop()?.showExport?.()}>
            Show in folder
          </button>
          <span className="text-xs text-muted">To put it on YouTube: youtube.com, Create, Upload video, and pick the file.</span>
        </>
      )}
      {p.encoder && <span className="text-xs text-muted">({p.encoder})</span>}
    </div>
  );
}
