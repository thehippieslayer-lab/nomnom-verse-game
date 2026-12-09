import { useEffect, useRef, type ReactNode } from "react";

/**
 * Every popup in the game (GUI audit 2026-12-07, C2: six hand-built overlays, most ignoring Escape and leaving focus
 * behind them). One behaviour everywhere: it is a dialog to a screen reader, focus moves into it when it opens and goes
 * back to where it was when it closes, Tab stays inside it, Escape and a click (or right-click) on the dimmed backdrop
 * close it.
 */
export function Popup({
  label,
  onClose,
  children,
  className = "",
  z = 70,
  dim = "bg-black/75",
}: {
  /** What a screen reader announces ("Card: Dino Mart", "Playlist"). */
  label: string;
  onClose: () => void;
  children: ReactNode;
  /** Classes for the box inside the backdrop; none for a bare image popup. */
  className?: string;
  z?: number;
  dim?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    const focusables = () =>
      [...(box.current?.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])') ?? [])].filter(
        (e) => !e.hasAttribute("disabled"),
      );
    (focusables()[0] ?? box.current)?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        close.current();
      } else if (e.key === "Tab") {
        const f = focusables();
        if (!f.length) return e.preventDefault();
        const first = f[0]!;
        const last = f[f.length - 1]!;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", key, true);
    return () => {
      document.removeEventListener("keydown", key, true);
      before?.focus?.();
    };
  }, []);

  return (
    <div
      className={`fixed inset-0 flex items-center justify-center p-4 ${dim}`}
      style={{ zIndex: z }}
      onClick={() => close.current()}
      onContextMenu={(e) => (e.preventDefault(), close.current())}
    >
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        className={`max-h-[92dvh] max-w-full outline-none ${className}`}
        onClick={(e) => e.stopPropagation()}
        onContextMenu={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}
