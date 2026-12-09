import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { nitro } from "nitro/vite";

// The game is a static, client-side app over a pure rules engine: no server routes, no database, no sign-in.
// The Nitro preset is a placeholder until hosting is chosen (road map S2).
// NN_DESKTOP=1: the desktop app's build. A single-page app with no server (the Electron shell serves the files).
const desktop = process.env.NN_DESKTOP === "1";

export default defineConfig(({ command, isPreview }) => ({
  server: { host: "0.0.0.0", port: 8080, strictPort: true },
  preview: { host: "127.0.0.1", port: 8081, strictPort: true },
  resolve: { tsconfigPaths: true },
  plugins: [tailwindcss(), tanstackStart(
      desktop
        ? {
            // The shell (for any other address) is the debug console's: "/" then gets its own pre-rendered file.
            spa: { enabled: true, maskPath: "/debug" },
            // Each page pre-rendered to its own file, so it hydrates against its own HTML.
            pages: ["/", "/play", "/decks", "/replay", "/credits", "/online", "/train", "/sandbox", "/rules", "/ai-logs", "/export"].map((path) => ({ path, prerender: { enabled: true } })),
          }
        : {},
    ), ...(!desktop && (command === "build" || isPreview) ? [nitro({ preset: "vercel" })] : []), viteReact()],
}));
