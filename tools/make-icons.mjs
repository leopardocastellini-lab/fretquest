// Draws the FretQuest app icons (a guitar pick with strings) as PNGs, no dependencies.
// Run: node tools/make-icons.mjs
import { deflateSync, crc32 } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const OUT = fileURLToPath(new URL('../icons/', import.meta.url));
mkdirSync(OUT, { recursive: true });

const hex = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const BG = hex('#12100e'), TOP = hex('#ffb43a'), BOTTOM = hex('#ff6a3d'), INK = hex('#1a1208');
const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

/** Distance from (x, y) to a triangle (0 inside). */
function triDist(x, y, a, b, c) {
  const side = (p, q) => (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]);
  const s1 = side(a, b), s2 = side(b, c), s3 = side(c, a);
  if ((s1 >= 0 && s2 >= 0 && s3 >= 0) || (s1 <= 0 && s2 <= 0 && s3 <= 0)) return 0;
  const seg = (p, q) => {
    const dx = q[0] - p[0], dy = q[1] - p[1];
    const t = Math.max(0, Math.min(1, ((x - p[0]) * dx + (y - p[1]) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(x - p[0] - t * dx, y - p[1] - t * dy);
  };
  return Math.min(seg(a, b), seg(b, c), seg(c, a));
}

/** Colour (rgba 0..255) at unit coordinates, or null for transparent. */
function shade(x, y, { rounded, scale }) {
  // Background: rounded square (normal icons) or full bleed (maskable)
  if (rounded) {
    const r = 0.22, dx = Math.max(Math.abs(x - 0.5) - (0.5 - r), 0), dy = Math.max(Math.abs(y - 0.5) - (0.5 - r), 0);
    if (dx * dx + dy * dy > r * r) return null;
  }
  // Content in a centred box of size `scale`
  const u = (x - 0.5) / scale + 0.5, v = (y - 0.5) / scale + 0.5;
  // Guitar pick: a triangle pointing down, rounded by 0.13 on every side, with a slightly bulging top
  const inPick = triDist(u, v, [0.27, 0.3], [0.73, 0.3], [0.5, 0.76]) < 0.13 || ((u - 0.5) ** 2 + (v - 0.62) ** 2 < 0.47 ** 2 && v < 0.3 && v > 0.13);
  if (inPick) {
    // Strings, a fret and a fretted note in dark ink
    for (const sx of [0.4, 0.5, 0.6]) if (Math.abs(u - sx) < 0.014 && v > 0.25 && v < 0.7 - Math.abs(u - 0.5) * 0.9) return [...INK, 255];
    if (Math.abs(v - 0.36) < 0.014 && Math.abs(u - 0.5) < 0.17) return [...INK, 255];
    if ((u - 0.6) ** 2 + (v - 0.47) ** 2 < 0.05 ** 2) return [...INK, 255];
    return [...lerp(TOP, BOTTOM, Math.min(1, Math.max(0, (v - 0.15) / 0.75))), 255];
  }
  return [...BG, 255];
}

function png(size, opts) {
  const SS = 4; // 4×4 supersampling for smooth edges
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let py = 0; py < size; py++) {
    raw[py * (size * 4 + 1)] = 0; // filter: none
    for (let px = 0; px < size; px++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
        const c = shade((px + (sx + 0.5) / SS) / size, (py + (sy + 0.5) / SS) / size, opts);
        if (c) { r += c[0] * c[3]; g += c[1] * c[3]; b += c[2] * c[3]; a += c[3]; }
      }
      const o = py * (size * 4 + 1) + 1 + px * 4;
      raw[o] = a ? Math.round(r / a) : 0; raw[o + 1] = a ? Math.round(g / a) : 0; raw[o + 2] = a ? Math.round(b / a) : 0;
      raw[o + 3] = Math.round(a / (SS * SS));
    }
  }
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td) >>> 0);
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0; // 8-bit RGBA
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

const icons = [
  ['icon-192.png', 192, { rounded: true, scale: 0.86 }],
  ['icon-512.png', 512, { rounded: true, scale: 0.86 }],
  ['icon-maskable-512.png', 512, { rounded: false, scale: 0.66 }], // Android crops maskable icons to a circle/squircle
  ['icon-180.png', 180, { rounded: false, scale: 0.8 }], // iOS rounds the corners itself
];
for (const [name, size, opts] of icons) {
  writeFileSync(OUT + name, png(size, opts));
  console.log('wrote icons/' + name);
}
