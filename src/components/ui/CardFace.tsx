import { cardImage } from "@/data/cards";
import type { CardDef } from "@/engine/types";

/**
 * A card's printed face, large. Sector cards are printed sideways: the scans are stored upright with the text running
 * down the side, so a Sector is turned a quarter turn to read left to right (owner, 2026-12-07: "When viewing a sector
 * card make sure it displays horizontally, that's how they are supposed to be read").
 */
export function CardFace({
  card,
  width,
  size = "md",
  className = "",
}: {
  card: CardDef;
  /** The card's on-screen width in CSS (an upright card's width; a Sector shows that wide and 5/7 as tall). */
  width: string;
  size?: "sm" | "md" | "full";
  className?: string;
}) {
  const src = cardImage(card, size);
  const alt = card.label ?? card.name;
  if (!src) return null;
  if (card.type !== "sector")
    return <img src={src} alt={alt} draggable={false} className={`block rounded-[10px] ${className}`} style={{ width, maxWidth: "100%" }} />;
  return (
    <span className={`relative block overflow-hidden rounded-[10px] ${className}`} style={{ width, maxWidth: "100%", aspectRatio: "7 / 5" }}>
      <img
        src={src}
        alt={alt}
        draggable={false}
        className="absolute left-1/2 top-1/2 max-w-none -translate-x-1/2 -translate-y-1/2 -rotate-90"
        style={{ width: "71.43%" }}
      />
    </span>
  );
}
