// The installers, built on this machine (owner, 2026-12-09: "We need to build our own installers instead of relying on
// github to do it for us"): the Windows installer (NSIS) and the Ubuntu package (.deb), with the latest.yml files an
// installed app reads to find a newer build. Each build gets its own version, 0.1.<UTC date and time>, so every build
// is newer than the one before.
//
//   node scripts/installers.mjs            on Windows both, elsewhere the Ubuntu package (into release/)
//   node scripts/installers.mjs --linux    the Ubuntu package only
//   node scripts/installers.mjs --win      the Windows installer only
//
// The Windows installer is built on a Windows PC. Elsewhere it needs Wine (32- and 64-bit), and Wine crashes in the
// cloud sandbox (2026-12-09), so a build there makes the Ubuntu package only.
//
// Nothing is uploaded: put the files from release/ on a GitHub Release of nomnom-verse-game by hand, or with
// scripts/publish-installers.mjs when the owner says.
import { execSync } from "node:child_process";
import { readdirSync, rmSync } from "node:fs";
import { isDevEdition, editionNames } from "./desktop-ids.mjs";
import { artifactArg } from "./installer-args.mjs";

const args = process.argv.slice(2);
const only = args.includes("--linux") ? "linux" : args.includes("--win") ? "win" : process.platform === "win32" ? null : "linux";
if (only === "linux" && !args.includes("--linux")) console.log("installers: not on Windows, so the Ubuntu package only (build the Windows installer on a Windows PC, or pass --win where Wine works)");
const now = new Date().toISOString(); // 2026-12-09T13:07:44.000Z
const built = now.slice(0, 16).replace(/[-:]/g, "").replace("T", ""); // 202612091307
const version = `0.1.${built}`;
const label = `${now.slice(0, 10)}_${now.slice(11, 16).replace(":", "")}`; // 2026-12-09_1307
const run = (cmd, env = {}) => execSync(cmd, { stdio: "inherit", env: { ...process.env, ...env } });

// The edition this tree builds (src/edition.ts): in the dev repository the dev edition, its own app beside the public
// one (its own id, name, shortcut and program name), so the owner can have both installed for testing.
const dev = isDevEdition();
const names = editionNames(dev);
const q = process.platform === "win32" ? '"' : "'";
const identity = dev ? ` ${q}-c.appId=${names.appId}${q} ${q}-c.productName=${names.product}${q} ${q}-c.nsis.shortcutName=${names.product}${q} ${q}-c.linux.executableName=${names.exe}${q}` : "";
console.log(`installers: ${dev ? "the DEV edition (with the dev tools; never published)" : "the public edition"}, version ${version} (${label} UTC)`);
rmSync("release", { recursive: true, force: true });
run("node scripts/desktop-build.mjs", { NN_VERSION: version });
if (only !== "win") run(`npx electron-builder --linux deb --publish never ${artifactArg("deb", `${names.ubuntu}-${label}`)}${identity}`);
if (only !== "linux") run(`npx electron-builder --win nsis --publish never ${artifactArg("nsis", `${names.setup}-${label}`)}${identity}`);
console.log("installers: in release/\n  " + readdirSync("release").filter((f) => !f.endsWith("-unpacked") && f !== "builder-debug.yml").join("\n  "));
