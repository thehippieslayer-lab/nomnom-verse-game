// Put the installers built by scripts/installers.mjs on a GitHub Release of the clean repository, where people download
// them and installed apps look for updates (owner, 2026-12-09: "Updates can be found on the git until we have better
// infrastructure set up for sending out updates"). Run it only when the owner says to publish. Needs the `gh` CLI,
// signed in with write access to the repository.
//
//   node scripts/publish-installers.mjs "What changed, in a line."     a new Release with the files in release/
//   node scripts/publish-installers.mjs --to v0.1.202612160853         add the files in release/ to that Release
//   ... --dry                                                          say what it would do; GitHub is not touched
//
// One Release carries every platform's installer (2026-12-16): installed apps look for their update file (latest.yml on
// Windows, latest-linux.yml on Ubuntu) on the newest Release only, so a platform whose installer went up on its own
// Release, before another's, would never see an update. The Ubuntu package and the Windows installer are built on
// different machines: the first publishes the Release, the second adds its files to it with --to.
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

const REPO = "thehippieslayer-lab/nomnom-verse-game";
const args = process.argv.slice(2);
const dry = args.includes("--dry");
const toAt = args.indexOf("--to");
const to = toAt >= 0 ? args[toAt + 1] : undefined;
const note = args.find((a, k) => !a.startsWith("--") && (toAt < 0 || k !== toAt + 1));
if (toAt >= 0 && !to?.startsWith("v")) {
  console.error("publish-installers: --to needs a Release tag, like --to v0.1.202612160853");
  process.exit(2);
}
if (!to && !note) {
  console.error('usage: node scripts/publish-installers.mjs "What changed."   or   node scripts/publish-installers.mjs --to <tag>');
  process.exit(2);
}
const version = JSON.parse(readFileSync("electron/app/package.json", "utf8")).version;
const files = readdirSync("release").filter((f) => /\.(exe|deb|blockmap|yml)$/.test(f) && f !== "builder-debug.yml" && f !== "builder-effective-config.yaml");
if (!files.length) {
  console.error("publish-installers: nothing in release/ (run node scripts/installers.mjs first)");
  process.exit(2);
}
const gh = (ghArgs, input) => execFileSync("gh", ghArgs, { encoding: "utf8", input, maxBuffer: 1 << 28 });
if (dry) {
  console.log(to ? `publish-installers (dry): would add to Release ${to}:` : `publish-installers (dry): would make Release v${version} on ${REPO} main, with:`);
  for (const f of files) console.log(`  ${f}`);
  process.exit(0);
}

let rel;
if (to) {
  // The Release another machine made: its files stay, these join them.
  rel = JSON.parse(gh(["api", `repos/${REPO}/releases/tags/${to}`]));
  const have = new Set(rel.assets.map((a) => a.name));
  const clash = files.filter((f) => have.has(f));
  if (clash.length) {
    console.error(`publish-installers: ${to} already has ${clash.join(", ")}; nothing uploaded`);
    process.exit(1);
  }
  console.log(`publish-installers: adding to ${to} (${rel.html_url})`);
} else {
  const sha = gh(["api", `repos/${REPO}/commits/main`, "--jq", ".sha"]).trim();
  const tag = `v${version}`;
  const body = `${note}\n\n| File | For |\n|---|---|\n| NomNom-Verse-Setup-….exe | Windows. Windows warns the first time: **More info**, then **Run anyway**. |\n| NomNom-Verse-Ubuntu-….deb | Ubuntu 22.04 or 24.04: double-click it, or \`sudo apt install ./NomNom-Verse-Ubuntu-….deb\`. |\n\nAn early build: if updating ever fails, uninstall and install this one fresh.`;
  rel = JSON.parse(gh(["api", "-X", "POST", `repos/${REPO}/releases`, "--input", "-"], JSON.stringify({ tag_name: tag, target_commitish: sha, name: `NomNom Verse ${version}`, body })));
  console.log(`publish-installers: release ${tag} made (${rel.html_url})`);
}
for (const f of files) {
  gh(["api", "-X", "POST", "-H", "Content-Type: application/octet-stream", `https://uploads.github.com/repos/${REPO}/releases/${rel.id}/assets?name=${encodeURIComponent(f)}`, "--input", path.join("release", f)]);
  console.log(`  uploaded ${f}`);
}
