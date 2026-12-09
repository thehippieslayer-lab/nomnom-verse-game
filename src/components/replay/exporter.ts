/**
 * A replay saved as a video without recording the screen (owner, 2026-12-07: "the recording is a bad way to get video
 * file of the match. How can you turn the replay recording into a video that runs in the background without having to
 * do screen recording?"). The desktop app opens the replay in a hidden window of its own (electron/export.cjs), and
 * that window's page (routes/export.tsx) plays it on a clock of its own: frame by frame it shows the moment, the app
 * hands back the picture, and it is encoded on the spot (WebCodecs, through Mediabunny, into MP4 or WebM). The sound is
 * the same mix rendered offline. A slow computer makes the export take longer; it never drops a frame, and the game in
 * the main window keeps playing (the hidden window runs at a lower priority).
 */
import { audioSettings, beginOfflineSound, offlineSoundContext, queueOfflineMusic, setAudio, setMusic, setSoundTimer } from "@/components/game/table/audio";
import type { MatchRecord } from "@/data/matches";
import type { GameState } from "@/engine/types";
import { chooseFormat, type Format } from "./format";
import { stepSounds } from "./sounds";
import type { Timeline } from "./timeline";

export type { Format };

export const VIDEO_W = 1920;
export const VIDEO_H = 1080;
export const FPS = 30;
/** YouTube's own advice for 1080p at 30 fps (SDR). */
export const VIDEO_BITRATE = 8_000_000;
export const AUDIO_BITRATE = 192_000;

export type ExportJob = { record: string; speed: number; width: number; height: number; fps: number; ext: "mp4" | "webm"; sound: { music: number; sfx: number } };
export type ExportProgress = {
  phase: "starting" | "sound" | "video" | "finishing" | "done" | "error" | "canceled";
  done?: number;
  total?: number;
  path?: string;
  error?: string;
  encoder?: string;
  seconds?: number;
};
type Grab = { width: number; height: number; data: Uint8Array };
export type ExportDesktop = {
  exportVideo?: (o: { record: string; name: string; ext: "mp4" | "webm"; speed: number; sound: { music: number; sfx: number } }) => Promise<{ path?: string; canceled?: boolean; error?: string }>;
  cancelExport?: () => Promise<void>;
  exportStatus?: () => Promise<ExportProgress | null>;
  onExportProgress?: (fn: (p: ExportProgress) => void) => () => void;
  showExport?: () => Promise<void>;
  exportJob?: () => Promise<ExportJob | null>;
  exportGrab?: () => Promise<Grab>;
  exportWrite?: (position: number, data: Uint8Array) => Promise<void>;
  exportProgress?: (p: ExportProgress) => void;
  exportFinish?: (r: { ok: boolean; error?: string; encoder?: string }) => Promise<void>;
};
export const exportDesktop = (): ExportDesktop | undefined => (typeof window === "undefined" ? undefined : (window as unknown as { nnDesktop?: ExportDesktop }).nnDesktop);

/** Whether this is the desktop app with the background export. */
export const canExport = () => !!exportDesktop()?.exportVideo;

/** The best format this app's browser can write: MP4 only with H.264 and AAC (what YouTube likes best); otherwise WebM (VP9 or VP8, and Opus). */
export async function pickFormat(width = VIDEO_W, height = VIDEO_H): Promise<Format | null> {
  const { canEncodeAudio, canEncodeVideo } = await import("mediabunny");
  const v = (c: "avc" | "vp9" | "vp8") => canEncodeVideo(c, { width, height, bitrate: VIDEO_BITRATE });
  const a = (c: "aac" | "opus") => canEncodeAudio(c, { numberOfChannels: 2, sampleRate: 48000, bitrate: AUDIO_BITRATE });
  return chooseFormat(
    { avc: await v("avc"), vp9: await v("vp9"), vp8: await v("vp8") },
    { aac: await a("aac"), opus: await a("opus") },
  );
}

/** Start an export from the replay page: the app asks where to save it, then works in the background. */
export async function startExport(rec: MatchRecord, name: string, speed: number) {
  const d = exportDesktop();
  if (!d?.exportVideo) throw new Error("Only the desktop app can export a video.");
  const fmt = await pickFormat();
  if (!fmt) throw new Error("This app cannot encode a video: it needs H.264 and AAC for an MP4, or VP9/VP8 (and Opus) for a WebM.");
  return d.exportVideo({ record: JSON.stringify(rec), name: `${name}.${fmt.ext}`, ext: fmt.ext, speed, sound: audioSettings() });
}

/**
 * The match's whole sound for the video, offline: the music from the start, each step's sounds at the moment that step
 * comes up. The effects' own short delays (a card's lines spaced out) wait on the video's clock instead of the wall's.
 */
export async function renderSound(rec: MatchRecord, states: GameState[], tl: Timeline, sound: { music: number; sfx: number }, onPiece?: (seconds: number) => void): Promise<AudioBuffer | null> {
  if (sound.music <= 0 && sound.sfx <= 0) return null;
  setAudio(sound);
  const end = tl.total / 1000;
  let now = 0;
  const due: { at: number; fn: () => void }[] = [];
  setSoundTimer((fn, ms) => due.push({ at: now + ms / 1000, fn }));
  const runTo = (to: number) => {
    for (;;) {
      due.sort((a, b) => a.at - b.at);
      const d = due[0];
      if (!d || d.at > to) break;
      due.shift();
      now = d.at;
      d.fn();
    }
    now = to;
  };
  // Rendered a piece at a time while it is queued: a sound only exists in the context from about a second before it
  // plays, as in the game, so each piece renders as fast as live play would need (all of a match's notes queued at
  // once made every step of the rendering walk through all of them).
  const PIECE = 2;
  try {
    setMusic("match");
    beginOfflineSound(end + 0.5, () => now);
    const o = offlineSoundContext()!;
    let next = 1;
    const queueTo = (to: number) => {
      while (next < tl.starts.length && tl.starts[next]! / 1000 <= to) {
        runTo(tl.starts[next]! / 1000);
        queueOfflineMusic();
        stepSounds(rec.actions, states, next);
        next++;
      }
      runTo(to);
      queueOfflineMusic();
    };
    let at = 0;
    for (let t = 0; t < at + PIECE && t < end; t += 0.25) queueTo(Math.min(end, t + 0.25));
    let rendered: Promise<AudioBuffer> | null = null;
    while (at + PIECE < end) {
      const stop = at + PIECE;
      const reached = o.suspend(stop);
      if (rendered) void o.resume();
      else rendered = o.startRendering();
      await reached;
      at = stop;
      onPiece?.(at);
      for (let t = at; t < at + PIECE && t < end; t += 0.25) queueTo(Math.min(end, t + 0.25));
      if (at + PIECE >= end) {
        // The music fades out with the last frame.
        now = Math.max(at, end - 0.15);
        setMusic(null);
      }
    }
    if (!rendered) {
      now = Math.max(0, end - 0.15);
      setMusic(null);
      return await o.startRendering();
    }
    void o.resume();
    return await rendered;
  } finally {
    setSoundTimer(null);
  }
}

/** `seconds` of `buf` from `from`, as its own buffer (the encoder takes the sound a second at a time, with the frames). */
export function slice(buf: AudioBuffer, from: number, seconds: number): AudioBuffer | null {
  const a = Math.floor(from * buf.sampleRate);
  const b = Math.min(buf.length, Math.floor((from + seconds) * buf.sampleRate));
  if (b <= a) return null;
  const out = new AudioBuffer({ length: b - a, numberOfChannels: buf.numberOfChannels, sampleRate: buf.sampleRate });
  for (let c = 0; c < buf.numberOfChannels; c++) out.copyToChannel(buf.getChannelData(c).subarray(a, b), c);
  return out;
}

/**
 * Every animation on the page (the map's CSS ones) put on the video's clock: each is paused and set to how long it has
 * been since it first came up, in video time.
 */
export function animationsAt(t: number, born: WeakMap<Animation, number>) {
  for (const a of document.getAnimations()) {
    if (!born.has(a)) born.set(a, t);
    if (a.playState !== "paused") a.pause();
    a.currentTime = t - born.get(a)!;
  }
}

/** Every picture the page shows, loaded and decoded, so no frame catches one half-drawn. */
export async function picturesReady(seen: Set<string>) {
  const hrefs = [...document.querySelectorAll("image")].map((i) => i.getAttribute("href") ?? "").filter((h) => h && !seen.has(h));
  await Promise.all(
    hrefs.map(async (h) => {
      seen.add(h);
      const img = new Image();
      img.src = h;
      try {
        await img.decode();
      } catch {
        /* a missing picture is drawn as nothing, as on the page */
      }
    }),
  );
}

/** Two frames: the change is laid out and painted. */
export const painted = () => new Promise<void>((ok) => requestAnimationFrame(() => requestAnimationFrame(() => ok())));
