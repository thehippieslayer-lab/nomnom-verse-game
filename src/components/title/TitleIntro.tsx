/**
 * The title screen's opening (owner, 2026-12-12: "Use the real theme for the titlescreen ... Make a title screen
 * animation that lines up with the open lines in the theme about the World of NomNom"), drawn from the owner's title
 * picture (public/title: the sky, the cliffs and the logo, cut apart). Its clock is the recording's own: every move is
 * a Web Animation whose time is set from the theme's `currentTime`, so the picture follows the music when it is late,
 * paused or skipped, and nothing is redrawn but transforms and opacity.
 *
 * A browser plays sound only after a press, so it opens on PRESS ANY BUTTON. Any button during it skips to the menu
 * (the music plays on). Once a visit: back from a match, the menu shows at once.
 */
import "./title.css";
import { holdTitleMusic, mainThemeElement, mainThemeState, mainThemeTime, onMainTheme, playMainTheme, MAIN_THEME } from "@/components/game/table/audio";
import { useCommands } from "@/components/game/table/input";
import { useEffect, useRef, useState } from "react";
import { CUES, LINE1, SEEN } from "./cues";

export function TitleIntro({ onDone }: { onDone: () => void }) {
  const [phase, setPhase] = useState<"gate" | "intro" | "out">("gate");
  const stage = useRef<HTMLDivElement>(null);
  const ended = useRef(false);

  const finish = () => {
    if (ended.current) return;
    ended.current = true;
    try {
      sessionStorage.setItem(SEEN, "1");
    } catch {
      /* every visit then */
    }
    setPhase("out");
    setTimeout(onDone, 600);
  };

  // Nothing plays until the press: then the real theme.
  useEffect(() => {
    holdTitleMusic(true);
    return () => holdTitleMusic(false);
  }, []);

  useCommands(phase !== "out", () => {
    if (phase === "gate") {
      playMainTheme();
      setPhase("intro");
    } else finish();
  });

  // A click or a tap counts as a press too.
  const press = () => {
    if (phase === "gate") {
      playMainTheme();
      setPhase("intro");
    } else if (phase === "intro") finish();
  };

  useEffect(() => {
    if (phase !== "intro" || !stage.current) return;
    const root = stage.current;
    const q = (sel: string) => root.querySelector<HTMLElement>(sel);
    const anims: Animation[] = [];
    // `at` in seconds of the recording, `dur` in seconds.
    const on = (el: Element | null, frames: Keyframe[], at: number, dur: number, opts: KeyframeAnimationOptions = {}) => {
      if (!el) return;
      anims.push(el.animate(frames, { delay: at * 1000, duration: dur * 1000, fill: "both", easing: "ease-out", ...opts }));
    };
    on(q(".nn-ti-sky"), [{ opacity: 0, transform: "scale(1.18)" }, { opacity: 1, transform: "scale(1.04)" }], CUES.sky, 9, { easing: "cubic-bezier(.2,.7,.2,1)" });
    on(q(".nn-ti-sky"), [{ transform: "scale(1.04)" }, { transform: "scale(1)" }], CUES.build, CUES.hit - CUES.build, { fill: "forwards" });
    on(q(".nn-ti-cliffs"), [{ transform: "translateY(45%)" }, { transform: "translateY(0)" }], CUES.cliffs, 7, { easing: "cubic-bezier(.15,.8,.25,1)" });
    on(q(".nn-ti-credit"), [{ opacity: 0 }, { opacity: 1 }, { opacity: 1 }, { opacity: 0 }], CUES.sky + 1, 11);
    // Each word lands as it is sung: it is there by its cue, having started a tenth of a second before.
    root.querySelectorAll(".nn-ti-word").forEach((w, i) => on(w, [{ opacity: 0, transform: "translateY(18px) scale(.9)" }, { opacity: 1, transform: "none" }], CUES.words[i]! - 0.1, 0.18));
    on(q(".nn-ti-line1"), [{ opacity: 1 }, { opacity: 0, transform: "translateY(-30px)" }], CUES.lineOut, 0.5);
    on(q(".nn-ti-are-w"), [{ opacity: 0, transform: "scale(.7)" }, { opacity: 1, transform: "scale(1)" }], CUES.are - 0.08, 0.16);
    on(q(".nn-ti-you-w"), [{ opacity: 0, transform: "scale(.7)" }, { opacity: 1, transform: "scale(1)" }], CUES.you - 0.08, 0.16);
    on(q(".nn-ti-are"), [{ transform: "scale(1)" }, { transform: "scale(1.12)" }], CUES.are, CUES.ready - CUES.are, { easing: "ease-in", fill: "forwards" });
    on(q(".nn-ti-ready"), [{ opacity: 0, transform: "scale(2.4) rotate(-6deg)" }, { opacity: 1, transform: "scale(1) rotate(-3deg)" }], CUES.ready - 0.08, 0.22, { easing: "cubic-bezier(.3,1.6,.5,1)" });
    on(q(".nn-ti-lines2"), [{ opacity: 1 }, { opacity: 0, transform: "scale(1.6)" }], CUES.hit, 0.35, { easing: "ease-in" });
    on(q(".nn-ti-glow"), [{ opacity: 0, transform: "scale(.4)" }, { opacity: 0.9, transform: "scale(1.1)" }], CUES.build, CUES.hit - CUES.build, { easing: "ease-in" });
    on(q(".nn-ti-glow"), [{ opacity: 0.9 }, { opacity: 0.35 }], CUES.hit, 1.2, { fill: "forwards" });
    on(q(".nn-ti-shake"), [0, 1, 2, 3, 4, 5, 6, 7, 8].map((k) => ({ transform: `translate(${k % 2 ? 3 : -3}px, ${k % 3 ? -2 : 2}px)` })), CUES.build, CUES.hit - CUES.build, { easing: "linear", fill: "none" });
    on(q(".nn-ti-shake"), [0, 1, 2, 3, 4, 5, 6].map((k) => ({ transform: k === 6 ? "none" : `translate(${k % 2 ? 14 - k * 2 : k * 2 - 14}px, ${k % 2 ? -8 + k : 8 - k}px)` })), CUES.hit, 0.6, { easing: "linear", fill: "forwards" });
    on(q(".nn-ti-logo"), [{ opacity: 0, transform: "translate(-50%,-50%) scale(2.6) rotate(-14deg)" }, { opacity: 1, transform: "translate(-50%,-50%) scale(.9) rotate(2deg)", offset: 0.55 }, { transform: "translate(-50%,-50%) scale(1.05) rotate(-2deg)", offset: 0.8 }, { opacity: 1, transform: "translate(-50%,-50%) scale(1) rotate(0deg)" }], CUES.hit, 0.55, { easing: "cubic-bezier(.5,0,.6,1)" });
    on(q(".nn-ti-flash"), [{ opacity: 0.95 }, { opacity: 0 }], CUES.hit, 0.45, { easing: "ease-out", fill: "forwards" });
    on(q(".nn-ti-skip"), [{ opacity: 0 }, { opacity: 0.7 }], CUES.sky + 3, 1);

    const el = mainThemeElement();
    const sync = () => {
      const t = mainThemeTime();
      if (t === null) return;
      for (const a of anims) {
        a.currentTime = t * 1000;
        if (el?.paused) a.pause();
        else a.play();
      }
    };
    const pause = () => anims.forEach((a) => a.pause());
    sync();
    // The menu comes at its cue, by the music's clock (checked on its own time updates, a few a second).
    const check = () => {
      const t = mainThemeTime();
      if (t === null || t >= CUES.done) finish();
    };
    el?.addEventListener("playing", sync);
    el?.addEventListener("seeked", sync);
    el?.addEventListener("pause", pause);
    el?.addEventListener("timeupdate", check);
    el?.addEventListener("ended", finish);
    // No sound at all (blocked, or the file failed): the opening still plays, on the page's own clock.
    const fallback = setTimeout(() => {
      if (mainThemeTime() === null && !ended.current) anims.forEach((a) => a.play());
    }, 1500);
    const hardStop = setTimeout(() => {
      if (mainThemeTime() === null) finish();
    }, (CUES.done + 2) * 1000);
    return () => {
      el?.removeEventListener("playing", sync);
      el?.removeEventListener("seeked", sync);
      el?.removeEventListener("pause", pause);
      el?.removeEventListener("timeupdate", check);
      el?.removeEventListener("ended", finish);
      clearTimeout(fallback);
      clearTimeout(hardStop);
      anims.forEach((a) => a.cancel());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  return (
    <div className={`nn-ti ${phase === "out" ? "nn-ti-out" : ""}`} onPointerDown={press} role="presentation">
      {phase === "gate" ? (
        <div className="nn-ti-gate">
          <img className="nn-ti-gate-logo" src="/title/logo.webp" alt="NomNom Verse" />
          <p className="nn-pixel nn-ti-press">PRESS ANY BUTTON</p>
          <p className="nn-pixel nn-ti-gate-credit">
            ♪ MUSIC: {MAIN_THEME.artist.toUpperCase()}
          </p>
        </div>
      ) : (
        <div ref={stage} className="nn-ti-shake nn-ti-stage">
          <img className="nn-ti-sky" src="/title/sky.webp" alt="" />
          <div className="nn-ti-glow" />
          <img className="nn-ti-cliffs" src="/title/cliffs.webp" alt="" />
          <img className="nn-ti-logo" src="/title/logo.webp" alt="NomNom Verse" />
          <p className="nn-ti-line1 nn-shout">
            {LINE1.map((w, i) => (
              // NOM NOM: two pieces, one word (no gap between them).
              <span key={i} className={`nn-ti-word ${w === "NOM" ? (LINE1[i + 1] === "NOM" ? "nn-ti-word-head" : "nn-ti-word-tail") : ""}`}>
                {w}
                {w === "NOM" && LINE1[i + 1] === "NOM" ? "" : " "}
              </span>
            ))}
          </p>
          <div className="nn-ti-lines2">
            <p className="nn-ti-are nn-shout">
              <span className="nn-ti-are-w">ARE</span> <span className="nn-ti-you-w">YOU...</span>
            </p>
            <p className="nn-ti-ready nn-shout">READY?!</p>
          </div>
          <p className="nn-ti-credit nn-pixel">♪ "{MAIN_THEME.title}" · {MAIN_THEME.artist}</p>
          <p className="nn-ti-skip nn-pixel">ANY BUTTON: SKIP</p>
          <div className="nn-ti-flash" />
        </div>
      )}
    </div>
  );
}

/** The menu's logo: the owner's picture, answering each later "Are you ready?" of the theme with a jolt. */
export function TitleLogo() {
  const img = useRef<HTMLImageElement>(null);
  // The recording's element exists only once it has been played: follow its state.
  const [state, setState] = useState(mainThemeState);
  useEffect(() => onMainTheme(setState), []);
  useEffect(() => {
    if (state !== "playing") return;
    const el = mainThemeElement();
    const logo = img.current;
    if (!logo) return;
    const anims = CUES.again.map((at) =>
      logo.animate(
        [{ transform: "scale(1)" }, { transform: "scale(1.12) rotate(-3deg)", offset: 0.25 }, { transform: "scale(.97) rotate(1deg)", offset: 0.6 }, { transform: "scale(1)" }],
        { delay: at * 1000, duration: 650, easing: "ease-out", fill: "none" },
      ),
    );
    const sync = () => {
      const t = mainThemeTime();
      for (const a of anims) {
        if (t === null) a.pause();
        else {
          a.currentTime = t * 1000;
          if (el?.paused) a.pause();
          else a.play();
        }
      }
    };
    const pause = () => anims.forEach((a) => a.pause());
    sync();
    el?.addEventListener("playing", sync);
    el?.addEventListener("seeked", sync);
    el?.addEventListener("pause", pause);
    return () => {
      el?.removeEventListener("playing", sync);
      el?.removeEventListener("seeked", sync);
      el?.removeEventListener("pause", pause);
      anims.forEach((a) => a.cancel());
    };
  }, [state]);
  return <img ref={img} className="nn-title-logo" src="/title/logo.webp" alt="NomNom Verse" />;
}
