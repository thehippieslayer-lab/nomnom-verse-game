# Pixel sprites: the style

Owner, 2026-12-06: "you're going to have to draw new pixel art, you can't slap a filter over the original art". Every
sprite here is drawn by hand, pixel by pixel, as rows of palette letters, looking at the card. Nothing is traced,
sampled or converted from an image by a program.

The sprites are used in the dungeon-map replay (`src/components/replay/DungeonMap.tsx`), shown 2–4x with
`image-rendering: pixelated`, walking the Lanes. `ralph.ts` (Ralph Branch) is the reference: match its look.

## Size, from 2026-12-07 (owner: "up the amount of pixels so you can clearly make out the details without losing too much of the style"; then "yes, this is the size we need to work with")

- **Champions and Nomsters:** 96 rows tall. **Transformations:** about 110. **Bosses:** about 128. Same style: a 1-pixel outline on the silhouette only (inner edges take the part's darkest shade), 2-3 flat shades, light from the top left, facing right in a three-quarter view worked out from the character's 3D form. The map scales every sprite to its slot height, so more pixels means sharper detail, not a bigger figure.
- Owner, 2026-12-07: "get the sprites as close to the actual character as you can".

## HD redraw (2026-12-07, 48 rows; superseded by the size above)

Owner, 2026-12-07: "They need to be closer to the actual characters. Use the full art images when you can. Batch it up
so each one gets proper attention." The characters are redrawn larger, so a face, an outfit and the gear can read as
*that* character, in `hd-XX.ts` files (one batch each), replacing their old sprites:

- **Champions and Nomsters:** 48 rows tall, up to 64 wide. **Transformations:** 56 tall, up to 72 wide. **Bosses:**
  64 tall, up to 88 wide. The map draws each at the same height on screen as before, so the extra pixels are detail.
- **Look at the art first, long and closely.** The full art where there is one, else the card's illustration. Copy
  what makes the character: its proportions (not every character is chibi: keep a tall one tall, a round one round),
  its face (eye shape and colour, the mouth, the expression), its hair or ears, its outfit piece by piece, its colours,
  its weapon or tool, the pose that is its own.
- **Colours** may be picked from the art with an eyedropper (reading a few pixels' colours); every pixel of the sprite
  is still placed by hand. No tracing, no downscaling or converting the art by a program. About 12–24 colours.
- **Check it against the art**, side by side, and redraw what does not match, until someone who knows the card would
  name it at a glance.

The rules below (outline, light, facing right, standing on the bottom row) still hold.

## Size and pose (the first set, 2026-12-06)

- **Champions and Nomsters:** 32 rows tall. 32 wide, wider (up to 48) only for a weapon, wings or a tail that needs it.
- **Bosses:** 48 tall, up to 64 wide. **Transformations:** 40 tall, up to 48 wide.
- **Items, Relics, Events:** 24 x 24 icons, the object alone, centred.
- **Chibi proportions** for people: a big head (about 12–14 rows), a short body; creatures keep their own shape but
  read clearly at small size (exaggerate the silhouette, the horns, the claws, the signature parts).
- **Facing right**, three-quarter or side view. A character stands on its feet: the feet (or lowest part) on the last
  row or the one above, centred, so the bottom centre is where it stands.

## Drawing

- **Outline:** a 1-pixel dark outline round the whole silhouette, always the letter `k` = `#1a1424`. Inner lines in a
  darker shade of the colour beside them, or `k` where a shape needs separating.
- **Shading:** light from the top left. Each material gets a base, a shade (darker, a little more saturated) and, if it
  helps, a highlight. About 8–14 colours a sprite. No dithering noise, no anti-aliasing, no gradients.
- **Faces:** eyes 1–2 pixels wide, dark (`e`) with a 1-pixel white shine where there is room; a mouth only if it says
  something (a grin, fangs, a scream).
- **Read it at 1x:** the silhouette and two or three main colours must say who it is from across the room.
- **What makes it that card:** take it from the art and the printed lines: the weapon or tool (Zoe's rocket launcher,
  Ralph's chainsaw sword, Rain Master's banjo, Kangoroh's boxing gloves), the colours, the species, the gear. Read the
  card text too: an electric dinosaur crackles, a ghost floats, a plant has leaves.

## The format

One `.ts` file a set, exporting `SPRITES: PixelSprite[]` (see `types.ts`):

```ts
{ n: 6, name: "Zoe Branch", pal: { k: "#1a1424", ... }, px: [ "....kk....", ... ] }
```

`n` is the card number. Every row the same width; every letter in `pal` (`.` is clear). A comment above each sprite
says what it shows and why. Check and see them with:

```
node scripts/pixel-sprites.mjs /tmp/sheet.png --only <your-file>.ts
```

It writes `public/pixel/drawn/<n>.png` and a 4x contact sheet; look at the sheet beside the card's art, and redraw until
it reads.
