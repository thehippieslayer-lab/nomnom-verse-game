/**
 * The back of a card: what the other explorer's hand and a face-down card show. The real printed back (owner,
 * 2026-12-07: "find the real card backs"): the pale green field with the NomNom Verse! logo and "© Senpai Studio",
 * from the official Tabletop Simulator version of the game on the Steam Workshop (item 3078906137), the same art as
 * the owner's photo of a card. Served at two sizes, upright and sideways (for Sectors), from public/cards/back/.
 */
export function CardBack({ className = "", large = false, wide = false }: { className?: string; large?: boolean; wide?: boolean }) {
  // A Sector lies sideways on the table, and its back is printed for that (the same art turned a quarter).
  const w = wide ? "-wide" : "";
  return (
    <img
      src={`/cards/back/${large ? "md" : "sm"}${w}.webp`}
      srcSet={`/cards/back/sm${w}.webp ${wide ? 360 : 260}w, /cards/back/md${w}.webp ${wide ? 1035 : 760}w`}
      sizes={large ? "320px" : "120px"}
      alt="Face-down card"
      draggable={false}
      className={`block h-full w-full rounded-[inherit] object-cover ${className}`}
    />
  );
}
