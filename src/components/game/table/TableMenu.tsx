// The table's menu: the MENU button and the panel it opens (AI level, speeds, sound, the lore, controls and playlist,
// saving, the links, a new game). Split out of Table.tsx on 2026-12-30 (docs/nomnom/audits/STRUCTURE-2026-12-30.md,
// step 1): whether it is open and where the sound sliders stand are its own, so opening it or moving a slider redraws
// the menu and nothing else, and it is not redrawn when the board changes.
import { memo, useEffect, useImperativeHandle, useState, type Ref, type RefObject } from "react";
import { Button } from "@/components/ui/button";
import { fpsOn, setFps } from "@/components/ui/fps";
import type { Level } from "@/engine/ai";
import { audioSettings, onAudioSettings, setAudio } from "./audio";

/** What the menu asks the table to do. Read at the moment of the click, so the table need not keep them stable. */
export type MenuActs = {
  level: (l: Level) => void;
  /** The opponent's speed, to its next step. */
  speed: () => void;
  lore: () => void;
  controls: () => void;
  playlist: () => void;
  anim: () => void;
  boardSpeed: (v: number) => void;
  save: () => void;
  debug: () => void;
  newGame: () => void;
};

export type MenuHandle = {
  /** Close the menu; true when it was open (the Back key then does nothing else). */
  close: () => boolean;
};

type Props = {
  ref?: Ref<MenuHandle>;
  acts: RefObject<MenuActs>;
  hotseat: boolean;
  remote: boolean;
  level: Level;
  /** The opponent's speed: 0.5, 1 or 2. */
  speed: number;
  /** The song playing now, for the Playlist line. */
  songName: string;
  anim: boolean;
  boardSpeed: number;
};

export const TableMenu = memo(function TableMenu({ ref, acts, hotseat, remote, level, speed, songName, anim, boardSpeed }: Props) {
  const [open, setOpen] = useState(false);
  const [sound, setSound] = useState(audioSettings);
  useEffect(() => onAudioSettings(setSound), []);
  // A click anywhere else closes the menu.
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const t = setTimeout(() => window.addEventListener("click", close), 0);
    return () => (clearTimeout(t), window.removeEventListener("click", close));
  }, [open]);
  useImperativeHandle(
    ref,
    () => ({
      close: () => {
        if (!open) return false;
        setOpen(false);
        return true;
      },
    }),
    [open],
  );
  /** Do it and close the menu. */
  const then = (f: () => void) => () => (f(), setOpen(false));
  const a = () => acts.current;
  return (
    <>
      <Button variant="ghost" className="!py-1" onClick={() => setOpen((v) => !v)} aria-expanded={open} title="Speed, sound, saving, decks and a new game">
        Menu ▾
      </Button>
      {open && (
        // Fixed to the screen's bottom-right corner, over the box it opens from: the box scrolls and would clip it.
        <div className="nn-win nn-tablemenu fixed bottom-3 right-3 z-50 flex max-h-[calc(100dvh-24px)] w-72 flex-col gap-2 overflow-y-auto text-[16px]" role="menu" aria-label="Menu" onClick={(e) => e.stopPropagation()}>
          <div className="flex items-center justify-between">
            <span className="nn-pixel !text-[9px] text-[#f2c47a]">MENU</span>
            <button type="button" onClick={() => setOpen(false)} className="px-1 text-xl leading-none text-muted hover:text-[#f3973a]" aria-label="Close the menu (Esc)">
              ×
            </button>
          </div>
          {!hotseat && !remote && (
            <label className="flex items-center justify-between gap-2">
              <span>AI</span>
              <select value={level} onChange={(e) => a().level(e.target.value as Level)} className="nn-pixel border-2 border-[#f3973a] bg-[#17203a] px-1 py-1 !text-[9px] text-[#f4ead2]" aria-label="AI level">
                <option value="easy">EASY</option>
                <option value="normal">NORMAL</option>
                <option value="hard">HARD</option>
              </select>
            </label>
          )}
          {!remote && (
            <button type="button" className="flex justify-between text-left hover:text-[#f3973a]" onClick={() => a().speed()}>
              <span>Opponent's speed</span>
              <span>{speed === 0.5 ? "½×" : `${speed}×`}</span>
            </button>
          )}
          {(["music", "sfx"] as const).map((k) => (
            <label key={k} className="flex items-center gap-2">
              <span className="w-14">{k === "music" ? "Music" : "Effects"}</span>
              <input type="range" min={0} max={1} step={0.05} value={sound[k]} onChange={(e) => setAudio({ [k]: Number(e.target.value) })} className="flex-1 accent-[#f3973a]" />
            </label>
          ))}
          <button type="button" className="text-left hover:text-[#f3973a]" onClick={then(() => a().lore())} title="The NomNomicon's lore of the world">
            Lore
          </button>
          <button type="button" className="text-left hover:text-[#f3973a]" onClick={then(() => a().controls())} title="Keyboard and controller mappings">
            Controls
          </button>
          <button type="button" className="flex justify-between gap-2 text-left hover:text-[#f3973a]" onClick={then(() => a().playlist())} title="Songs on and off, shuffle or your own order">
            <span>Playlist</span>
            <span className="truncate text-[11px] text-muted">{songName ? `♪ ${songName}` : ""}</span>
          </button>
          <button type="button" className="flex justify-between text-left hover:text-[#f3973a]" onClick={() => a().anim()}>
            <span>Animations</span>
            <span>{anim ? "on" : "off"}</span>
          </button>
          <label className="flex flex-col gap-1" title="How fast the touchpad and wheel scroll the board">
            <span className="flex w-full justify-between">
              <span>Board speed</span>
              <span>{boardSpeed.toFixed(1)}×</span>
            </span>
            <input type="range" min={0.5} max={3} step={0.1} value={boardSpeed} onChange={(e) => a().boardSpeed(Number(e.target.value))} className="accent-[#f3973a]" aria-label="Board scroll speed" />
          </label>
          <button type="button" className="flex justify-between text-left hover:text-[#f3973a]" onClick={() => setFps(!fpsOn())} title="A frame-rate counter in the corner (F3)">
            <span>FPS counter</span>
            <span>F3</span>
          </button>
          <hr className="border-line" />
          {!remote && (
            <button type="button" className="text-left hover:text-[#f3973a]" title="Save this match as a file (it replays exactly; also a bug report)" onClick={() => a().save()}>
              Save this match
            </button>
          )}
          <button type="button" className="text-left hover:text-[#f3973a]" onClick={() => a().debug()}>
            Debug console
          </button>
          <a href="/decks" className="hover:text-[#f3973a]">Decks</a>
          {!remote && <a href="/online" className="hover:text-[#f3973a]">Online</a>}
          <a href="/" className="hover:text-[#f3973a]">Title screen</a>
          <hr className="border-line" />
          <button type="button" className="text-left font-semibold text-[#f3973a]" onClick={then(() => a().newGame())}>
            {remote ? "Back to the lobby" : "New game"}
          </button>
        </div>
      )}
    </>
  );
});
