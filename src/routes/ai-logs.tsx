import { Button } from "@/components/ui/button";
import { desktop, downloadText, removeLog, storedLogs, type StoredLog } from "@/data/aiLog";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";

export const Route = createFileRoute("/ai-logs")({ component: AiLogs });

/**
 * The AI logs (owner, 2026-12-04: "a full log of what the AI player does and why, all the time, so we know what it's
 * getting hung up on"). Every match against the AI, or watched, keeps one: each move, the AI's reasons and what it
 * passed over, and the game's lines. The desktop app keeps every match as a file too.
 */
function AiLogs() {
  const [logs, setLogs] = useState<StoredLog[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [folder, setFolder] = useState<string | null>(null);
  useEffect(() => {
    setLogs(storedLogs());
    void desktop()?.aiLogsFolder?.().then(setFolder, () => undefined);
  }, []);
  const shown = logs.find((l) => l.id === open);
  return (
    <main className="mx-auto max-w-5xl p-4 text-[14px]">
      <h1 className="nn-pixel text-lg">AI LOGS</h1>
      <p className="mt-2 text-muted">
        Every match with the AI keeps a log as it goes: each move, why the AI made it (what it expected to change, with the change in its score), the move it planned next, the moves it passed over and by how much, and the game's own lines. This device keeps the last 8 matches.
        {folder ? ` The desktop app also keeps every match as a file in ${folder}.` : ""}
      </p>
      {folder && (
        <Button className="mt-2" variant="ghost" onClick={() => void desktop()?.openAiLogs?.()}>
          Open the folder
        </Button>
      )}
      {logs.length === 0 && <p className="mt-4">No logs yet: play a match against the AI.</p>}
      <ul className="mt-4 space-y-1">
        {logs.map((l) => (
          <li key={l.id} className="flex flex-wrap items-center gap-2 border-b border-line/50 py-1">
            <button type="button" className="text-left underline" onClick={() => setOpen(open === l.id ? null : l.id)}>
              {l.title}
            </button>
            <span className="text-muted text-[12px]">{Math.round(l.text.length / 1024)} KB</span>
            <span className="ml-auto flex gap-2">
              <Button variant="ghost" onClick={() => downloadText(`nomnom-ai-log ${l.title}.md`, l.text)}>
                Download
              </Button>
              <Button
               
                variant="ghost"
                onClick={() => {
                  removeLog(l.id);
                  setLogs(storedLogs());
                }}
              >
                Delete
              </Button>
            </span>
          </li>
        ))}
      </ul>
      {shown && <pre className="mt-4 max-h-[70vh] overflow-auto whitespace-pre-wrap rounded border border-line p-3 text-[12px]">{shown.text}</pre>}
    </main>
  );
}
