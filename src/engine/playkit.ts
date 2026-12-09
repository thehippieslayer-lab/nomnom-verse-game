// Playing a scenario forward in a test: pick legal actions by what they say, and pass the windows.
import { describeAction } from "./debug.ts";
import { Kernel } from "./kernel.ts";
import type { GameState } from "./types.ts";

/** Play the legal action whose description matches. */
export function choose(s: GameState, re: RegExp): GameState {
  const a = Kernel.legal(s).find((x) => re.test(describeAction(s, x)));
  if (!a) throw new Error(`no action like ${re}; legal: ${Kernel.legal(s).map((x) => describeAction(s, x)).join(" | ")}`);
  return Kernel.apply(s, a);
}

/** Pass every combat step until the combat ends or someone must decide something else. */
export function passCombat(s: GameState): GameState {
  while (s.combat && s.winner === null) {
    // The order of two DEFENSE triggers: the first listed.
    if (s.queue[0]?.then.do === "defense-first") {
      s = Kernel.apply(s, { type: "choose", index: 0 });
      continue;
    }
    const pass = Kernel.legal(s).find((a) => a.type === "pass_combat");
    if (!pass) break;
    s = Kernel.apply(s, pass);
  }
  return s;
}

/** Close a Move or Activate's Response window, if one opened. */
export function passResponses(s: GameState): GameState {
  while (s.window) {
    const pass = Kernel.legal(s).find((a) => a.type === "pass_response");
    if (!pass) break;
    s = Kernel.apply(s, pass);
  }
  return s;
}

/** Declare an Attack by these two scenario ids (two cards may share a name). */
export function attackWith(s: GameState, atk: string, target: string): GameState {
  const a = Kernel.legal(s).find((x) => x.type === "attack" && x.instId === atk && x.targetId === target);
  if (!a) throw new Error(`${atk} cannot Attack ${target}; legal: ${Kernel.legal(s).map((x) => describeAction(s, x)).join(" | ")}`);
  return Kernel.apply(s, a);
}
