/**
 * Draws the app icon (a stack of gold coins on the app's dark background) and writes it
 * as PNGs to public/icons. No image libraries: shapes are tested per pixel with 4x4
 * supersampling and encoded with zlib. Run with `node scripts/make-icons.mjs`.
 */
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');

const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const BG = hex('#120f0c');
const BG_GLOW = hex('#2a2116');
const FACE = hex('#e8b642');
const FACE_INNER = hex('#f2c75a');
const RIM = hex('#f8dc8c');
const SIDE = hex('#a8741a');
const SIDE_DARK = hex('#7a5212');
const EDGE = hex('#5a3c0c');

const inEllipse = (x, y, cx, cy, rx, ry) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;

/** Colour at a point in the unit square (0..1), coins painted bottom to top. */
const colourAt = (x, y) => {
    // Background with a soft warm glow behind the coins
    const d = Math.hypot(x - 0.5, y - 0.52);
    const t = Math.max(0, 1 - d / 0.55);
    let c = BG.map((v, i) => v + (BG_GLOW[i] - v) * t * t);

    const rx = 0.27, ry = 0.105, h = 0.075, cx = 0.5;
    for (const cy of [0.64, 0.515, 0.39]) {
        // Side band, darker toward the edges for a rounded look
        if (y >= cy && y <= cy + h && Math.abs(x - cx) <= rx) {
            const shade = Math.abs(x - cx) / rx;
            c = SIDE.map((v, i) => v + (SIDE_DARK[i] - v) * shade * shade);
            // Milled ridges
            if (Math.floor(((x - cx + rx) / (2 * rx)) * 22) % 2 === 0) c = c.map(v => v * 0.9);
        }
        if (inEllipse(x, y, cx, cy + h, rx, ry)) {
            if (y >= cy + h) c = SIDE_DARK;
        }
        // Outline under the face
        if (inEllipse(x, y, cx, cy, rx + 0.006, ry + 0.006)) c = EDGE;
        if (inEllipse(x, y, cx, cy, rx, ry)) c = RIM;
        if (inEllipse(x, y, cx, cy + 0.004, rx * 0.86, ry * 0.8)) c = FACE;
        if (inEllipse(x, y, cx - 0.03, cy - 0.01, rx * 0.5, ry * 0.4)) c = FACE_INNER;
    }
    return c;
};

const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
});
const crc32 = buf => {
    let c = 0xffffffff;
    for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
    return Buffer.concat([len, td, crc]);
};

const png = size => {
    const SS = 4;
    const raw = Buffer.alloc(size * (size * 3 + 1));
    for (let py = 0; py < size; py++) {
        const row = py * (size * 3 + 1);
        raw[row] = 0; // no filter
        for (let px = 0; px < size; px++) {
            const sum = [0, 0, 0];
            for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
                const c = colourAt((px + (sx + 0.5) / SS) / size, (py + (sy + 0.5) / SS) / size);
                sum[0] += c[0]; sum[1] += c[1]; sum[2] += c[2];
            }
            for (let i = 0; i < 3; i++) raw[row + 1 + px * 3 + i] = Math.round(sum[i] / (SS * SS));
        }
    }
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
    ihdr[8] = 8; ihdr[9] = 2; // 8-bit RGB
    return Buffer.concat([
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        chunk('IHDR', ihdr),
        chunk('IDAT', deflateSync(raw, { level: 9 })),
        chunk('IEND', Buffer.alloc(0)),
    ]);
};

mkdirSync(OUT, { recursive: true });
for (const [name, size] of [['icon-512.png', 512], ['icon-192.png', 192], ['apple-touch-icon.png', 180], ['favicon-32.png', 32]]) {
    writeFileSync(join(OUT, name), png(size));
    console.log(`wrote ${name}`);
}
