/** Which container and codecs this app can actually write (MP4 only with H.264 and AAC; otherwise WebM). */
export type Format = { ext: "mp4" | "webm"; video: "avc" | "vp9" | "vp8"; audio: "aac" | "opus" | null };

/**
 * MP4 is only chosen when both H.264 and AAC are available (YouTube's preferred pair). If AAC is missing, fall back to
 * WebM with VP9 or VP8 and Opus — never mux Opus into an MP4.
 */
export function chooseFormat(canVideo: { avc: boolean; vp9: boolean; vp8: boolean }, canAudio: { aac: boolean; opus: boolean }): Format | null {
  if (canVideo.avc && canAudio.aac) return { ext: "mp4", video: "avc", audio: "aac" };
  if (canVideo.vp9) return { ext: "webm", video: "vp9", audio: canAudio.opus ? "opus" : null };
  if (canVideo.vp8) return { ext: "webm", video: "vp8", audio: canAudio.opus ? "opus" : null };
  return null;
}
