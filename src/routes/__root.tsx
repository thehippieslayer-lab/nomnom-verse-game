import { createRootRoute, HeadContent, Outlet, Scripts, useRouter, useRouterState } from "@tanstack/react-router";
import { useEffect } from "react";
import { watchIdle } from "../lib/idle";
import { FpsMeter } from "../components/ui/FpsMeter";
import { setTitleMusic } from "../components/game/table/audio";
import { preloadCommon } from "../lib/preload";
import appCss from "../styles.css?url";

const APP_NAME = "NomNom Verse";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: APP_NAME },
      { name: "theme-color", content: "#12110e" },
    ],
    links: [
      { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
      { rel: "stylesheet", href: appCss },
    ],
  }),
  component: () => (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        <IdleWatch />
        <InAppLinks />
        <MenuMusic />
        <Preload />
        <Outlet />
        <FpsMeter />
        <Scripts />
      </body>
    </html>
  ),
});

/** Pauses the decorative loops while nothing can be seen (lib/idle.ts). */
function IdleWatch() {
  useEffect(() => watchIdle(), []);
  return null;
}

/**
 * Every link inside the game changes the page in place (owner, 2026-12-09: "music does not play across menus, cuts out
 * once you are off the title screen"; "most visual assets and the music need to be preloaded"). A plain link reloaded
 * the whole app: the sound engine and its music, and every image and sprite already decoded, were thrown away and made
 * again. Links that open a new tab, download, or leave the game behave as links.
 */
function InAppLinks() {
  const router = useRouter();
  useEffect(() => {
    const click = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target || a.hasAttribute("download") || a.origin !== location.origin) return;
      // Files served beside the app (pictures, music, downloads) are not pages.
      if (/\.[a-z0-9]{2,5}$/i.test(a.pathname)) return;
      e.preventDefault();
      void router.navigate({ href: a.pathname + a.search + a.hash });
    };
    document.addEventListener("click", click);
    return () => document.removeEventListener("click", click);
  }, [router]);
  return null;
}

/** Pages with their own music (a match, a replay, a video being made); every other page is a menu. */
const OWN_MUSIC = ["/play", "/replay", "/export", "/online"];

/**
 * The title theme plays on the title screen and every menu, without starting over between them; a match or a replay
 * plays its own, and the menus pick the theme up again after.
 */
function MenuMusic() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const menu = !OWN_MUSIC.some((p) => path === p || path.startsWith(p + "/"));
  useEffect(() => {
    if (menu) setTitleMusic(true);
  }, [menu]);
  return null;
}

/** The pictures every page draws are loaded and decoded once the first page is up (lib/preload.ts). */
function Preload() {
  useEffect(() => {
    const t = setTimeout(preloadCommon, 1200);
    return () => clearTimeout(t);
  }, []);
  return null;
}
