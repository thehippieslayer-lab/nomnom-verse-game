/** The frame-rate counter's on/off switch (FpsMeter.tsx), remembered on this device. */
const KEY = "nn-fps";
const listeners = new Set<(on: boolean) => void>();

export function fpsOn(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}
export function setFps(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? "1" : "0");
  } catch {
    /* this visit only */
  }
  listeners.forEach((fn) => fn(on));
}
export function onFps(fn: (on: boolean) => void): () => void {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}
