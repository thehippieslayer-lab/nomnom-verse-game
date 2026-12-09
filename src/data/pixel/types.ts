/** A hand-drawn pixel sprite: `px` rows of palette letters ("." clear), `pal` letter to colour (#rrggbb). */
export type PixelSprite = { n: number; name: string; pal: Record<string, string>; px: string[] };
