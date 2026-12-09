/**
 * Patches for the desktop app (owner, 2026-12-05: "this is still an early build, make a patcher for updates that goes
 * in the artifacts, labelled by date created"). A patch is the game itself (the web build) without the card pictures,
 * a few MB: GitHub Actions builds one on every change to main (Actions > the "desktop" run > Artifacts >
 * NomNom-Verse-Patch-<date>). In the app, Help > Install a patch… takes the downloaded zip as it is.
 *
 * A patch says what it fits: the app's shell (this file, main, preload, the server and the Electron version, as a
 * hash) and its card pictures (a hash). When either differs, the patch cannot change it, and the full installer is
 * needed. The installed app's own files are never changed: the patch goes in the app's data folder, and the local
 * server reads it before the app's own files. A newer installer replaces it.
 */
const fs = require("node:fs");
const path = require("node:path");
const { unzipSync } = require("fflate");

/** "2026-12-05_0041" (UTC) as a date a person reads: "2026-12-05 00:41 UTC". */
const shown = (stamp) => (stamp ? `${stamp.slice(0, 10)} ${stamp.slice(11, 13)}:${stamp.slice(13, 15)} UTC` : "unknown");

/**
 * Read a patch zip: its manifest and its files under web/. The zip may hold the patch at its root (as GitHub's artifact
 * download does) or inside one folder (zipped again by hand).
 */
function readPatch(buf) {
  let entries;
  try {
    entries = unzipSync(new Uint8Array(buf));
  } catch {
    throw new Error("This is not a zip file.");
  }
  const manifests = Object.keys(entries).filter((n) => n === "patch.json" || n.endsWith("/patch.json")).sort((a, b) => a.length - b.length);
  if (!manifests.length) throw new Error("This zip has no patch.json: it is not a NomNom Verse patch.");
  const prefix = manifests[0].slice(0, -"patch.json".length);
  let manifest;
  try {
    manifest = JSON.parse(Buffer.from(entries[manifests[0]]).toString("utf8"));
  } catch {
    throw new Error("The patch's patch.json cannot be read.");
  }
  if (manifest?.app !== "nomnom-verse" || typeof manifest.built !== "string" || typeof manifest.shell !== "string") throw new Error("This is not a NomNom Verse patch.");
  const files = {};
  for (const [name, data] of Object.entries(entries)) {
    if (!name.startsWith(`${prefix}web/`) || name.endsWith("/")) continue;
    const rel = name.slice(`${prefix}web/`.length);
    // Never a path out of the patch's folder.
    if (!rel || rel.split("/").some((p) => p === ".." || p === "" || p.includes("\\") || p.includes(":"))) throw new Error(`The patch holds a file with a bad name: ${name}`);
    files[rel] = data;
  }
  if (!files["_shell.html"]) throw new Error("The patch has no game in it (web/_shell.html is missing).");
  return { manifest, files };
}

/** Whether a patch fits this app; `null` when it does, else why not, for a person. */
function misfit(manifest, app) {
  if (manifest.shell !== app.shell) return `This patch (made ${shown(manifest.built)}) needs a newer app around the game than this one has. Install the full installer made on or after that date (NomNom-Verse-Setup-…).`;
  if (manifest.cards !== app.cards) return `This patch (made ${shown(manifest.built)}) comes with different card pictures, which a patch does not carry. Install the full installer made on or after that date (NomNom-Verse-Setup-…).`;
  return null;
}

/** Write a patch into `root` (the app's data folder's patch folder) and make it the one in use. */
function install(root, patch) {
  const dir = path.join(root, patch.manifest.built.replace(/[^0-9A-Za-z_-]/g, ""));
  fs.rmSync(dir, { recursive: true, force: true });
  for (const [rel, data] of Object.entries(patch.files)) {
    const file = path.join(dir, "web", ...rel.split("/"));
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, data);
  }
  fs.writeFileSync(path.join(dir, "patch.json"), JSON.stringify(patch.manifest, null, 2));
  fs.writeFileSync(path.join(root, "current.json"), JSON.stringify({ dir: path.basename(dir), ...patch.manifest }, null, 2));
  // Only the patch in use is kept.
  for (const old of fs.readdirSync(root)) if (old !== path.basename(dir) && old !== "current.json") fs.rmSync(path.join(root, old), { recursive: true, force: true });
  return dir;
}

/** The patch in use, if it still fits and is newer than the app it patches; else none (and an outdated one goes). */
function current(root, app) {
  let cur;
  try {
    cur = JSON.parse(fs.readFileSync(path.join(root, "current.json"), "utf8"));
  } catch {
    return null;
  }
  const web = path.join(root, String(cur.dir), "web");
  if (misfit(cur, app) || !(cur.built > (app.built ?? "")) || !fs.existsSync(path.join(web, "_shell.html"))) {
    remove(root);
    return null;
  }
  return { manifest: cur, web };
}

function remove(root) {
  fs.rmSync(root, { recursive: true, force: true });
}

module.exports = { readPatch, misfit, install, current, remove, shown };
