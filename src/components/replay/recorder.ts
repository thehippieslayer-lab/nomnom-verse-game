/**
 * A replay saved as a video to upload to YouTube (owner, 2026-12-07: "add an option to save replays as videos that can
 * be uploaded to youtube"). The browser's own screen recording takes the page (it asks once; in the desktop app the
 * window shares itself), each frame is cropped to the replay's view and drawn into a 1920×1080 picture, pixel art kept
 * sharp, with a title card before and the result after; the game's own sound (music and effects, from its mix, not the
 * speakers) goes with it. Saved as MP4 (H.264 and AAC, what YouTube likes best) where the browser can write it, else
 * WebM (VP9 and Opus), which YouTube takes as well.
 */
import { soundStream } from "@/components/game/table/audio";

export const VIDEO_W = 1920;
export const VIDEO_H = 1080;

/** The formats tried, best for YouTube first. */
const FORMATS: [string, string][] = [
  ["video/mp4;codecs=avc1.640028,mp4a.40.2", "mp4"],
  ["video/mp4;codecs=avc1,mp4a", "mp4"],
  ["video/mp4", "mp4"],
  ["video/webm;codecs=vp9,opus", "webm"],
  ["video/webm;codecs=vp8,opus", "webm"],
  ["video/webm", "webm"],
];

export function videoFormat(): { mime: string; ext: string } | null {
  if (typeof MediaRecorder === "undefined") return null;
  for (const [mime, ext] of FORMATS) if (MediaRecorder.isTypeSupported(mime)) return { mime, ext };
  return null;
}

/** Whether this browser can record a replay at all. */
export function canRecord(): boolean {
  return typeof navigator !== "undefined" && !!navigator.mediaDevices?.getDisplayMedia && !!videoFormat();
}

/** A card shown full-frame instead of the game: the title before, the result after. */
export type Card = { title: string; lines: string[] } | null;

export type Recording = {
  /** Show a card over the picture (null: the game). */
  card: (c: Card) => void;
  /** Stop and get the video. */
  stop: () => Promise<{ blob: Blob; ext: string }>;
  /** Called if the person stops sharing from the browser's own bar. */
  onEnded: (fn: () => void) => void;
};

/** Start recording the page, cropped to `view`. Throws if the person declines to share. */
export async function startRecording(view: HTMLElement): Promise<Recording> {
  const fmt = videoFormat();
  if (!fmt) throw new Error("This browser cannot record video.");
  const screen = await navigator.mediaDevices.getDisplayMedia({
    video: { frameRate: 30, cursor: "never", displaySurface: "browser" },
    audio: false,
    preferCurrentTab: true,
    selfBrowserSurface: "include",
    surfaceSwitching: "exclude",
  } as DisplayMediaStreamOptions);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.srcObject = screen;
  await video.play();
  await new Promise<void>((ok) => (video.videoWidth ? ok() : video.addEventListener("loadedmetadata", () => ok(), { once: true })));

  const canvas = document.createElement("canvas");
  canvas.width = VIDEO_W;
  canvas.height = VIDEO_H;
  const g = canvas.getContext("2d")!;
  let card: Card = null;

  const draw = () => {
    g.fillStyle = "#07060d";
    g.fillRect(0, 0, VIDEO_W, VIDEO_H);
    if (card) {
      drawCard(g, card);
      return;
    }
    // The captured frame is the page (or, in the desktop app, its window with the frame and menu above): the page sits
    // at the bottom, centred. Crop to the replay's view and fit it into 16:9, black around it.
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (!vw || !vh) return;
    const scale = vw / window.innerWidth;
    const ox = (vw - window.innerWidth * scale) / 2;
    const oy = vh - window.innerHeight * scale - ox;
    const r = view.getBoundingClientRect();
    const sx = ox + r.left * scale;
    const sy = oy + r.top * scale;
    const sw = r.width * scale;
    const sh = r.height * scale;
    const fit = Math.min(VIDEO_W / sw, VIDEO_H / sh);
    const dw = sw * fit;
    const dh = sh * fit;
    // Pixel art stays sharp when it is drawn larger.
    g.imageSmoothingEnabled = fit < 1;
    g.drawImage(video, sx, sy, sw, sh, (VIDEO_W - dw) / 2, (VIDEO_H - dh) / 2, dw, dh);
  };
  // A frame for each frame captured (or 30 a second where the browser cannot say when one comes).
  let live = true;
  const rvfc = (video as HTMLVideoElement & { requestVideoFrameCallback?: (cb: () => void) => number }).requestVideoFrameCallback?.bind(video);
  let timer: ReturnType<typeof setInterval> | null = null;
  if (rvfc) {
    const loop = () => {
      if (!live) return;
      draw();
      rvfc(loop);
    };
    rvfc(loop);
    // A still page sends few frames: the cards and the end still need drawing.
    timer = setInterval(() => live && card && draw(), 1000 / 30);
  } else timer = setInterval(() => live && draw(), 1000 / 30);
  draw();

  const out = canvas.captureStream(30);
  const sound = soundStream();
  for (const t of sound?.getAudioTracks() ?? []) out.addTrack(t);
  const rec = new MediaRecorder(out, { mimeType: fmt.mime, videoBitsPerSecond: 10_000_000, audioBitsPerSecond: 192_000 });
  const parts: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
  rec.start(1000);

  let ended: (() => void) | null = null;
  for (const t of screen.getVideoTracks()) t.addEventListener("ended", () => ended?.());

  return {
    card: (c) => {
      card = c;
      draw();
    },
    onEnded: (fn) => (ended = fn),
    stop: () =>
      new Promise((ok) => {
        rec.onstop = () => {
          live = false;
          if (timer) clearInterval(timer);
          for (const t of screen.getTracks()) t.stop();
          video.srcObject = null;
          ok({ blob: new Blob(parts, { type: fmt.mime.split(";")[0] }), ext: fmt.ext });
        };
        if (rec.state !== "inactive") rec.stop();
        else rec.onstop?.(new Event("stop"));
      }),
  };
}

/** A title or end card in the game's look: a neon title, lines under it, scanlines. */
function drawCard(g: CanvasRenderingContext2D, c: NonNullable<Card>) {
  const grad = g.createRadialGradient(VIDEO_W / 2, VIDEO_H / 2, 80, VIDEO_W / 2, VIDEO_H / 2, VIDEO_W * 0.7);
  grad.addColorStop(0, "#1b1338");
  grad.addColorStop(1, "#07060d");
  g.fillStyle = grad;
  g.fillRect(0, 0, VIDEO_W, VIDEO_H);
  g.textAlign = "center";
  g.textBaseline = "middle";
  const font = '"Press Start 2P", monospace';
  g.font = `64px ${font}`;
  g.lineWidth = 10;
  g.strokeStyle = "#000";
  g.strokeText(c.title, VIDEO_W / 2, VIDEO_H * 0.38);
  g.shadowColor = "#ff5a1f";
  g.shadowBlur = 24;
  g.fillStyle = "#f2c47a";
  g.fillText(c.title, VIDEO_W / 2, VIDEO_H * 0.38);
  g.shadowBlur = 0;
  g.font = `30px ${font}`;
  c.lines.forEach((l, k) => {
    g.fillStyle = k === 0 ? "#9fd0ff" : "#f4ead2";
    g.fillText(l, VIDEO_W / 2, VIDEO_H * 0.55 + k * 60);
  });
  g.fillStyle = "rgba(0,0,0,0.22)";
  for (let y = 0; y < VIDEO_H; y += 4) g.fillRect(0, y, VIDEO_W, 2);
}

/** Save a video to the person's computer. */
export function saveVideo(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
