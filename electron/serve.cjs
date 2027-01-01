/**
 * The desktop app's local server: the game's static files from inside the app, on a private port of 127.0.0.1. Any
 * path that is not a file is a page of the single-page app, so its shell answers. Nothing outside the folder is served.
 */
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".txt": "text/plain; charset=utf-8",
};

/** The game's files, from inside the app. Any path that is not a file is a page of the app: its shell answers. */
/** The request handler alone, for a server that also does other work (the online server). */
function handler(WEB) {
  // Several folders: the first with the file answers (a desktop patch, then the app's own files).
  const roots = (Array.isArray(WEB) ? WEB : [WEB]).map((r) => path.resolve(r));
  const isFile = (f) => fs.existsSync(f) && fs.statSync(f).isFile();
  return (req, res) => {
    let rel;
    try {
      rel = decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname);
    } catch {
      res.writeHead(400).end();
      return;
    }
    let target = null;
    for (const root of roots) {
      const file = path.normalize(path.join(root, rel));
      // Never outside the game's folder.
      if (!(file.startsWith(root + path.sep) || file === root)) continue;
      // A file; else a page pre-rendered to its own folder.
      const page = path.join(file, "index.html");
      target = isFile(file) ? file : isFile(page) ? page : null;
      if (target) break;
    }
    // Else the app's shell.
    target ??= roots.map((r) => path.join(r, "_shell.html")).find(isFile) ?? path.join(roots[0], "_shell.html");
    res.writeHead(200, {
      "Content-Type": TYPES[path.extname(target).toLowerCase()] ?? "application/octet-stream",
      "Cache-Control": target.endsWith(".html") ? "no-cache" : "max-age=31536000, immutable",
    });
    fs.createReadStream(target).pipe(res);
  };
}

/**
 * `port`: the port to ask for first. A page's saved data (decks, settings, a match in progress) belongs to its address,
 * port included, so an app that took any free port each time came back to empty storage at every start (found
 * 2026-12-31). The app asks for its own fixed port and takes any free one only if that is in use.
 */
function serve(WEB, port = 0) {
  return new Promise((resolve) => {
    const server = http.createServer(handler(WEB));
    server.once("error", () => {
      const spare = http.createServer(handler(WEB));
      spare.listen(0, "127.0.0.1", () => resolve(spare.address().port));
    });
    server.listen(port, "127.0.0.1", () => resolve(server.address().port));
  });
}

module.exports = { serve, handler };
