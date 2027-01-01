import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { nitro } from "nitro/vite";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import type { Plugin } from "vite";

/**
 * The song scope's "save to song" (owner, 2026-12-13: "add a save to song button"): dev server only. POST
 * /__scope/save with { key, edits } applies the scope's changes to songs.ts (src/components/scope/saveEdits.ts) and
 * answers what was saved and what was not; the page then reloads with the saved song.
 */
function scopeSave(): Plugin {
  return {
    name: "nn-scope-save",
    apply: "serve",
    configureServer(server) {
      // Our renders for the scope's Recording panel (owner, 2026-12-13: "study the renders instead of running live game
      // output"): the list, and each WAV.
      server.middlewares.use("/__scope/renders", (req, res) => {
        const dir = new URL("./.renders/", import.meta.url);
        const name = decodeURIComponent((req.url ?? "/").replace(/^\//, "").split("?")[0] ?? "");
        try {
          if (!name) {
            const files = existsSync(dir) ? readdirSync(dir).filter((f) => /^song-[\w-]+\.wav$/.test(f)).sort() : [];
            res.setHeader("content-type", "application/json");
            return void res.end(JSON.stringify(files.map((f) => ({ name: f.replace(/^song-|\.wav$/g, ""), url: `/__scope/renders/${f}` }))));
          }
          if (!/^song-[\w-]+\.wav$/.test(name)) return void ((res.statusCode = 404), res.end());
          res.setHeader("content-type", "audio/wav");
          res.end(readFileSync(new URL(name, dir)));
        } catch {
          res.statusCode = 404;
          res.end();
        }
      });
      server.middlewares.use("/__scope/save", (req, res) => {
        if (req.method !== "POST") return void ((res.statusCode = 405), res.end());
        let body = "";
        req.on("data", (c) => (body += c));
        req.on("end", async () => {
          try {
            const { key, edits } = JSON.parse(body);
            const songs = await server.ssrLoadModule("/src/components/game/table/songs.ts");
            const { saveEdits } = await server.ssrLoadModule("/src/components/scope/saveEdits.ts");
            const song = key === "title" ? songs.TITLE_SONG : songs.SONGS[key];
            if (!song) throw new Error(`no song ${key}`);
            const file = new URL("./src/components/game/table/songs.ts", import.meta.url);
            const r = saveEdits(readFileSync(file, "utf8"), String(key), song, edits);
            if (r.saved.length) writeFileSync(file, r.src);
            res.setHeader("content-type", "application/json");
            res.end(JSON.stringify({ saved: r.saved, skipped: r.skipped }));
          } catch (e) {
            res.statusCode = 400;
            res.end(JSON.stringify({ error: (e as Error).message }));
          }
        });
      });
    },
  };
}

// The game is a static, client-side app over a pure rules engine: no server routes, no database, no sign-in.
// The Nitro preset is a placeholder until hosting is chosen (road map S2).
// NN_DESKTOP=1: the desktop app's build. A single-page app with no server (the Electron shell serves the files).
const desktop = process.env.NN_DESKTOP === "1";

export default defineConfig(({ command, isPreview }) => ({
  server: { host: "0.0.0.0", port: 8080, strictPort: true },
  preview: { host: "127.0.0.1", port: 8081, strictPort: true },
  resolve: { tsconfigPaths: true },
  plugins: [scopeSave(), tailwindcss(), tanstackStart(
      desktop
        ? {
            // The shell (for any other address) is drawn at the Lore page's address: "/" then gets its own
            // pre-rendered file. It was /debug until 2026-12-31, when that page was left out of releases and the
            // desktop build of the release stopped ("Failed to fetch /debug"). The address must be a page every
            // release has, and one not in the list below: the page at this address gets no file of its own.
            spa: { enabled: true, maskPath: "/lore" },
            // Each page pre-rendered to its own file, so it hydrates against its own HTML.
            // Only pages this tree has: a release leaves the dev tools' pages out (scripts/release.mjs SKIP), and a
            // page named here without its file stops the build (as /debug did on 2026-12-31).
            pages: ["/", "/play", "/decks", "/replay", "/credits", "/online", "/companion", "/train", "/sandbox", "/rules", "/ai-logs", "/export"]
              .filter((path) => path === "/" || existsSync(`src/routes${path}.tsx`))
              .map((path) => ({ path, prerender: { enabled: true } })),
          }
        : {},
    ), ...(!desktop && (command === "build" || isPreview) ? [nitro({ preset: "vercel" })] : []), viteReact()],
}));
