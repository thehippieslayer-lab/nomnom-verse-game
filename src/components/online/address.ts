// The online server's address as a person types it (kept apart from net.ts so tests can load it).
/**
 * An address as a person types it, as a WebSocket address: "192.168.1.5", "192.168.1.5:8787", "http://host:8787",
 * "https://example.com" or "wss://example.com/ws" (a computer hosting from the desktop app listens on 8787).
 */
export function normalizeServer(input: string): string {
  let v = input.trim();
  if (!v) return "";
  if (/^https?:\/\//i.test(v)) v = v.replace(/^http/i, "ws");
  if (!/^wss?:\/\//i.test(v)) v = `ws://${v}`;
  try {
    const u = new URL(v);
    if (!u.port && u.protocol === "ws:" && /^[\d.]+$|^localhost$/.test(u.hostname)) u.port = "8787";
    if (u.pathname === "/" || u.pathname === "") u.pathname = "/ws";
    return u.toString().replace(/\/$/, "");
  } catch {
    return v;
  }
}
