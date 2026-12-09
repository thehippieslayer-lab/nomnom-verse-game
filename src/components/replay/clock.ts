import { createContext } from "react";

/**
 * The video export's own clock, in ms (null on the replay page, which runs on the wall clock). What animates by a timer
 * on the map (the text box typing) reads it, so a video frame shows exactly what that moment would.
 */
export const ReplayClock = createContext<number | null>(null);
