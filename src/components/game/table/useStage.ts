// The table's stage: the region where the fighting is, the song playing and the backdrop that goes with it, the music
// starting and stopping with the match, and the board's shake on a Boss's blow, a quake or a bomb. Split out of
// Table.tsx on 2026-12-30 (docs/nomnom/audits/STRUCTURE-2026-12-30.md, step 3), moved as it was.
import { useEffect, useMemo, useRef, type RefObject } from "react";
import { CARD_BY_ID, card } from "@/data/cards";
import { regionOfSynergy, type RegionId } from "@/data/regions";
import { laneSectors, sectorOf, sectorRules } from "@/engine/board";
import type { GameState } from "@/engine/types";
import { attackStyle } from "./attackFx";
import { setMusic, unlockAudio } from "./audio";
import { turnOwner } from "./chain";
import { useNowPlaying } from "./Playlist";

/**
 * Where the fighting is: the Sector the explorer whose turn it is has pushed furthest into (their lead Party member),
 * read through any rewrite (a Sector Tsunomigator made Water shows the harbor). Before anyone stands in the Dungeon,
 * their first Sector.
 */
function frontline(s: GameState, who: 0 | 1): { region: RegionId; sector: string } | null {
  const lead = s.inst.filter((i) => i.owner === who && i.loc === "party" && i.space >= 0).sort((a, b) => b.space - a.space)[0];
  const at = lead ? sectorOf(s, lead) : laneSectors(s, who)[0];
  if (!at) return null;
  const rules = card(sectorRules(s, at.owner, at.index));
  if (rules.virtual === "hidden") return null;
  const region = regionOfSynergy(rules.synergy);
  return region ? { region, sector: card(at.cardId).name } : null;
}

type Fx = { kind: string; key: number; cardId?: string; by?: string };

export function useStage({ view, state, stage, fx, anim, boardRef }: {
  /** The match as the viewer sees it, and whole (for whose turn it is). */
  view: GameState;
  state: GameState;
  /** A region asked for outright (a lesson, a scenario), in place of where the fighting is. */
  stage?: RegionId;
  /** What just happened on the board, each with a rising key. */
  fx: readonly Fx[];
  /** Animations are on. */
  anim: boolean;
  /** The board's scrolling box: the shake moves it. */
  boardRef: RefObject<HTMLDivElement | null>;
}) {
  // The stage: the region where the fighting is (or the one asked for), kept while the board says nothing new.
  const fighting = useMemo(() => frontline(view, turnOwner(state)), [view, state]);
  const lastPlace = useRef<{ region: RegionId; sector: string | null }>({ region: "jungle", sector: null });
  if (fighting) lastPlace.current = fighting;
  const place = stage ? { region: stage, sector: null } : lastPlace.current;
  const stageSectorId = place.sector ? (Object.values(CARD_BY_ID).find((c) => c.type === "sector" && c.name === place.sector)?.id ?? null) : null;
  const shaken = useRef(0);
  useEffect(() => {
    if (!anim) return;
    // A Bugadon's bomb shakes the board hardest.
    const bomb = fx.find((f) => f.kind === "ko" && f.cardId && f.key > shaken.current && attackStyle(f.cardId).death === "bomb");
    if (bomb) {
      shaken.current = Math.max(...fx.map((f) => f.key));
      boardRef.current?.animate([{ transform: "translate(0,0)" }, { transform: "translate(-12px,6px)" }, { transform: "translate(10px,-8px)" }, { transform: "translate(-8px,5px)" }, { transform: "translate(6px,-3px)" }, { transform: "translate(0,0)" }], { duration: 700, delay: 300 });
      return;
    }
    const hit = fx.find((f) => f.kind === "attack" && f.by && f.key > shaken.current);
    if (!hit) return;
    shaken.current = Math.max(...fx.map((f) => f.key));
    const c = view.inst.find((x) => x.id === hit.by)?.cardId;
    const st = c ? attackStyle(c) : null;
    if (st && (st.boss || st.kind === "quake")) boardRef.current?.animate([{ transform: "translate(0,0)" }, { transform: "translate(-7px,3px)" }, { transform: "translate(6px,-4px)" }, { transform: "translate(-4px,2px)" }, { transform: "translate(0,0)" }], { duration: st.boss ? 600 : 380, delay: st.boss ? 150 : 250 });
  }, [fx, anim]); // eslint-disable-line react-hooks/exhaustive-deps
  // The music follows the fighting (owner, 2026-12-05: our own chiptune), from the first touch of the page.
  // The songs play from the playlist through the match; the backdrop shows the Sector of the song playing (owner,
  // 2026-12-05), or before any plays, the Sector where the fighting is.
  const stageNumber = stageSectorId ? Number(/^ks-bs-(\d+)$/.exec(stageSectorId)?.[1] ?? 0) : 0;
  const song = useNowPlaying();
  const backdropSector = song ?? (stageNumber >= 108 && stageNumber <= 130 ? stageNumber : null);
  const backdropRegion = song !== null ? (regionOfSynergy(CARD_BY_ID[`ks-bs-${song}`]?.synergy) ?? place.region) : place.region;
  useEffect(() => {
    setMusic("match");
  }, []);
  useEffect(() => {
    // Every press: the first unlocks the sound, and a later one resumes it if the browser suspended it since or starts
    // music that stopped (audio.ts unlockAudio; a few checks a press). Kept on purpose (trigger audit, 2026-12-15).
    const go = () => unlockAudio();
    window.addEventListener("pointerdown", go);
    window.addEventListener("keydown", go);
    return () => {
      window.removeEventListener("pointerdown", go);
      window.removeEventListener("keydown", go);
      setMusic(null);
    };
  }, []);
  return { place, song, backdropRegion, backdropSector };
}
