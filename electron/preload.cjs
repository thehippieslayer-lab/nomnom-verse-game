// The page's one door into the desktop app (owner, 2026-12-04: a full log of what the AI does and why, all the time):
// it can hand over an AI log to keep, and ask to open the folder the logs are in. And (owner, 2026-12-07) a replay's
// video, made in the background (electron/export.cjs): the replay page starts, watches and cancels one; the hidden
// export window gets its job, its pictures, and writes the file. And whether the window is minimized. Nothing else.
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("nnDesktop", {
  saveAiLog: (name, text) => ipcRenderer.invoke("nn:ai-log", String(name), String(text)),
  openAiLogs: () => ipcRenderer.invoke("nn:open-ai-logs"),
  aiLogsFolder: () => ipcRenderer.invoke("nn:ai-logs-folder"),
  exportVideo: (o) => ipcRenderer.invoke("nn:export-start", { record: String(o?.record ?? ""), name: String(o?.name ?? ""), ext: String(o?.ext ?? "mp4"), speed: Number(o?.speed) || 700, sound: { music: Number(o?.sound?.music) || 0, sfx: Number(o?.sound?.sfx) || 0 } }),
  cancelExport: () => ipcRenderer.invoke("nn:export-cancel"),
  exportStatus: () => ipcRenderer.invoke("nn:export-status"),
  showExport: () => ipcRenderer.invoke("nn:export-show"),
  onExportProgress: (fn) => {
    const on = (_e, p) => fn(p);
    ipcRenderer.on("nn:export-progress", on);
    return () => ipcRenderer.removeListener("nn:export-progress", on);
  },
  onWindowState: (fn) => {
    const on = (_e, st) => fn({ minimized: !!st?.minimized });
    ipcRenderer.on("nn:window", on);
    return () => ipcRenderer.removeListener("nn:window", on);
  },
  exportJob: () => ipcRenderer.invoke("nn:export-job"),
  exportGrab: () => ipcRenderer.invoke("nn:export-grab"),
  exportWrite: (position, data) => ipcRenderer.invoke("nn:export-write", Number(position), data),
  exportProgress: (p) => ipcRenderer.send("nn:export-progress", p),
  exportFinish: (r) => ipcRenderer.invoke("nn:export-finish", r),
});
