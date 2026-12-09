// Put the installers built by scripts/installers.mjs on a GitHub Release of the clean repository, where people download
// them and installed apps look for updates (owner, 2026-12-09: "Updates can be found on the git until we have better
// infrastructure set up for sending out updates"). Run it only when the owner says to publish. Needs the `gh` CLI,
// signed in with write access to the repository.
//
//   node scripts/publish-installers.mjs "What changed, in a line."
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const REPO = "thehippieslayer-lab/nomnom-verse-game";
const note = process.argv[2];
if (!note) {
  console.error('usage: node scripts/publish-installers.mjs "What changed."');
  process.exit(2);
}
const version = JSON.parse(readFileSync("electron/app/package.json", "utf8")).version;
const files = readdirSync("release").filter((f) => /\.(exe|deb|blockmap|yml)$/.test(f) && f !== "builder-debug.yml" && f !== "builder-effective-config.yaml");
if (!files.length) {
  console.error("publish-installers: nothing in release/ (run node scripts/installers.mjs first)");
  process.exit(2);
}
const gh = (args, input) => execFileSync("gh", args, { encoding: "utf8", input, maxBuffer: 1 << 28 });
const sha = gh(["api", `repos/${REPO}/commits/main`, "--jq", ".sha"]).trim();
const tag = `v${version}`;
const body = `${note}\n\n| File | For |\n|---|---|\n| NomNom-Verse-Setup-….exe | Windows. Windows warns the first time: **More info**, then **Run anyway**. |\n| NomNom-Verse-Ubuntu-….deb | Ubuntu 22.04 or 24.04: double-click it, or \`sudo apt install ./NomNom-Verse-Ubuntu-….deb\`. |\n\nAn early build: if updating ever fails, uninstall and install this one fresh.`;
const rel = JSON.parse(
  gh(["api", "-X", "POST", `repos/${REPO}/releases`, "--input", "-"], JSON.stringify({ tag_name: tag, target_commitish: sha, name: `NomNom Verse ${version}`, body })),
);
console.log(`publish-installers: release ${tag} made (${rel.html_url})`);
for (const f of files) {
  gh(["api", "-X", "POST", "-H", "Content-Type: application/octet-stream", `https://uploads.github.com/repos/${REPO}/releases/${rel.id}/assets?name=${encodeURIComponent(f)}`, "--input", path.join("release", f)]);
  console.log(`  uploaded ${f}`);
}
