// The owner's part of a release, one step at a time (2026-12-30, from the skills comparison,
// docs/nomnom/SKILLS_COMPARE.md idea 5). A cloud session can push the clean repository but cannot build the Windows
// installer (Wine crashes there) or make a GitHub Release, so those steps are the owner's, on their own PC, and until
// now were a paragraph in DESKTOP.md. This walks through them in the clean checkout: it says what each step is for,
// checks what it can, runs the command when the owner agrees, and checks the result before the next.
//
//   node scripts/release-walk.mjs          in the clean checkout (nomnom-verse-game), on the PC that builds
//   node scripts/release-walk.mjs --dry    go through every step and check, but pull, build and publish nothing
//
// It never asks for a token or a password and never prints one. Nothing is published without the word "publish" typed.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";

export const REPO = "thehippieslayer-lab/nomnom-verse-game";

/**
 * The files a build on this platform must leave in release/ for the Release to work: the installer people download,
 * and the update file an installed app reads (latest.yml on Windows, latest-linux.yml on Ubuntu). Returns what is
 * there to upload and what is missing.
 */
export function builtFiles(platform, names) {
  const upload = names.filter((f) => /\.(exe|deb|blockmap|yml)$/.test(f) && f !== "builder-debug.yml" && f !== "builder-effective-config.yaml");
  const need = platform === "win32" ? [[/^NomNom-Verse-Setup-.*\.exe$/, "the Windows installer (.exe)"], [/^latest\.yml$/, "latest.yml, which installed Windows apps read to find the update"]] : [[/^NomNom-Verse-Ubuntu-.*\.deb$/, "the Ubuntu package (.deb)"], [/^latest-linux\.yml$/, "latest-linux.yml, which installed Ubuntu apps read to find the update"]];
  return { upload, missing: need.filter(([re]) => !upload.some((f) => re.test(f))).map(([, what]) => what) };
}

/**
 * Whether these files should make a new Release or join the newest one. One Release carries every platform (installed
 * apps read the newest only), so the machine that builds second adds to the first one's Release: that is the case
 * when the newest Release has installers but none for this platform.
 */
export function releasePlan(platform, newest) {
  if (!newest) return { add: false, why: "There is no Release yet, so this makes the first." };
  const names = (newest.assets ?? []).map((a) => a.name);
  const mine = platform === "win32" ? /\.exe$/ : /\.deb$/, theirs = platform === "win32" ? /\.deb$/ : /\.exe$/;
  if (names.some((f) => theirs.test(f)) && !names.some((f) => mine.test(f))) return { add: true, tag: newest.tag_name, why: `The newest Release, ${newest.tag_name}, has the other platform's installer and none for this one: these files join it, so one Release carries both.` };
  return { add: false, why: `The newest Release, ${newest.tag_name}, already has this platform's installer (or none at all): these files make a new Release.` };
}

async function main() {
  const dry = process.argv.includes("--dry");
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const say = (s = "") => console.log(s);
  let step = 0;
  const head = (title, why) => say(`\n== Step ${++step}: ${title} ==\n${why}`);
  const ask = async (q) => (await rl.question(`${q} `)).trim().toLowerCase();
  const go = async (what) => {
    const a = await ask(`${what} [Enter to go on, s to skip, q to stop]`);
    if (a === "q") {
      say("Stopped. Nothing further was done.");
      process.exit(0);
    }
    return a !== "s";
  };
  const out = (cmd, a) => {
    try {
      return execFileSync(cmd, a, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
    } catch {
      return null; // the command is missing or failed: the caller says what that means
    }
  };
  const live = (cmd, a) => spawnSync(cmd, a, { stdio: "inherit", shell: process.platform === "win32" }).status === 0;
  const stop = (why) => {
    say(`\nCannot go on: ${why}`);
    process.exit(1);
  };

  say(`NomNom Verse: the release steps for this PC${dry ? " (dry: nothing is pulled, built or published)" : ""}.`);

  head("The right folder", "The installers are built from the clean repository, never the dev one: it holds only what builds and runs the game.");
  const remote = out("git", ["remote", "get-url", "origin"]) ?? "";
  if (!existsSync("electron-builder.yml") || !existsSync("scripts/installers.mjs")) stop("this folder has no electron-builder.yml and scripts/installers.mjs. Open a terminal in your checkout of nomnom-verse-game.");
  if (!/nomnom-verse-game/.test(remote)) {
    say(`This folder's origin is ${remote || "not set"}, not nomnom-verse-game.`);
    if (!dry && (await ask("Build from here anyway? [type yes]")) !== "yes") stop("open a terminal in your checkout of nomnom-verse-game.");
  } else say(`This is a checkout of nomnom-verse-game (${process.platform === "win32" ? "Windows: it builds the Windows installer and the Ubuntu package" : "not Windows: it builds the Ubuntu package only"}).`);

  head("The newest release of the game", "The build must be of the commit Claude pushed for this release, with nothing local on top.");
  if (out("git", ["status", "--porcelain"])) say("There are local changes in this folder. A build would include them.\n" + out("git", ["status", "--short"]));
  else say("No local changes.");
  if (!dry && (await go("Fetch from GitHub and fast-forward to it?"))) {
    if (!live("git", ["pull", "--ff-only"])) stop("git could not fast-forward. Tell Claude what it printed.");
  }
  say(`Building from: ${out("git", ["log", "-1", "--format=%h %s"]) ?? "(unknown)"}`);

  head("The tools", "Node builds the game, and the gh command puts the files on GitHub with your own sign-in.");
  const node = process.versions.node;
  say(`Node ${node}${Number(node.split(".")[0]) < 22 ? ": too old, the build needs Node 22 or newer (nodejs.org)" : ""}`);
  if (Number(node.split(".")[0]) < 22) stop("install Node 22 or newer, then run this again.");
  const gh = out("gh", ["--version"]);
  if (!gh) say("The gh command is not installed (cli.github.com). You can still build; publishing will have to be by hand on github.com.");
  else {
    say(gh.split("\n")[0]);
    if (out("gh", ["api", "user", "--jq", ".login"]) === null) say("gh is not signed in. Run: gh auth login   (in another terminal), then come back.");
    else say("gh is signed in.");
  }
  if (!existsSync("node_modules")) {
    say("The packages are not installed here yet.");
    if (!dry && (await go("Install them (npm ci, a few minutes)?")) && !live("npm", ["ci"])) stop("npm ci failed. Tell Claude what it printed.");
  } else say("The packages are installed.");

  head("Updates in the app", "An installed app finds new versions only if a read-only token was given to the build (docs: DESKTOP.md, Updates).");
  say(process.env.NN_UPDATE_TOKEN?.trim() ? "NN_UPDATE_TOKEN is set in this terminal: the app will be able to update itself." : "NN_UPDATE_TOKEN is not set in this terminal: the app will run normally but Help > Check for updates will say it cannot update.\nTo turn updates on, set it in this terminal before building (never paste it into a chat or a file):\n  PowerShell:  $env:NN_UPDATE_TOKEN = \"...\"      bash:  export NN_UPDATE_TOKEN=...");
  await go("Go on to the build?");

  head("Build the installers", "This makes the installer and its update file in the release folder. It takes several minutes and replaces what was there.");
  if (!dry && (await go("Build now (npm run installers)?"))) {
    if (!live("npm", ["run", "installers"])) stop("the build failed. Tell Claude what it printed.");
  }
  const files = existsSync("release") ? readdirSync("release") : [];
  const built = builtFiles(process.platform, files);
  say(built.upload.length ? "In release/, ready to upload:\n  " + built.upload.join("\n  ") : "Nothing to upload in release/.");
  if (built.missing.length) {
    say("Missing: " + built.missing.join("; ") + ".");
    if (!dry) stop("the build did not leave what a Release needs. Tell Claude what the build printed.");
  }

  head("Publish", "The files go on a GitHub Release of nomnom-verse-game, where people download the game and installed apps look for updates.");
  if (!gh) {
    say("Without gh: on github.com open nomnom-verse-game > Releases, and add the files above to the newest Release (or draft a new one).");
    rl.close();
    return;
  }
  let newest = null;
  try {
    newest = JSON.parse(out("gh", ["api", `repos/${REPO}/releases/latest`]) ?? "null");
  } catch {
    newest = null;
  }
  const plan = releasePlan(process.platform, newest?.tag_name ? newest : null);
  say(plan.why);
  let args;
  if (plan.add) args = ["scripts/publish-installers.mjs", "--to", plan.tag];
  else {
    const version = existsSync("electron/app/package.json") ? JSON.parse(readFileSync("electron/app/package.json", "utf8")).version : "?";
    const note = dry ? "What changed." : await rl.question(`One line on what changed in ${version} (it heads the Release page): `);
    args = ["scripts/publish-installers.mjs", note.trim() || "A new build."];
  }
  say("\nWhat publishing would do:");
  live("node", [...args, "--dry"]);
  if (dry) say("\n(dry: stopping here; nothing was published)");
  else if ((await ask("\nType publish to put these on GitHub, anything else to stop:")) === "publish") {
    if (!live("node", args)) stop("publishing failed. Nothing may be half-uploaded: tell Claude what it printed.");
    const after = JSON.parse(out("gh", ["api", `repos/${REPO}/releases/latest`]) ?? "{}");
    const up = new Set((after.assets ?? []).map((a) => a.name));
    const lost = built.upload.filter((f) => !up.has(f));
    say(lost.length ? `Published, but the Release does not list: ${lost.join(", ")}. Tell Claude.` : `Published and checked: ${after.html_url}\nTell Claude the Release is up${process.platform === "win32" ? "" : "; the Windows PC adds its files next"}.`);
  } else say("Not published. The files stay in release/ for when you are ready: run this again and skip the build.");
  rl.close();
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
