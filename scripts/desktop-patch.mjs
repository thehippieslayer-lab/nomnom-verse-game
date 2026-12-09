// A patch for the desktop app (electron/patch.cjs): the game's web build without the card pictures, and patch.json
// saying when it was made and what it fits. Written to release/patch/; GitHub Actions uploads that folder as the
// artifact NomNom-Verse-Patch-<date>, which the app's Help > Install a patch… takes as downloaded.
//
//   node scripts/desktop-patch.mjs            build the game, then the patch
//   node scripts/desktop-patch.mjs --no-build use the web build already in dist/client (made with NN_DESKTOP=1)
import { execSync } from "node:child_process";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { cardsId, shellId, stamp } from "./desktop-ids.mjs";

if (!process.argv.includes("--no-build")) {
  rmSync("dist", { recursive: true, force: true });
  execSync("npx vite build", { stdio: "inherit", env: { ...process.env, NN_DESKTOP: "1" } });
}
const out = "release/patch";
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync("dist/client", path.join(out, "web"), { recursive: true, filter: (src) => path.relative("dist/client", src).split(path.sep)[0] !== "cards" });
let commit = "";
try {
  commit = execSync("git rev-parse --short HEAD", { encoding: "utf8" }).trim();
} catch {
  /* not a checkout */
}
const manifest = {
  app: "nomnom-verse",
  built: process.env.NN_BUILT || stamp(),
  version: JSON.parse(readFileSync("package.json", "utf8")).version,
  commit,
  shell: shellId(),
  cards: cardsId("dist/client"),
};
writeFileSync(path.join(out, "patch.json"), JSON.stringify(manifest, null, 2));
console.log(`patch ${manifest.built} (${commit}) in ${out}: shell ${manifest.shell}, cards ${manifest.cards}`);
