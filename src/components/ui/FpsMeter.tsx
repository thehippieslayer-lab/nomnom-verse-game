/**
 * A frame-rate counter (playtester, 2026-12-08: "i was trying to enable a FPS counter in debug console but it was just
 * invisible"). F3 turns it on and off on any page, as does `?fps=1` in the address or the table menu's FPS switch;
 * remembered on this device. While on it shows frames a second and the slowest frame of the last second; while off it
 * costs nothing (no frame loop runs).
 */
import { useEffect, useRef, useState } from "react";
import { fpsOn, onFps, setFps } from "./fps";

export function FpsMeter() {
  const [on, setOn] = useState(false);
  const [read, setRead] = useState({ fps: 0, worst: 0 });
  const raf = useRef(0);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("fps");
    if (q === "1" || q === "0") setFps(q === "1");
    setOn(fpsOn());
    const off = onFps(setOn);
    const key = (e: KeyboardEvent) => {
      if (e.key === "F3") {
        e.preventDefault();
        setFps(!fpsOn());
      }
    };
    window.addEventListener("keydown", key);
    return () => (off(), window.removeEventListener("keydown", key));
  }, []);
  useEffect(() => {
    if (!on) return;
    let frames = 0;
    let worst = 0;
    let last = performance.now();
    let since = last;
    const tick = (t: number) => {
      frames++;
      worst = Math.max(worst, t - last);
      last = t;
      if (t - since >= 1000) {
        setRead({ fps: Math.round((frames * 1000) / (t - since)), worst: Math.round(worst) });
        frames = 0;
        worst = 0;
        since = t;
      }
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, [on]);
  if (!on) return null;
  const c = read.fps >= 55 ? "#8bd448" : read.fps >= 40 ? "#ffd34a" : "#ff6a7a";
  return (
    <div
      role="status"
      aria-label={`${read.fps} frames a second`}
      title="Frames a second (slowest frame). F3 hides it."
      style={{ position: "fixed", left: 8, bottom: 8, zIndex: 9999, pointerEvents: "none", font: "12px/1.3 ui-monospace, monospace", background: "rgba(5,7,15,0.82)", color: c, padding: "3px 7px", borderRadius: 4, border: `1px solid ${c}` }}
    >
      {read.fps} FPS · {read.worst} ms
    </div>
  );
}
