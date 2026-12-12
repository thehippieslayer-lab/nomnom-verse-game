// The artifact-name argument for electron-builder, quoted for the shell that runs it. On Windows, execSync runs
// cmd.exe, which does not treat single quotes as quotes: electron-builder got them as part of the argument and stopped
// with "Unknown argument" (fixed in the clean repo first, 2026-12-12). There it takes double quotes, which cmd.exe
// leaves ${ext} alone inside; elsewhere sh would expand ${ext} inside double quotes, so single quotes stay.
export function artifactArg(target, name, platform = process.platform) {
  const q = platform === "win32" ? '"' : "'";
  return `${q}-c.${target}.artifactName=${name}.\${ext}${q}`;
}
