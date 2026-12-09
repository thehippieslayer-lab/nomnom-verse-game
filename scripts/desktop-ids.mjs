// What a desktop patch must match in the installed app (electron/patch.cjs): the shell around the game, and the card
// pictures. Both as short hashes, the same in the installer's build and the patch's.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

const sha = (parts) => {
  const h = createHash("sha256");
  for (const p of parts) h.update(p).update("\0");
  return h.digest("hex").slice(0, 12);
};

/** The shell (line ends made the same, as a Windows checkout writes CRLF): the Electron side's own files, and the versions of Electron and its updater. */
export function shellId() {
  const lock = JSON.parse(readFileSync("package-lock.json", "utf8"));
  const v = (n) => lock.packages?.[`node_modules/${n}`]?.version ?? "?";
  return sha([...["main.cjs", "preload.cjs", "serve.cjs", "patch.cjs", "export.cjs"].map((f) => readFileSync(path.join("electron", f), "utf8").replace(/\r\n/g, "\n")), `electron ${v("electron")}`, `updater ${v("electron-updater")}`, `fflate ${v("fflate")}`]);
}

/** The card pictures, every file under cards/ of a web build. */
export function cardsId(web) {
  const files = [];
  const walk = (d) => {
    for (const f of readdirSync(d).sort()) {
      const p = path.join(d, f);
      if (statSync(p).isDirectory()) walk(p);
      else files.push(p);
    }
  };
  walk(path.join(web, "cards"));
  return sha(files.flatMap((f) => [path.relative(web, f).split(path.sep).join("/"), readFileSync(f)]));
}

/** When this build was made, UTC, as it labels files: "2026-12-05_0041". */
export const stamp = (d = new Date()) => d.toISOString().slice(0, 16).replace("T", "_").replace(":", "");
