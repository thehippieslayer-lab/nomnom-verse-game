/**
 * A backdrop for each of NomNom's six regions, painted from its Sector cards (docs/nomnom/VIBE.md): pixel art drawn
 * once at 320×180 and scaled up with hard pixels. The table shows the region where the fighting is, and fades from one
 * to the next as the Parties move. Decoration only: it never takes a tap.
 *
 * - Mt. City: a neon skyline at night, a rogue mecha between the towers, a rain-wet street.
 * - The Hunger: giant trunks, a toxic swamp, red roots, the grove's glow, a long-neck dinosaur.
 * - Sunken Harbor: the sea at dusk, the market pier, a red ship in a kraken's grip, a kaiju wave.
 * - Northern Frost: an aurora, snowy peaks, the Northstar wall and its orb, an ice cave.
 * - The Spine: jagged purple peaks, Drakkenspear's skeleton, lightning in the chasm, a volcano.
 * - Lost Sands: a striped sun, dunes, cacti, a serpent's skeleton and ruins, the oasis crystal.
 */
import { REGIONS, type RegionId } from "@/data/regions";
import { useEffect, useRef, useState } from "react";

const W = 320;
const H = 180;
type Ctx = CanvasRenderingContext2D;

function rnd(seed: number) {
  let x = seed;
  return () => {
    x = (x * 1103515245 + 12345) & 0x7fffffff;
    return x / 0x7fffffff;
  };
}
const R = (c: Ctx, col: string, x: number, y: number, w: number, h: number) => {
  c.fillStyle = col;
  c.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
};
const disc = (c: Ctx, col: string, cx: number, cy: number, r: number) => {
  c.fillStyle = col;
  for (let dy = -r; dy <= r; dy++) {
    const h = Math.floor(Math.sqrt(r * r - dy * dy));
    c.fillRect(Math.round(cx - h), Math.round(cy + dy), h * 2, 1);
  }
};
const poly = (c: Ctx, col: string, pts: number[][]) => {
  c.fillStyle = col;
  c.beginPath();
  pts.forEach(([x, y], k) => (k ? c.lineTo(x!, y!) : c.moveTo(x!, y!)));
  c.closePath();
  c.fill();
};
/** A sky in stepped bands, top to bottom. */
const bands = (c: Ctx, cols: string[], to: number) => cols.forEach((col, k) => R(c, col, 0, (k * to) / cols.length, W, to / cols.length + 1));
const stars = (c: Ctx, r: () => number, n: number, maxY: number, col = "#dfe9ff") => {
  for (let k = 0; k < n; k++) R(c, col, r() * W, r() * maxY, 1, 1);
};
/** A striped 80s sun. */
const sun = (c: Ctx, cx: number, cy: number, rad: number, cols: [string, string, string]) => {
  for (let y = -rad; y <= rad; y++) {
    if (y > 0 && (y + rad) % 6 < 2) continue;
    const h = Math.floor(Math.sqrt(rad * rad - y * y));
    R(c, y < -rad / 3 ? cols[0] : y < rad / 4 ? cols[1] : cols[2], cx - h, cy + y, h * 2, 1);
  }
};
const ptero = (c: Ctx, col: string, x: number, y: number) => {
  R(c, col, x - 4, y, 4, 1);
  R(c, col, x + 1, y, 4, 1);
  R(c, col, x - 6, y - 1, 2, 1);
  R(c, col, x + 5, y - 1, 2, 1);
  R(c, col, x, y, 1, 2);
};
const frond = (c: Ctx, col: string, x0: number, y0: number, dir: number, len: number) => {
  c.fillStyle = col;
  for (let k = 0; k < len; k++) {
    const x = x0 + dir * k;
    const y = y0 - Math.floor((k * k) / (len * 0.9));
    c.fillRect(x, y, 2, 2);
    if (k % 3 === 0) {
      c.fillRect(x - dir * 2, y - 3, 2, 3);
      c.fillRect(x + dir, y + 2, 2, 3);
    }
  }
};

function city(c: Ctx) {
  const r = rnd(3);
  bands(c, ["#0a0824", "#0e0b2e", "#130f3a", "#191446", "#221a52", "#2d1f5c", "#3a2263", "#4a2466"], 120);
  stars(c, r, 50, 60);
  disc(c, "#f4ead2", 262, 30, 10);
  disc(c, "#0e0b2e", 266, 27, 9);
  // Far skyline.
  for (let x = 0; x < W; x += 9) {
    const h = 30 + Math.floor(r() * 40);
    R(c, "#1a1440", x, 120 - h, 9, h + 60);
  }
  // A rogue mecha between the towers (Magicorp's), one red eye.
  R(c, "#140f33", 196, 46, 22, 40);
  R(c, "#140f33", 200, 36, 14, 12);
  R(c, "#140f33", 188, 56, 8, 26);
  R(c, "#140f33", 218, 56, 8, 26);
  R(c, "#ff3b3b", 206, 41, 4, 2);
  R(c, "#ff8a8a", 207, 41, 2, 1);
  // Near towers with neon windows.
  const towers = [[0, 46, 26], [24, 30, 20], [46, 62, 22], [70, 40, 18], [90, 70, 26], [118, 52, 20], [140, 82, 30], [230, 58, 22], [254, 36, 26], [282, 66, 20], [302, 48, 18]];
  for (const [x, top, w] of towers) {
    R(c, "#1d1747", x!, top!, w!, 150 - top!);
    R(c, "#2a2163", x!, top!, 2, 150 - top!);
    for (let y = top! + 5; y < 140; y += 6) for (let xx = x! + 4; xx < x! + w! - 3; xx += 4) if (r() < 0.5) R(c, ["#ff4fa3", "#5fe3ff", "#ffe27a", "#8bd448"][Math.floor(r() * 4)]!, xx, y, 2, 2);
  }
  // Neon signs: Dino Mart's pink, Zoe's Garage's cyan.
  R(c, "#ff4fa3", 26, 52, 16, 5);
  R(c, "#ffd1ea", 28, 54, 12, 1);
  R(c, "#5fe3ff", 256, 50, 22, 4);
  R(c, "#d6fbff", 258, 51, 18, 1);
  R(c, "#ffe27a", 120, 64, 12, 3);
  // The street, wet with rain: reflections.
  R(c, "#0d0a24", 0, 150, W, 30);
  for (let k = 0; k < 40; k++) R(c, ["#ff4fa3", "#5fe3ff", "#ffe27a"][k % 3]!, r() * W, 152 + r() * 26, 3 + r() * 6, 1);
  c.fillStyle = "rgba(150, 170, 255, 0.35)";
  for (let k = 0; k < 90; k++) c.fillRect(Math.floor(r() * W), Math.floor(r() * 150), 1, 4);
}

function jungle(c: Ctx) {
  const r = rnd(5);
  bands(c, ["#0a2230", "#0c2a33", "#0f3338", "#123d3b", "#15473d", "#1a523f"], 110);
  // Rain Master's rain, faint.
  c.fillStyle = "rgba(140, 210, 255, 0.25)";
  for (let k = 0; k < 60; k++) c.fillRect(Math.floor(r() * W), Math.floor(r() * 100), 1, 3);
  // Far canopy.
  for (let k = 0; k < 60; k++) disc(c, ["#103a37", "#134540", "#165045"][k % 3]!, r() * W, 70 + r() * 30, 8 + Math.floor(r() * 10));
  // Giant trunks.
  for (const [x, w] of [[30, 14], [120, 10], [236, 16], [292, 12]] as const) {
    R(c, "#1b2a22", x, 40, w, 120);
    R(c, "#24382c", x + 2, 40, 2, 120);
  }
  // The grove's yellow glow (Grove of Silence).
  for (const [rad, a] of [[34, 0.1], [22, 0.16], [12, 0.24]] as const) {
    c.fillStyle = `rgba(255, 226, 122, ${a})`;
    for (let dy = -rad; dy <= rad; dy++) {
      const h = Math.floor(Math.sqrt(rad * rad - dy * dy));
      c.fillRect(186 - h, 92 + dy, h * 2, 1);
    }
  }
  // Near canopy.
  for (let k = 0; k < 50; k++) disc(c, ["#1b6655", "#237a5a", "#2f8a4a", "#14524a"][k % 4]!, r() * W, 104 + r() * 26, 6 + Math.floor(r() * 9));
  for (let k = 0; k < 80; k++) R(c, "#4da348", r() * W, 98 + r() * 30, 2, 1);
  // A long-neck dinosaur.
  const d = "#0c2622";
  R(c, d, 86, 108, 30, 14);
  R(c, d, 110, 92, 6, 18);
  R(c, d, 112, 82, 5, 12);
  R(c, d, 114, 78, 11, 6);
  R(c, d, 66, 112, 22, 4);
  R(c, "#ffe27a", 122, 79, 1, 1);
  // The toxic swamp, red roots across it.
  R(c, "#2f7a2e", 0, 138, W, 14);
  R(c, "#3f9e3a", 0, 140, W, 10);
  for (let k = 0; k < 24; k++) R(c, "#8bd448", r() * W, 141 + r() * 8, 6 + r() * 8, 1);
  for (let k = 0; k < 9; k++) {
    const x = 10 + k * 36;
    for (let s = 0; s < 22; s++) R(c, "#a8323c", x + s, 136 + Math.round(Math.sin(s / 4 + k) * 3), 2, 2);
  }
  R(c, "#081a14", 0, 152, W, 28);
  c.fillStyle = "#0c241a";
  for (let k = 0; k < 9; k++) frond(c, "#0c241a", 4 + k * 6, 178, 1, 24 + k * 3);
  for (let k = 0; k < 9; k++) frond(c, "#0c241a", 316 - k * 6, 178, -1, 24 + k * 3);
  // Vines.
  for (let k = 0; k < 8; k++) {
    const x = 12 + k * 40;
    const len = 18 + ((k * 13) % 30);
    for (let y = 0; y < len; y++) R(c, "#0f3520", x + Math.round(Math.sin(y / 4 + k) * 1.5), y, 1, 1);
    R(c, "#2f8a4a", x - 1, len, 3, 2);
  }
}

function water(c: Ctx) {
  const r = rnd(9);
  bands(c, ["#16304f", "#1d3a58", "#2c4560", "#4b5062", "#7a5a5a", "#b4684c", "#e0864a"], 100);
  sun(c, 150, 92, 20, ["#ffe27a", "#ffb347", "#ff7a2e"]);
  for (const [x, y] of [[60, 24], [80, 18], [236, 30]] as const) ptero(c, "#16304f", x, y);
  // The sea, with the sun's reflection.
  R(c, "#1b3f6b", 0, 100, W, 80);
  R(c, "#163559", 0, 120, W, 60);
  R(c, "#0e2442", 0, 150, W, 30);
  for (let y = 102; y < 140; y += 3) R(c, "#ffb347", 150 - (y - 96) * 0.6, y, (y - 96) * 1.2, 1);
  for (let k = 0; k < 50; k++) R(c, "#3f78b0", r() * W, 102 + r() * 60, 3, 1);
  // Dock City Market: a pier with stalls and lanterns.
  R(c, "#3a2418", 0, 112, 92, 6);
  for (let x = 4; x < 92; x += 12) R(c, "#2a1810", x, 118, 3, 20);
  for (const [x, col] of [[6, "#b8323a"], [30, "#3f8a3a"], [54, "#e0864a"]] as const) {
    R(c, "#5a3a26", x, 96, 20, 16);
    R(c, col, x - 2, 92, 24, 5);
    R(c, "#ffe27a", x + 8, 102, 3, 3);
  }
  // The Dockside Kraken: a red ship in tentacles.
  poly(c, "#b8323a", [[176, 120], [212, 120], [206, 130], [182, 130]]);
  R(c, "#5a3020", 192, 92, 2, 28);
  R(c, "#f4ead2", 194, 94, 12, 14);
  R(c, "#f4ead2", 182, 98, 10, 10);
  for (const [x, h] of [[170, 26], [216, 30], [224, 20], [164, 18]] as const) {
    for (let y = 0; y < h; y++) R(c, "#8a2a4a", x + Math.round(Math.sin(y / 3) * 3), 132 - y, 3, 1);
    R(c, "#c24a6a", x, 132 - h, 3, 2);
  }
  // A kaiju rising in a great wave (Tsunomigator).
  poly(c, "#2f6aa8", [[246, 140], [262, 96], [290, 80], [320, 84], [320, 140]]);
  poly(c, "#d9f0ff", [[262, 96], [290, 80], [300, 82], [284, 90]]);
  R(c, "#0f2236", 284, 70, 24, 16);
  R(c, "#0f2236", 278, 76, 8, 5);
  for (let s = 0; s < 4; s++) R(c, "#0f2236", 290 + s * 5, 64 - (s % 2) * 3, 3, 8);
  R(c, "#5fe3ff", 288, 74, 2, 2);
  R(c, "#5fe3ff", 294, 74, 2, 2);
}

function tundra(c: Ctx) {
  const r = rnd(13);
  bands(c, ["#070f26", "#0a1530", "#0e1d3f", "#13284d", "#1a3560", "#22436f"], 110);
  stars(c, r, 70, 70);
  // The aurora: wavy bands of green, cyan and pink.
  for (const [base, col, ph] of [[30, "rgba(139, 255, 160, 0.45)", 0], [38, "rgba(95, 227, 255, 0.4)", 1.5], [46, "rgba(255, 120, 220, 0.3)", 3]] as const) {
    c.fillStyle = col;
    for (let x = 0; x < W; x++) c.fillRect(x, base + Math.round(Math.sin(x / 22 + ph) * 8), 1, 6 + Math.round(Math.sin(x / 9 + ph) * 2));
  }
  // Snowy peaks.
  poly(c, "#3a5a8a", [[0, 120], [30, 70], [60, 96], [96, 60], [130, 100], [170, 76], [210, 104], [250, 64], [290, 92], [320, 74], [320, 130], [0, 130]]);
  for (const [x, y] of [[30, 70], [96, 60], [170, 76], [250, 64], [320, 74]] as const) poly(c, "#e8f6ff", [[x - 8, y + 10], [x, y], [x + 8, y + 10]]);
  // The Northstar Barrier: a great wall with a glowing orb.
  R(c, "#7fb8f0", 0, 108, W, 22);
  R(c, "#9fd4ff", 0, 108, W, 3);
  for (let x = 0; x < W; x += 16) R(c, "#5f94cc", x, 111, 1, 19);
  R(c, "#7fb8f0", 146, 82, 28, 26);
  for (const [rad, a] of [[22, 0.12], [14, 0.2], [8, 0.35]] as const) {
    c.fillStyle = `rgba(191, 244, 255, ${a})`;
    for (let dy = -rad; dy <= rad; dy++) {
      const h = Math.floor(Math.sqrt(rad * rad - dy * dy));
      c.fillRect(160 - h, 76 + dy, h * 2, 1);
    }
  }
  disc(c, "#bff4ff", 160, 76, 6);
  disc(c, "#ffffff", 160, 76, 3);
  // Ice spires and the snowfield.
  for (const [x, top, w] of [[40, 96, 10], [70, 104, 8], [228, 98, 10], [268, 104, 8]] as const) {
    poly(c, "#a8d8ff", [[x, 132], [x + w / 2, top], [x + w, 132]]);
    poly(c, "#e8f6ff", [[x + w / 2, top], [x + w / 2 + 1, top + 5], [x + w / 2 + 1, 130]]);
  }
  R(c, "#d9f0ff", 0, 130, W, 50);
  R(c, "#bfe2fb", 0, 146, W, 34);
  // An ice cave framing the near edge (Slippery Caverns).
  poly(c, "#2a4a78", [[0, 0], [60, 0], [36, 30], [20, 80], [12, 180], [0, 180]]);
  poly(c, "#2a4a78", [[320, 0], [262, 0], [288, 34], [300, 90], [306, 180], [320, 180]]);
  for (let k = 0; k < 10; k++) poly(c, "#a8d8ff", [[40 + k * 26, 0], [44 + k * 26, 10 + (k % 3) * 6], [48 + k * 26, 0]]);
  c.fillStyle = "#ffffff";
  for (let k = 0; k < 120; k++) c.fillRect(Math.floor(r() * W), Math.floor(r() * H), 1, 1);
}

function mountain(c: Ctx) {
  const r = rnd(17);
  bands(c, ["#120f2a", "#1a1638", "#241d48", "#2f2558", "#3d2c66", "#5a3470", "#7a3c6e"], 120);
  stars(c, r, 30, 50);
  // A storm cloud and lightning into the chasm (Lightning Jaw Chasm).
  R(c, "#2c2a55", 186, 14, 60, 10);
  R(c, "#3a3870", 196, 10, 40, 6);
  for (const [x, y] of [[214, 24], [210, 34], [216, 34], [208, 48], [214, 48], [206, 62]] as const) R(c, "#5fe3ff", x, y, 3, 10);
  R(c, "#eaffff", 211, 30, 1, 30);
  // Far peaks, pink-lit.
  poly(c, "#4c3a7a", [[0, 120], [26, 62], [44, 80], [70, 44], [94, 76], [120, 58], [150, 90], [180, 66], [204, 96], [236, 70], [262, 52], [290, 84], [320, 60], [320, 130], [0, 130]]);
  for (const [x, y] of [[70, 44], [262, 52], [26, 62]] as const) poly(c, "#d6a8ee", [[x - 6, y + 8], [x, y], [x + 6, y + 8]]);
  // Drakkenspear Peak: one part mountain, one part ancient skeleton.
  poly(c, "#3b2f6b", [[90, 140], [130, 40], [170, 140]]);
  for (let k = 0; k < 6; k++) {
    const y = 64 + k * 12;
    R(c, "#efe2c8", 118 - k * 3, y, 10 + k * 2, 2);
    R(c, "#efe2c8", 132, y, 10 + k * 2, 2);
  }
  R(c, "#efe2c8", 128, 40, 4, 90);
  R(c, "#efe2c8", 124, 32, 12, 9);
  R(c, "#1a1638", 126, 35, 3, 3);
  R(c, "#1a1638", 131, 35, 3, 3);
  // A volcano with lava and smoke.
  poly(c, "#2f2558", [[220, 140], [252, 96], [262, 96], [292, 140]]);
  R(c, "#ff5a1f", 252, 96, 10, 2);
  R(c, "#ffb347", 254, 95, 6, 1);
  for (let k = 0; k < 30; k++) R(c, "#ff5a1f", 256 + Math.round(Math.sin(k / 4) * 3) + Math.floor(k / 6), 98 + k, 2, 1);
  for (let k = 0; k < 7; k++) R(c, "rgba(110, 96, 150, 0.8)", 250 + k * 3, 88 - k * 7, 8 + k, 5);
  // The chasm's jaw and falling rocks (Rockslide Pass).
  R(c, "#1c1636", 0, 138, W, 42);
  poly(c, "#120e26", [[180, 138], [196, 180], [232, 180], [244, 138]]);
  for (let k = 0; k < 6; k++) poly(c, "#efe2c8", [[184 + k * 9, 138], [187 + k * 9, 148], [190 + k * 9, 138]]);
  for (let k = 0; k < 12; k++) disc(c, "#5a4796", 20 + r() * 150, 120 + r() * 18, 2 + Math.floor(r() * 3));
  for (const [x, y] of [[40, 30], [60, 22], [300, 40]] as const) ptero(c, "#120f2a", x, y);
}

function desert(c: Ctx) {
  const r = rnd(21);
  bands(c, ["#2b1f45", "#3b2a4f", "#5a3657", "#8a4a5a", "#c06a5a", "#e8915a", "#f6b46a"], 110);
  stars(c, r, 20, 30, "#ffe9c8");
  sun(c, 220, 86, 30, ["#fff0a0", "#ffb347", "#ff7a2e"]);
  // Far dunes.
  poly(c, "#d79a64", [[0, 112], [40, 100], [90, 108], [140, 96], [200, 110], [260, 98], [320, 106], [320, 130], [0, 130]]);
  // A serpent's skeleton arching out of the sand (Serpent's Ruins).
  for (let k = 0; k <= 40; k++) {
    const t = k / 40;
    const x = 40 + t * 120;
    const y = 120 - Math.sin(t * Math.PI) * 50;
    R(c, "#f1e2c2", x, y, 4, 4);
    if (k % 3 === 0) {
      R(c, "#f1e2c2", x, y + 4, 1, 7);
      R(c, "#f1e2c2", x + 3, y + 4, 1, 7);
    }
  }
  R(c, "#f1e2c2", 158, 112, 12, 8);
  R(c, "#5a3657", 164, 114, 2, 2);
  // Broken pillars.
  for (const [x, h] of [[184, 26], [194, 16], [204, 30], [280, 22]] as const) {
    R(c, "#b9824f", x, 132 - h, 7, h);
    R(c, "#8a5a33", x, 132 - h, 7, 2);
    R(c, "#d8a46c", x + 1, 132 - h + 2, 1, h - 2);
  }
  // Near dunes.
  poly(c, "#e8b77a", [[0, 140], [60, 122], [130, 136], [200, 124], [270, 138], [320, 126], [320, 180], [0, 180]]);
  poly(c, "#f6d39a", [[60, 122], [80, 126], [70, 128]]);
  // Gemstone Oasis: water and a pink crystal, palms.
  R(c, "#3fa0c8", 236, 146, 50, 8);
  R(c, "#9fe0ff", 240, 147, 18, 1);
  poly(c, "#ff9ad5", [[256, 146], [262, 126], [268, 146]]);
  poly(c, "#ffd1ea", [[262, 126], [264, 134], [262, 144]]);
  for (const x of [232, 290]) {
    R(c, "#6a4a2a", x, 124, 3, 24);
    for (let k = 0; k < 4; k++) {
      R(c, "#3f8a3a", x - 10 + k, 122 + k, 10, 2);
      R(c, "#3f8a3a", x + 3, 122 + k, 10 - k, 2);
    }
  }
  // Cacti (Spiny Gardens).
  for (const [x, h] of [[24, 26], [110, 20], [150, 30], [304, 18]] as const) {
    R(c, "#3f8a3a", x, 150 - h, 5, h);
    R(c, "#3f8a3a", x - 5, 150 - h + 10, 5, 3);
    R(c, "#3f8a3a", x - 5, 150 - h + 4, 2, 8);
    R(c, "#3f8a3a", x + 5, 150 - h + 14, 5, 3);
    R(c, "#3f8a3a", x + 8, 150 - h + 7, 2, 9);
    R(c, "#ff7aa0", x + 2, 149 - h, 2, 2);
  }
  // A caravan far off.
  for (let k = 0; k < 4; k++) {
    R(c, "#5a3657", 96 + k * 9, 102, 6, 3);
    R(c, "#5a3657", 101 + k * 9, 99, 2, 4);
  }
}

const DRAW: Record<RegionId, (c: Ctx) => void> = { city, jungle, water, tundra, mountain, desert };

function Scene({ id, on }: { id: RegionId; on: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current?.getContext("2d");
    if (c) DRAW[id](c);
  }, [id]);
  return (
    <canvas
      ref={ref}
      width={W}
      height={H}
      data-region={id}
      className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-1000 [image-rendering:pixelated] ${on ? "opacity-100" : "opacity-0"}`}
    />
  );
}

/**
 * Every region painted once; the one in play shows, and the change fades. With a Sector, that Sector's own 8-bit
 * scene lies over it (owner, 2026-12-05: "look at the art and generate an 8 bit background that is a similar vibe"):
 * painted from its illustration (public/backdrops, drawn by scripts/sector-scenes.py), drifting slowly.
 */
export function RegionBackdrop({ region, sector = null }: { region: RegionId; sector?: number | null }) {
  const [seen, setSeen] = useState<number[]>([]);
  useEffect(() => {
    if (sector) setSeen((s) => (s.includes(sector) ? s : [...s.slice(-3), sector]));
  }, [sector]);
  return (
    <div className="nn-world pointer-events-none fixed inset-0 z-0" aria-hidden>
      {REGIONS.map((r) => (
        <Scene key={r.id} id={r.id} on={r.id === region && !sector} />
      ))}
      {seen.map((n) => (
        <img
          key={n}
          src={`/backdrops/${n}.png`}
          alt=""
          draggable={false}
          className={`nn-drift absolute inset-0 h-full w-full object-cover transition-opacity duration-1000 [image-rendering:pixelated] ${n === sector ? "opacity-100" : "opacity-0"}`}
        />
      ))}
      {[
        [8, 70], [17, 82], [28, 76], [83, 72], [91, 84], [72, 88], [45, 90], [60, 79],
      ].map(([x, y], k) => (
        <span
          key={k}
          className="nn-firefly absolute h-[4px] w-[4px]"
          style={{
            left: `${x}%`,
            top: `${y}%`,
            background: region === "jungle" ? "#c6ff5e" : region === "city" ? (k % 2 ? "#ff4fa3" : "#5fe3ff") : region === "tundra" ? "#ffffff" : region === "desert" ? "#ffe27a" : region === "mountain" ? "#ffb347" : "#9fe0ff",
            boxShadow: "0 0 8px currentColor",
            animationDelay: `${k * 0.41}s`,
          }}
        />
      ))}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_62%_62%_at_50%_45%,rgba(5,12,18,0.6),rgba(5,12,18,0.12)_78%)]" />
    </div>
  );
}
