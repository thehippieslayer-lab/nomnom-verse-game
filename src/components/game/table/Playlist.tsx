/**
 * The playlist (owner, 2026-12-05: "a playlist section in the menu so you can toggle songs on and off or make a custom
 * order to play in"): what is playing, skip, shuffle or play in order, each Sector's song switched on or off, moved up
 * or down, or played now. Kept on this device.
 */
/* eslint-disable react-refresh/only-export-components -- useNowPlaying is the hook for this playlist panel */
import { CARD_BY_ID } from "@/data/cards";
import { useEffect, useState } from "react";
import { MAIN_THEME, nowPlaying, onNowPlaying, onPlaylist, playSong, playTitleTheme, playlist, setPlaylist, skipSong } from "./audio";
import { SONGS, songSeconds } from "./songs";
import { Popup } from "@/components/ui/Popup";

const sectorName = (n: number) => CARD_BY_ID[`ks-bs-${n}`]?.name ?? `Sector ${n}`;
const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, "0")}`;

/** The song playing in a match, kept up to date. */
export function useNowPlaying(): number | null {
  const [n, setN] = useState<number | null>(nowPlaying);
  useEffect(() => onNowPlaying(setN), []);
  return n;
}

/** `title`: opened on the title screen, which may play its own theme or the playlist. */
export function PlaylistPanel({ onClose, title = false }: { onClose: () => void; title?: boolean }) {
  const [p, setP] = useState(playlist);
  useEffect(() => onPlaylist(setP), []);
  const now = useNowPlaying();
  const move = (k: number, by: number) => {
    const order = [...p.order];
    const j = k + by;
    if (j < 0 || j >= order.length) return;
    [order[k], order[j]] = [order[j]!, order[k]!];
    setPlaylist({ order });
  };
  const toggle = (n: number) => setPlaylist({ off: p.off.includes(n) ? p.off.filter((x) => x !== n) : [...p.off, n] });
  const on = p.order.filter((n) => !p.off.includes(n)).length;
  return (
    <Popup label="Playlist" onClose={onClose} dim="bg-black/60" className="nn-win flex max-h-[86vh] w-full max-w-lg flex-col gap-3 text-[13px]">
        <div className="flex items-center justify-between">
          <h2 className="nn-shout flex-1 text-[28px]">PLAYLIST</h2>
          <button type="button" className="nn-badge ml-3 hover:brightness-125" onClick={onClose} aria-label="Close the playlist">
            ✕
          </button>
        </div>
        {title && (
          <div className="flex flex-col gap-1">
            <p className="nn-pixel !text-[9px] text-[#ffe14d]">ON THE TITLE SCREEN</p>
            <div className="flex items-center gap-2">
              <button type="button" className={`nn-btn flex-1 !py-1 !text-[9px] ${p.title === "theme" ? "!bg-[#8bd448] !text-[#06120d]" : ""}`} onClick={playTitleTheme}>
                ♪ MAIN THEME · {MAIN_THEME.artist.toUpperCase()}
              </button>
              <button type="button" className={`nn-btn flex-1 !py-1 !text-[9px] ${p.title === "playlist" ? "!bg-[#8bd448] !text-[#06120d]" : ""}`} onClick={() => setPlaylist({ title: "playlist" })}>
                THE PLAYLIST
              </button>
            </div>
          </div>
        )}
        <div className="flex items-center gap-2 border border-[#3a4a86] bg-[#0f1730] p-2">
          <span className="flex-1 truncate">
            {now !== null ? (
              <>
                ♪ <b>{SONGS[now]?.name}</b> <span className="text-[#c9c2dd]">· {sectorName(now)}</span>
              </>
            ) : (
              <span className="text-[#c9c2dd]">{title && p.title === "theme" ? `The title theme is playing: pick a song below to play it instead` : "Plays during a match (touch the page to start the sound)"}</span>
            )}
          </span>
          <button type="button" className="nn-btn !px-2 !py-1 !text-[9px]" onClick={skipSong} title="The next song">
            SKIP ▸
          </button>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" className={`nn-btn flex-1 !py-1 !text-[9px] ${p.shuffle ? "!bg-[#8bd448] !text-[#06120d]" : ""}`} onClick={() => setPlaylist({ shuffle: true })}>
            SHUFFLE
          </button>
          <button type="button" className={`nn-btn flex-1 !py-1 !text-[9px] ${!p.shuffle ? "!bg-[#8bd448] !text-[#06120d]" : ""}`} onClick={() => setPlaylist({ shuffle: false })}>
            IN ORDER
          </button>
        </div>
        <div className="flex justify-between text-[13px] text-[#c9d2f2]">
          <span>
            {on} of {p.order.length} on
          </span>
          <span className="flex gap-3">
            <button type="button" className="underline hover:text-[#ffe14d]" onClick={() => setPlaylist({ off: [] })}>
              All on
            </button>
            <button type="button" className="underline hover:text-[#ffe14d]" onClick={() => setPlaylist({ order: [...p.order].sort((x, y) => x - y) })}>
              Card order
            </button>
          </span>
        </div>
        <ol className="flex min-h-0 flex-col gap-1 overflow-y-auto rounded-[8px] bg-[#0f1730] p-1.5 pr-1 text-[#f4ead2] shadow-[inset_0_2px_0_rgba(0,0,0,0.5)]">
          {p.order.map((n, k) => {
            const song = SONGS[n];
            if (!song) return null;
            const off = p.off.includes(n);
            return (
              <li key={n} className={`flex items-center gap-2 border px-2 py-1 ${now === n ? "border-[#8bd448] bg-[#8bd448]/15" : "border-[#2a3560]"} ${off ? "opacity-45" : ""}`}>
                <input type="checkbox" checked={!off} onChange={() => toggle(n)} className="accent-[#8bd448]" aria-label={`Play ${song.name}`} />
                <button type="button" className="min-w-0 flex-1 text-left" onClick={() => playSong(n)} title="Play this now">
                  <span className="block truncate font-semibold">{now === n ? "♪ " : ""}{song.name}</span>
                  <span className="block truncate text-[12px] text-[#c9c2dd]">
                    {sectorName(n)} · {mmss(songSeconds(song))}
                  </span>
                </button>
                <button type="button" className="px-1 hover:text-[#f3973a] disabled:opacity-30" disabled={k === 0} onClick={() => move(k, -1)} aria-label="Up">
                  ▲
                </button>
                <button type="button" className="px-1 hover:text-[#f3973a] disabled:opacity-30" disabled={k === p.order.length - 1} onClick={() => move(k, 1)} aria-label="Down">
                  ▼
                </button>
              </li>
            );
          })}
        </ol>
    </Popup>
  );
}
