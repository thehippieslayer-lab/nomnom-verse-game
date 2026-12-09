import { DungeonMap } from "@/components/replay/DungeonMap";
import { ReplayClock } from "@/components/replay/clock";
import { AUDIO_BITRATE, VIDEO_BITRATE, animationsAt, exportDesktop, painted, picturesReady, renderSound, slice, type ExportJob } from "@/components/replay/exporter";
import { replayStates, shotAt, videoTimeline, type Shot } from "@/components/replay/timeline";
import "@/components/game/table/retro.css";
import { isMatchRecord, type MatchRecord } from "@/data/matches";
import { describeAction } from "@/engine/debug";
import type { GameAction, GameState } from "@/engine/types";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { flushSync } from "react-dom";

export const Route = createFileRoute("/export")({ component: ExportPage });

const actorOf = (a: GameAction | undefined) => (a && "instId" in a && typeof a.instId === "string" ? a.instId : undefined);

/**
 * The page the desktop app opens in a hidden window to make a replay's video (components/replay/exporter.ts): the match
 * at 1280×720 (drawn at 1920×1080), a title card before and the result after, played frame by frame on its own clock.
 * Opened anywhere else it only says what it is.
 */
function ExportPage() {
  const [data, setData] = useState<{ rec: MatchRecord; states: GameState[]; speed: number } | null>(null);
  const [shot, setShot] = useState<Shot>({ kind: "title" });
  const [clock, setClock] = useState(0);
  const [note, setNote] = useState("This page makes a replay's video for the desktop app (Replay, Export video).");

  useEffect(() => {
    const d = exportDesktop();
    if (!d?.exportJob) return;
    // The whole frame is the video's: nothing of the page's own background at its edges.
    document.documentElement.style.background = document.body.style.background = "#07060d";
    let stop = false;
    void (async () => {
      try {
        const job = await d.exportJob!();
        if (!job) return;
        await run(job, (x) => !stop && flushSync(() => x()), (s, t) => {
          setShot(s);
          setClock(t);
        }, setData);
      } catch (e) {
        setNote(String((e as Error)?.message ?? e));
        await d.exportFinish?.({ ok: false, error: String((e as Error)?.message ?? e) });
      }
    })();
    return () => {
      stop = true;
    };
  }, []);

  const step = shot.kind === "step" ? shot.step : 0;
  const map = useMemo(() => {
    if (!data) return null;
    const s = data.states[step]!;
    const prev = step > 0 ? data.states[step - 1]! : null;
    const did = step > 0 ? describeAction(prev!, data.rec.actions[step - 1]!) : null;
    return <DungeonMap state={s} prev={prev} did={did} speed={data.speed} actor={actorOf(data.rec.actions[step - 1])} />;
  }, [data, step]);

  if (!data) return <p className="p-4 text-sm">{note}</p>;
  const last = data.states[data.states.length - 1]!;
  const players = `${data.rec.start.players[0]!.name} vs ${data.rec.start.players[1]!.name}`;
  return (
    <div className="nn-retro flex h-dvh w-dvw flex-col overflow-hidden bg-[#07060d] p-2">
      {shot.kind === "step" ? (
        <ReplayClock.Provider value={clock}>{map}</ReplayClock.Provider>
      ) : shot.kind === "title" ? (
        <Card title="NOMNOM VERSE" lines={[players, data.rec.title, data.rec.savedAt.slice(0, 10)]} />
      ) : (
        <Card title={(last.winner !== null ? `${last.players[last.winner]!.name} wins!` : "The end").toUpperCase()} lines={[players, `${last.turn} turns`, "Made with NomNom Verse"]} />
      )}
    </div>
  );
}

/** A title or result card in the game's look: a neon title, lines under it, scanlines. */
function Card({ title, lines }: { title: string; lines: string[] }) {
  return (
    <div className="relative flex h-full w-full flex-col items-center justify-center gap-6 font-['Press_Start_2P',monospace]" style={{ background: "radial-gradient(circle, #1b1338 0%, #07060d 70%)" }}>
      <p className="text-[43px] text-[#f2c47a]" style={{ textShadow: "0 0 16px #ff5a1f, 3px 3px 0 #000, -3px -3px 0 #000, 3px -3px 0 #000, -3px 3px 0 #000" }}>
        {title}
      </p>
      {lines.map((l, k) => (
        <p key={k} className={`text-[20px] ${k === 0 ? "text-[#9fd0ff]" : "text-[#f4ead2]"}`}>
          {l}
        </p>
      ))}
      <div className="pointer-events-none absolute inset-0" style={{ background: "repeating-linear-gradient(0deg, rgba(0,0,0,0.22) 0 2px, transparent 2px 4px)" }} aria-hidden />
    </div>
  );
}

/** The export itself: the sound first (offline), then every frame in order, each encoded as it is taken. */
async function run(job: ExportJob, sync: (fn: () => void) => void, show: (s: Shot, t: number) => void, setData: (d: { rec: MatchRecord; states: GameState[]; speed: number }) => void) {
  const d = exportDesktop()!;
  const rec = JSON.parse(job.record) as unknown;
  if (!isMatchRecord(rec)) throw new Error("That is not a saved NomNom match.");
  const { states } = replayStates(rec.start, rec.actions);
  const tl = videoTimeline(states, job.speed);
  const frames = Math.ceil((tl.total / 1000) * job.fps);
  const started = performance.now();
  sync(() => setData({ rec, states, speed: job.speed }));
  await document.fonts.ready;

  d.exportProgress?.({ phase: "sound", done: 0, total: frames });
  const { Output, Mp4OutputFormat, WebMOutputFormat, StreamTarget, VideoSampleSource, AudioBufferSource, VideoSample, canEncodeVideo, canEncodeAudio } = await import("mediabunny");
  const videoCodec = job.ext === "mp4" ? "avc" : (await canEncodeVideo("vp9", { width: job.width, height: job.height, bitrate: VIDEO_BITRATE })) ? "vp9" : "vp8";
  // MP4 is H.264 + AAC only: if AAC is missing, refuse rather than mux Opus into an MP4.
  const audioCodec = job.ext === "mp4" ? "aac" : "opus";
  if (job.ext === "mp4" && !(await canEncodeAudio("aac", { numberOfChannels: 2, sampleRate: 48000, bitrate: AUDIO_BITRATE }))) {
    throw new Error("This app cannot encode AAC, so it will not write an MP4. Try again and a WebM will be offered if the app can make one.");
  }
  const canSound = await canEncodeAudio(audioCodec, { numberOfChannels: 2, sampleRate: 48000, bitrate: AUDIO_BITRATE });
  const sound = canSound ? await renderSound(rec, states, tl, job.sound, (sec) => d.exportProgress?.({ phase: "sound", done: Math.round(sec * job.fps), total: frames })) : null;
  const hardware = await canEncodeVideo(videoCodec, { width: job.width, height: job.height, bitrate: VIDEO_BITRATE, hardwareAcceleration: "prefer-hardware" });
  const encoder = `${videoCodec}${hardware ? " (hardware)" : " (software)"}${sound ? ` + ${audioCodec}` : ", no sound"}`;

  let writing = Promise.resolve();
  const target = new StreamTarget(
    new WritableStream({
      write: (c) => {
        writing = d.exportWrite!(c.position, c.data);
        return writing;
      },
    }),
    { chunked: true, chunkSize: 4 * 2 ** 20 },
  );
  const output = new Output({ format: job.ext === "mp4" ? new Mp4OutputFormat({ fastStart: false }) : new WebMOutputFormat(), target });
  const video = new VideoSampleSource({ codec: videoCodec, bitrate: VIDEO_BITRATE, keyFrameInterval: 2, latencyMode: "quality", hardwareAcceleration: hardware ? "prefer-hardware" : "no-preference" });
  output.addVideoTrack(video, { frameRate: job.fps });
  const audio = sound ? new AudioBufferSource({ codec: audioCodec, bitrate: AUDIO_BITRATE }) : null;
  if (audio) output.addAudioTrack(audio);
  await output.start();

  const born = new WeakMap<Animation, number>();
  const pictures = new Set<string>();
  let soundAt = 0;
  for (let f = 0; f < frames; f++) {
    const t = (f * 1000) / job.fps;
    sync(() => show(shotAt(tl, t), t));
    await picturesReady(pictures);
    animationsAt(t, born);
    await painted();
    const g = await d.exportGrab!();
    const sample = new VideoSample(g.data, { format: "BGRA", codedWidth: g.width, codedHeight: g.height, timestamp: f / job.fps, duration: 1 / job.fps });
    await video.add(sample);
    sample.close();
    // The sound goes in alongside, a second at a time, a second ahead of the frames.
    while (audio && sound && soundAt < Math.min(sound.duration, (f + 1) / job.fps + 1)) {
      const part = slice(sound, soundAt, 1);
      soundAt += 1;
      if (part) await audio.add(part);
    }
    if (f % 15 === 0) d.exportProgress?.({ phase: "video", done: f, total: frames, encoder, seconds: (performance.now() - started) / 1000 });
  }
  d.exportProgress?.({ phase: "finishing", done: frames, total: frames, encoder });
  await output.finalize();
  await writing;
  await d.exportFinish!({ ok: true, encoder });
}
