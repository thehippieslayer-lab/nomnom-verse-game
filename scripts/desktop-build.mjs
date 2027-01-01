// The desktop app's build: the game as a single-page app, the Electron shell bundled with its updater, and a small
// app folder (electron/app) that electron-builder packs into the Windows installer.
//
//   node scripts/desktop-build.mjs            build electron/app
//   node scripts/desktop-build.mjs --pack     and pack it for this machine (a folder, no installer)
//
// NN_UPDATE_TOKEN (the UPDATE_TOKEN secret on GitHub) is written into the app so it can read the private repo's
// Releases; without it the app runs but cannot update. It is never committed: electron/app is generated and ignored.
import { execSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { build } from "esbuild";
import { cardsId, isDevEdition, shellId, stamp } from "./desktop-ids.mjs";

const run = (cmd, env = {}) => execSync(cmd, { stdio: "inherit", env: { ...process.env, ...env } });
const root = JSON.parse(readFileSync("package.json", "utf8"));
// NN_VERSION: the version stamped on this build (scripts/installers.mjs gives each build its own, newer than the last).
if (process.env.NN_VERSION) root.version = process.env.NN_VERSION;

// Which edition this tree builds (src/edition.ts): the dev repository builds the dev edition, "NomNom Verse Dev", its
// own app beside the public one and never updated by itself; a release (scripts/release.mjs) writes that file for the
// public edition.
const dev = isDevEdition();

console.log(`1/3 the game, as a single-page app (${dev ? "the dev edition" : "the public edition"})`);
rmSync("dist", { recursive: true, force: true });
run("npx vite build", { NN_DESKTOP: "1" });

console.log("2/3 the app folder");
rmSync("electron/app", { recursive: true, force: true });
mkdirSync("electron/app", { recursive: true });
cpSync("dist/client", "electron/app/web", { recursive: true });
await build({
  entryPoints: ["electron/main.cjs"],
  bundle: true,
  platform: "node",
  format: "cjs",
  target: "node22",
  external: ["electron", "bufferutil", "utf-8-validate"],
  outfile: "electron/app/main.cjs",
  logLevel: "warning",
});
// The page's one door into the app (the AI logs); a sandboxed preload is a single plain file.
cpSync("electron/preload.cjs", "electron/app/preload.cjs");
writeFileSync(
  "electron/app/package.json",
  JSON.stringify(
    {
      name: dev ? "nomnom-verse-dev" : "nomnom-verse",
      productName: dev ? "NomNom Verse Dev" : "NomNom Verse",
      nnEdition: dev ? "dev" : "public",
      version: root.version,
      description: root.description,
      author: root.author,
      main: "main.cjs",
      // When it was made and what a patch must match (electron/patch.cjs).
      nnBuilt: process.env.NN_BUILT || stamp(),
      nnShell: shellId(),
      nnCards: cardsId("electron/app/web"),
    },
    null,
    2,
  ),
);
const token = dev ? "" : process.env.NN_UPDATE_TOKEN?.trim();
if (token) writeFileSync("electron/app/update-token.json", JSON.stringify({ token }));
console.log(`   version ${root.version}; updates ${dev ? "off (the dev edition never updates itself)" : token ? "on (token baked in)" : "off (no NN_UPDATE_TOKEN)"}`);

if (process.argv.includes("--pack")) {
  console.log("3/3 packing for this machine");
  run("npx electron-builder --dir");
} else console.log("3/3 skipped: pack with electron-builder (CI builds the Windows installer)");
