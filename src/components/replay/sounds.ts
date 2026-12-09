import { soundsFor } from "@/components/game/table/audio";
import type { GameAction, GameState } from "@/engine/types";

/** The sounds of step `step` played forward (the card's own sound, the hits, the KOs), as at the table. */
export function stepSounds(actions: GameAction[], states: GameState[], step: number) {
  const cur = states[step];
  const before = states[step - 1];
  const a = actions[step - 1];
  if (!cur || !before || !a) return;
  soundsFor(
    a.type === "call_event" ? null : a,
    (cur.events ?? []) as Parameters<typeof soundsFor>[1],
    new Set(cur.inst.filter((i) => i.loc === "boss").map((i) => i.id)),
    cur.winner,
    0,
    before.winner !== null,
    (id) => (cur.inst.find((i) => i.id === id) ?? before.inst.find((i) => i.id === id))?.cardId,
  );
}
