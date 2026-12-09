/**
 * Exporting a replay as a video, in the background (owner, 2026-12-07: "the recording is a bad way to get video file of
 * the match. How can you turn the replay recording into a video that runs in the background without having to do
 * screen recording?"). The replay page asks; the person picks where to save it; a hidden window of the app's own (never
 * shown, drawn off screen) opens the export page, which plays the match frame by frame on its own clock and encodes it
 * (src/components/replay/exporter.ts). Here: the hidden window, its pictures, the file, the progress, the cancel. It
 * runs at a lower priority than the game, so the game in the main window stays smooth while it works.
 *
 * Only one export at a time, including while the save dialog is open: a second start is refused. The file is written to
 * a sibling temp and renamed into place only if it finishes, so cancelling or an error never deletes a video that was
 * already there.
 */
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const VIDEO = { width: 1920, height: 1080, fps: 30 };
/** The page is laid out at 1280×720 and drawn 1.5 times larger, so the pixel text reads as it does on screen. */
const ZOOM = 1.5;
/** A write past this offset is refused (larger than any match video we would make). */
const MAX_WRITE = 2 * 1024 * 1024 * 1024;

/** Where a video goes unless the person picks another place: Videos\NomNom Verse. */
function defaultFolder(app) {
  let videos;
  try {
    videos = app.getPath("videos");
  } catch {
    videos = path.join(os.homedir(), "Videos");
  }
  return path.join(videos, "NomNom Verse");
}

/** A file name that is only a name (no folders, nothing odd), ending in the format's own extension. */
function safeName(name, ext) {
  const base = String(name ?? "")
    .replace(/\.(mp4|webm)$/i, "")
    .replace(/[^A-Za-z0-9._ -]+/g, "-")
    .replace(/^[-. ]+|[-. ]+$/g, "")
    .slice(0, 120);
  return `${base || "NomNom-Verse-match"}.${ext === "webm" ? "webm" : "mp4"}`;
}

function clamp01(n, fallback) {
  const x = Number(n);
  return Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : fallback;
}

/** Move `tmp` onto `dest`. If `dest` already exists it is moved aside first, and put back if the replace fails. */
function replaceWith(tmp, dest) {
  const bak = `${dest}.nn-old`;
  let had = false;
  try {
    fs.renameSync(dest, bak);
    had = true;
  } catch {
    /* dest was not there */
  }
  try {
    fs.renameSync(tmp, dest);
  } catch (err) {
    if (had) {
      try {
        fs.renameSync(bak, dest);
      } catch {
        /* dest could not be restored */
      }
    }
    throw err;
  }
  if (had) fs.rmSync(bak, { force: true });
}

/**
 * Set it up: `electron` is the electron module, `base()` the game's address, `preload` the page's door, `owner()` the
 * main window.
 */
function setUpExport({ electron, base, preload, owner }) {
  const { app, BrowserWindow, dialog, ipcMain, shell } = electron;
  /** The export running now (one at a time, including during the save dialog), and the last one's state. */
  let job = null;
  let last = null;
  let lastPath = null;

  const tell = (p) => {
    last = { ...p, path: job?.path ?? p.path };
    const w = owner();
    if (w && !w.isDestroyed()) w.webContents.send("nn:export-progress", last);
  };
  const fromJob = (e) => job && job.win && !job.win.isDestroyed() && e.sender === job.win.webContents;
  const fromOwner = (e) => {
    const w = owner();
    return !!(w && !w.isDestroyed() && e.sender === w.webContents);
  };

  function clean(j) {
    if (j.fd != null) {
      try {
        fs.closeSync(j.fd);
      } catch {
        /* already closed */
      }
      j.fd = null;
    }
    if (j.tmp) {
      try {
        fs.rmSync(j.tmp, { force: true });
      } catch {
        /* already gone */
      }
      j.tmp = null;
    }
    if (j.win && !j.win.isDestroyed()) j.win.destroy();
    j.win = null;
  }

  function end(phase, error) {
    const j = job;
    if (!j) return;
    job = null;
    j.canceled = true;
    if (j.fd != null) {
      try {
        fs.closeSync(j.fd);
      } catch {
        /* already closed */
      }
      j.fd = null;
    }
    if (phase === "done" && j.tmp && j.path) {
      try {
        replaceWith(j.tmp, j.path);
        j.tmp = null;
        lastPath = j.path;
      } catch (err) {
        try {
          fs.rmSync(j.tmp, { force: true });
        } catch {
          /* already gone */
        }
        j.tmp = null;
        if (j.win && !j.win.isDestroyed()) j.win.destroy();
        last = { phase: "error", path: j.path, error: `The file could not be saved (${err?.message ?? err}).`, encoder: j.encoder, seconds: (Date.now() - (j.started || Date.now())) / 1000, done: j.done, total: j.total };
        const w = owner();
        if (w && !w.isDestroyed()) w.webContents.send("nn:export-progress", last);
        return;
      }
    } else if (j.tmp) {
      try {
        fs.rmSync(j.tmp, { force: true });
      } catch {
        /* already gone */
      }
      j.tmp = null;
    }
    if (j.win && !j.win.isDestroyed()) j.win.destroy();
    last = { phase, path: j.path, error, encoder: j.encoder, seconds: (Date.now() - (j.started || Date.now())) / 1000, done: j.done, total: j.total };
    const w = owner();
    if (w && !w.isDestroyed()) w.webContents.send("nn:export-progress", last);
  }

  function lockUrl(win) {
    const allow = (url) => {
      const b = base();
      return typeof b === "string" && b.length > 0 && String(url).startsWith(b);
    };
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    win.webContents.on("will-navigate", (e, url) => {
      if (!allow(url)) e.preventDefault();
    });
    win.webContents.on("will-redirect", (e, url) => {
      if (!allow(url)) e.preventDefault();
    });
  }

  ipcMain.handle("nn:export-start", async (e, o) => {
    if (!fromOwner(e)) return { error: "Not the game window." };
    if (job) return { error: "A video is already being made. Wait for it, or cancel it." };
    const rec = String(o?.record ?? "");
    if (!rec) return { error: "No match to export." };
    const ext = o?.ext === "webm" ? "webm" : "mp4";
    const mine = {
      pending: true,
      canceled: false,
      record: rec,
      speed: Number(o?.speed) || 700,
      ext,
      sound: { music: clamp01(o?.sound?.music, 0.35), sfx: clamp01(o?.sound?.sfx, 0.6) },
      started: Date.now(),
      done: 0,
      total: 0,
      encoder: "",
      path: null,
      tmp: null,
      fd: null,
      win: null,
    };
    job = mine;
    try {
      const folder = defaultFolder(app);
      fs.mkdirSync(folder, { recursive: true });
      const { canceled, filePath } = await dialog.showSaveDialog(owner(), {
        title: "Save the match as a video",
        defaultPath: path.join(folder, safeName(o?.name, ext)),
        filters: [ext === "webm" ? { name: "WebM video", extensions: ["webm"] } : { name: "MP4 video", extensions: ["mp4"] }],
      });
      if (mine.canceled || job !== mine) return { canceled: true };
      if (canceled || !filePath) {
        job = null;
        return { canceled: true };
      }
      const file = /\.(mp4|webm)$/i.test(filePath) ? filePath : `${filePath}.${ext}`;
      const tmp = `${file}.nn-part`;
      const fd = fs.openSync(tmp, "w");
      mine.fd = fd;
      mine.tmp = tmp;
      mine.path = file;
      const win = new BrowserWindow({
        show: false,
        width: VIDEO.width / ZOOM,
        height: VIDEO.height / ZOOM,
        useContentSize: true,
        frame: false,
        webPreferences: {
          offscreen: true,
          contextIsolation: true,
          nodeIntegration: false,
          sandbox: true,
          backgroundThrottling: false,
          // Its own storage, and so its own process: lowering its priority never touches the game's window.
          partition: "nn-export",
          preload,
        },
      });
      mine.win = win;
      mine.pending = false;
      win.webContents.setFrameRate(120);
      win.webContents.setZoomFactor(ZOOM);
      win.webContents.on("did-finish-load", () => {
        win.webContents.setZoomFactor(ZOOM);
        if (process.platform === "win32") {
          try {
            os.setPriority(win.webContents.getOSProcessId(), os.constants.priority.PRIORITY_BELOW_NORMAL);
          } catch {
            /* the priority is a nicety; the export works without it */
          }
        }
      });
      win.webContents.on("render-process-gone", (_ev, d) => end("error", `The export stopped (${d.reason}).`));
      lockUrl(win);
      tell({ phase: "starting", path: file });
      win.loadURL(`${base()}/export`).catch((err) => end("error", String(err?.message ?? err)));
      return { path: file };
    } catch (err) {
      if (job === mine) {
        job = null;
        mine.canceled = true;
        clean(mine);
      }
      return { error: String(err?.message ?? err) };
    }
  });

  ipcMain.handle("nn:export-cancel", (e) => {
    if (!fromOwner(e)) return { error: "Not the game window." };
    if (job) end("canceled");
  });
  ipcMain.handle("nn:export-status", () => (job ? { ...last, path: job.path } : last));
  ipcMain.handle("nn:export-show", (e) => {
    if (!fromOwner(e)) return { error: "Not the game window." };
    if (lastPath) shell.showItemInFolder(lastPath);
  });

  // From the hidden window only.
  ipcMain.handle("nn:export-job", (e) => (fromJob(e) ? { record: job.record, speed: job.speed, ext: job.ext, sound: job.sound, ...VIDEO } : null));
  ipcMain.handle("nn:export-grab", async (e) => {
    if (!fromJob(e)) throw new Error("Not the export window.");
    let img = await job.win.webContents.capturePage();
    const size = img.getSize();
    if (size.width !== VIDEO.width || size.height !== VIDEO.height) img = img.resize({ width: VIDEO.width, height: VIDEO.height, quality: "good" });
    return { width: VIDEO.width, height: VIDEO.height, data: img.toBitmap() };
  });
  ipcMain.handle("nn:export-write", (e, position, data) => {
    if (!fromJob(e)) throw new Error("Not the export window.");
    const pos = Number(position);
    if (!Number.isFinite(pos) || pos < 0 || pos > MAX_WRITE) throw new Error("Bad write position.");
    const buf = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
    if (pos + buf.length > MAX_WRITE) throw new Error("Bad write position.");
    let at = 0;
    while (at < buf.length) at += fs.writeSync(job.fd, buf, at, buf.length - at, pos + at);
  });
  ipcMain.on("nn:export-progress", (e, p) => {
    if (!fromJob(e)) return;
    job.done = Number(p?.done) || job.done;
    job.total = Number(p?.total) || job.total;
    if (p?.encoder) job.encoder = String(p.encoder);
    tell({ phase: String(p?.phase ?? "video"), done: job.done, total: job.total, encoder: job.encoder, seconds: (Date.now() - job.started) / 1000 });
  });
  ipcMain.handle("nn:export-finish", (e, r) => {
    if (!fromJob(e)) return;
    if (r?.encoder) job.encoder = String(r.encoder);
    end(r?.ok ? "done" : "error", r?.ok ? undefined : String(r?.error ?? "The export failed."));
  });

  return { busy: () => !!job, cancel: () => job && end("canceled") };
}

module.exports = { setUpExport, safeName, defaultFolder, replaceWith, VIDEO, ZOOM };
