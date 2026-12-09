/**
 * Nothing on screen to see (owner, 2026-12-07: "the music and graphics will stutter if the window isn't to the
 * front"): while the page is hidden or the app's window is minimized, `data-nn-idle` is set on <html> and the
 * looping decorative animations pause (styles.css), so the computer's time goes to the music and the game. The game
 * itself, its timers and its sound keep going.
 */
type Desktop = { onWindowState?: (fn: (s: { minimized: boolean }) => void) => () => void };

export function watchIdle(): () => void {
  // The video export's hidden window is never "visible", and its loops are part of the picture.
  if (typeof document === "undefined" || location.pathname.startsWith("/export")) return () => undefined;
  // An older computer (owner, 2026-12-09: "needs to be able to run on a just dual core cpu"): with two cores or
  // fewer, the purely decorative loops (fireflies, the drifting backdrop) stay still, so the board and music keep time.
  if ((navigator.hardwareConcurrency || 4) <= 2) document.documentElement.dataset.nnLite = "1";
  let minimized = false;
  const apply = () => {
    const idle = document.visibilityState === "hidden" || minimized;
    if (idle) document.documentElement.dataset.nnIdle = "1";
    else delete document.documentElement.dataset.nnIdle;
  };
  document.addEventListener("visibilitychange", apply);
  const d = (window as unknown as { nnDesktop?: Desktop }).nnDesktop;
  const off = d?.onWindowState?.((s) => {
    minimized = !!s?.minimized;
    apply();
  });
  apply();
  return () => {
    document.removeEventListener("visibilitychange", apply);
    off?.();
  };
}
