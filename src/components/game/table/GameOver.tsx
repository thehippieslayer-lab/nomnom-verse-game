/**
 * The end of a match, full screen (owner, 2026-12-06: "a full screen popup when the game is over: play again or return
 * to the main menu", with a video of NomNom's own: a CRT screen, "CONTINUE?", a neon YES and NO, a countdown from 9,
 * then "THE ADVENTURE CONTINUES…"). YES plays again; NO, or the countdown running out, goes back to the main menu.
 * The match is kept on this device, so it can be watched again as a dungeon map.
 */
import { useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";

export function GameOver({ won, headline, sub, onAgain, againLabel = "YES", replay, onLook }: { won: boolean; headline: string; sub?: string; onAgain: () => void; againLabel?: string; replay?: boolean; onLook: () => void }) {
  const navigate = useNavigate();
  const [count, setCount] = useState(9);
  const [pick, setPick] = useState<"yes" | "no">("yes");
  const [ending, setEnding] = useState(false);
  const menu = () => void navigate({ to: "/" });
  useEffect(() => {
    if (ending) {
      const t = setTimeout(menu, 2600);
      return () => clearTimeout(t);
    }
    if (count <= 0) {
      setEnding(true);
      return;
    }
    const t = setTimeout(() => setCount((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [count, ending]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") setPick((p) => (p === "yes" ? "no" : "yes"));
      else if (e.key === "Enter" || e.key === " ") (pick === "yes" ? onAgain : menu)();
      else if (e.key === "Escape") onLook();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [pick]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="nn-gameover fixed inset-0 z-[90] flex items-center justify-center bg-black" role="dialog" aria-label="Game over">
      <div className="nn-crt-screen relative flex h-full max-h-[900px] w-full max-w-[720px] flex-col items-center justify-center gap-6 overflow-hidden px-6 text-center">
        {ending ? (
          <div className="flex flex-col items-center gap-6">
            <p className="nn-chrome -rotate-[4deg] text-[clamp(56px,12vw,110px)] leading-[0.85]">NOMNOM</p>
            <p className="nn-crt-text text-[clamp(18px,3.2vw,30px)] text-[#ff5db1]">THE ADVENTURE CONTINUES…</p>
          </div>
        ) : (
          <>
            <p className={`nn-crt-text text-[clamp(22px,4.5vw,44px)] ${won ? "text-[#8bd448]" : "text-[#ff5d5d]"}`}>{headline}</p>
            {sub && <p className="nn-crt-text -mt-3 text-[clamp(11px,1.8vw,16px)] text-[#cfe9ff]">{sub}</p>}
            <p className="nn-crt-text mt-4 text-[clamp(34px,7vw,64px)] text-[#f4f0ff]">CONTINUE?</p>
            <div className="relative flex w-full max-w-[520px] items-center justify-between gap-6">
              <button
                type="button"
                onMouseEnter={() => setPick("yes")}
                onClick={onAgain}
                className={`nn-neon-box flex-1 py-3 text-[clamp(16px,3vw,26px)] ${pick === "yes" ? "nn-neon-on" : ""}`}
                style={{ ["--neon" as string]: "#3ad8ff" }}
              >
                {againLabel}
              </button>
              <span className="absolute left-1/2 top-[-22px] -translate-x-1/2 text-[18px] text-white" aria-hidden>
                ▲
              </span>
              <button
                type="button"
                onMouseEnter={() => setPick("no")}
                onClick={menu}
                className={`nn-neon-box flex-1 py-3 text-[clamp(16px,3vw,26px)] ${pick === "no" ? "nn-neon-on" : ""}`}
                style={{ ["--neon" as string]: "#ff4fa8" }}
              >
                NO
              </button>
            </div>
            <p key={count} className="nn-crt-text nn-count text-[clamp(48px,10vw,96px)] text-[#f4f0ff]">
              {count}
            </p>
            <div className="flex flex-wrap justify-center gap-4 text-[11px]">
              {replay && (
                <button type="button" className="nn-crt-text text-[#f2c47a] underline-offset-4 hover:underline" onClick={() => void navigate({ to: "/replay", search: { latest: 1, map: 1 } as never })}>
                  ▶ WATCH THE REPLAY ON THE MAP
                </button>
              )}
              <button type="button" className="nn-crt-text text-white/60 underline-offset-4 hover:underline" onClick={onLook}>
                LOOK AT THE BOARD
              </button>
            </div>
          </>
        )}
        <p className="nn-chrome pointer-events-none absolute bottom-6 left-1/2 -translate-x-1/2 -rotate-[4deg] text-[28px] leading-none opacity-40" aria-hidden>
          NOMNOM
        </p>
      </div>
    </div>
  );
}
