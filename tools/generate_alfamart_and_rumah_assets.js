/**
 * High-Detail 16-bit/32-bit Pixel Art Asset & SFX Generator for:
 *   1. Alfamart Kampung Interior + Exterior Open Door Overlay + Alfamart Chime SFX
 *   2. Rumah MC ("Rumahku") Cozy Indonesian Interior + Exterior Open Door Overlay + Wood Door SFX
 * Resolution: SCALE = 2 (matching petani, Indomaret, and village buildings!)
 * Pure Node.js (zero external dependencies)
 *
 * Run: node tools/generate_alfamart_and_rumah_assets.js
 */

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const SCALE = 2;
const SAMPLE_RATE = 22050;

// ============================================================================
// Pure-JS PNG Encoder (RGBA8)
// ============================================================================
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePNG(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function hexToRGBA(hex) {
  if (!hex) return [0, 0, 0, 0];
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const a = clean.length === 8 ? parseInt(clean.slice(6, 8), 16) : 255;
  return [r, g, b, a];
}

class PixelCanvas {
  constructor(w, h) {
    this.w = w;
    this.h = h;
    this.data = new Uint8Array(w * h * 4);
  }

  px(x, y, hex) {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= this.w || iy < 0 || iy >= this.h) return;
    const [r, g, b, a] = typeof hex === 'string' ? hexToRGBA(hex) : hex;
    if (a === 0) return;
    const idx = (iy * this.w + ix) * 4;
    if (a === 255) {
      this.data[idx] = r;
      this.data[idx + 1] = g;
      this.data[idx + 2] = b;
      this.data[idx + 3] = 255;
    } else {
      const sa = a / 255;
      const da = this.data[idx + 3] / 255;
      const outA = sa + da * (1 - sa);
      if (outA > 0) {
        this.data[idx] = Math.round((r * sa + this.data[idx] * da * (1 - sa)) / outA);
        this.data[idx + 1] = Math.round((g * sa + this.data[idx + 1] * da * (1 - sa)) / outA);
        this.data[idx + 2] = Math.round((b * sa + this.data[idx + 2] * da * (1 - sa)) / outA);
        this.data[idx + 3] = Math.round(outA * 255);
      }
    }
  }

  getPx(x, y) {
    if (x < 0 || x >= this.w || y < 0 || y >= this.h) return [0, 0, 0, 0];
    const idx = (y * this.w + x) * 4;
    return [this.data[idx], this.data[idx + 1], this.data[idx + 2], this.data[idx + 3]];
  }

  rect(x, y, w, h, hex) {
    const ix = Math.round(x), iy = Math.round(y), iw = Math.round(w), ih = Math.round(h);
    for (let dy = 0; dy < ih; dy++) {
      for (let dx = 0; dx < iw; dx++) this.px(ix + dx, iy + dy, hex);
    }
  }

  hline(x, y, len, hex) {
    for (let dx = 0; dx < len; dx++) this.px(x + dx, y, hex);
  }

  vline(x, y, len, hex) {
    for (let dy = 0; dy < len; dy++) this.px(x, y + dy, hex);
  }

  frame(x, y, w, h, borderHex, fillHex = null) {
    if (fillHex) this.rect(x + 1, y + 1, w - 2, h - 2, fillHex);
    this.hline(x, y, w, borderHex);
    this.hline(x, y + h - 1, w, borderHex);
    this.vline(x, y, h, borderHex);
    this.vline(x + w - 1, y, h, borderHex);
  }

  bevelBox(x, y, w, h, border, hi, fill, shad) {
    this.frame(x, y, w, h, border, fill);
    if (w > 3 && h > 3) {
      this.hline(x + 1, y + 1, w - 2, hi);
      this.vline(x + 1, y + 1, h - 2, hi);
      this.hline(x + 1, y + h - 2, w - 2, shad);
      this.vline(x + w - 2, y + 1, h - 2, shad);
    }
  }

  ellipse(cx, cy, rx, ry, hex) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const nx = (x - cx) / rx;
        const ny = (y - cy) / ry;
        if (nx * nx + ny * ny <= 1.0) this.px(x, y, hex);
      }
    }
  }

  spanRows(startY, rows, fillFn) {
    for (let i = 0; i < rows.length; i++) {
      const [x0, x1] = rows[i];
      const y = startY + i;
      for (let x = x0; x <= x1; x++) {
        const col = typeof fillFn === 'function' ? fillFn(x, y, i, x0, x1) : fillFn;
        if (col) this.px(x, y, col);
      }
    }
  }

  outline(hex = '#241414') {
    const copy = new Uint8Array(this.data);
    const hasA = (x, y) => x >= 0 && x < this.w && y >= 0 && y < this.h && copy[(y * this.w + x) * 4 + 3] > 0;
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (!hasA(x, y) && (hasA(x - 1, y) || hasA(x + 1, y) || hasA(x, y - 1) || hasA(x, y + 1))) {
          this.px(x, y, hex);
        }
      }
    }
  }

  layer(drawFn, outlineHex = '#241414') {
    const tmp = new PixelCanvas(this.w, this.h);
    drawFn(tmp);
    if (outlineHex) tmp.outline(outlineHex);
    this.blit(tmp, 0, 0);
  }

  blit(other, ox, oy) {
    for (let y = 0; y < other.h; y++) {
      for (let x = 0; x < other.w; x++) {
        const rgba = other.getPx(x, y);
        if (rgba[3] > 0) this.px(ox + x, oy + y, rgba);
      }
    }
  }

  selectiveOutline(darkHex = '#231720') {
    const copy = new Uint8Array(this.data);
    const getA = (x, y) => (x >= 0 && x < this.w && y >= 0 && y < this.h) ? copy[(y * this.w + x) * 4 + 3] : 0;
    const getRGB = (x, y) => {
      const i = (y * this.w + x) * 4;
      return [copy[i], copy[i + 1], copy[i + 2]];
    };
    const [dr, dg, db] = hexToRGBA(darkHex);
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        if (getA(x, y) > 0) continue;
        const nL = getA(x - 1, y) > 0;
        const nR = getA(x + 1, y) > 0;
        const nU = getA(x, y - 1) > 0;
        const nD = getA(x, y + 1) > 0;
        if (nL || nR || nU || nD) {
          const nx = nR ? x + 1 : (nL ? x - 1 : x);
          const ny = nD ? y + 1 : (nU ? y - 1 : y);
          const [nr, ng, nb] = getRGB(nx, ny);
          const blend = (nD && !nU) ? 0.25 : 0.14;
          this.px(x, y, [
            Math.round(dr * (1 - blend) + nr * blend),
            Math.round(dg * (1 - blend) + ng * blend),
            Math.round(db * (1 - blend) + nb * blend),
            255,
          ]);
        }
      }
    }
  }

  withGroundShadow(x0, y0, w, h) {
    const out = new PixelCanvas(this.w, this.h);
    out.rect(x0 + 2, y0 + 1, w - 4, h, '#1b162924');
    out.rect(x0, y0 + 2, w, h - 2, '#1b16292a');
    out.blit(this, 0, 0);
    return out;
  }

  savePNG(filePath, scale = SCALE) {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const outW = this.w * scale;
    const outH = this.h * scale;
    const outBuf = Buffer.alloc(outW * outH * 4);
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const si = (y * this.w + x) * 4;
        const a = this.data[si + 3];
        if (a === 0) continue;
        const r = this.data[si];
        const g = this.data[si + 1];
        const b = this.data[si + 2];
        for (let sy = 0; sy < scale; sy++) {
          const rs = ((y * scale + sy) * outW + x * scale) * 4;
          for (let sx = 0; sx < scale; sx++) {
            const di = rs + sx * 4;
            outBuf[di] = r;
            outBuf[di + 1] = g;
            outBuf[di + 2] = b;
            outBuf[di + 3] = a;
          }
        }
      }
    }
    fs.writeFileSync(filePath, encodePNG(outW, outH, outBuf));
  }
}

const FONT_5X7 = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  F: ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01110'],
  H: ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  I: ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  '!': ['00100', '00100', '00100', '00100', '00100', '00000', '00100'],
  ' ': ['000', '000', '000', '000', '000', '000', '000'],
};

function drawText5x7(c, text, cx, y, color, shadowColor = null, spacing = 1) {
  const chars = text.toUpperCase().split('');
  const totalW = chars.reduce((acc, ch) => acc + (ch === ' ' ? 3 : 5) + spacing, -spacing);
  let x = Math.round(cx - totalW / 2);
  for (const ch of chars) {
    const g = FONT_5X7[ch];
    const w = ch === ' ' ? 3 : 5;
    if (g) {
      for (let gy = 0; gy < 7; gy++) {
        for (let gx = 0; gx < w; gx++) {
          if (g[gy][gx] === '1') {
            if (shadowColor) c.px(x + gx, y + gy + 1, shadowColor);
            c.px(x + gx, y + gy, color);
          }
        }
      }
    }
    x += w + spacing;
  }
}

const P = {
  OUT: '#231720',
  ALFA_RED_HI: '#ff524d',
  ALFA_RED: '#d92323',
  ALFA_RED_DK: '#941118',
  ALFA_RED_DEEP: '#630910',
  ALFA_YEL_HI: '#ffe863',
  ALFA_YEL: '#facc15',
  ALFA_YEL_DK: '#c98e08',
  ALFA_BLUE_HI: '#3b8df2',
  ALFA_BLUE: '#1559c2',
  ALFA_BLUE_DK: '#0d3782',

  WHITE_SPEC: '#ffffff',
  WHITE_BASE: '#f7f4ee',
  WHITE_SHAD: '#e0d9cc',
  WHITE_DEEP: '#b8b0a2',

  SLATE_HI: '#7189a3',
  SLATE_BASE: '#51667d',
  SLATE_DARK: '#2c394a',
  SLATE_DEEP: '#1e2736',

  GLASS_SPEC: '#e3f7ff',
  GLASS_HI: '#a6e0ff',
  GLASS_MID: '#5ba8d9',
  GLASS_DARK: '#2e6794',
  COOL_GLOW: '#b8ecff',

  WOOD_SPEC: '#ebb980',
  WOOD_HI: '#cf9155',
  WOOD_BASE: '#a86936',
  WOOD_MID: '#854e24',
  WOOD_DARK: '#5e3418',
  WOOD_DEEP: '#3d200f',

  CREAM_SPEC: '#fff9eb',
  CREAM_HI: '#f7ebd1',
  CREAM_BASE: '#ecd8b4',
  CREAM_SHAD: '#d1b58a',
  CREAM_DEEP: '#a88a62',

  BAMB_SPEC: '#faeba2',
  BAMB_HI: '#e8c46b',
  BAMB_BASE: '#c99d44',
  BAMB_MID: '#9e7529',
  BAMB_DARK: '#735119',

  TERR_HI: '#f07943',
  TERR_BASE: '#d94f26',
  TERR_DK: '#9c2d17',

  LEAF_HI: '#6cd43b',
  LEAF_BASE: '#42ad28',
  LEAF_DARK: '#2b7d1e',
  POT_HI: '#e07a48',
  POT_BASE: '#b85028',
  POT_DK: '#7d2f17',

  SKIN_HI: '#f7caa6',
  SKIN_BASE: '#e6ae83',
  SKIN_SHAD: '#c4865c',
  HAIR_HI: '#3b2b33',
  HAIR_BASE: '#241920',
  HAIR_DK: '#160f14',

  SNACK_ORANGE: '#f97316',
  SNACK_PINK: '#f472b6',
  SNACK_GREEN: '#22c55e',
  SNACK_PURPLE: '#a855f7',
  SNACK_CYAN: '#38bdf8',
  SNACK_BROWN: '#854d0e',
  WARM_GLOW: '#fff2b5',
  WARM_LAMP: '#ffd866',
  INTERIOR_DEEP: '#1e131a',
};

// ============================================================================
// PART A: ALFAMART KAMPUNG ASSETS
// ============================================================================

// A1. Alfamart Warm-Ivory Checkered Ceramic Tile Floor (32x32 @ 2x = 64x64)
function buildAlfaFloor() {
  const c = new PixelCanvas(32, 32);
  for (let ty = 0; ty < 2; ty++) {
    for (let tx = 0; tx < 2; tx++) {
      const ox = tx * 16;
      const oy = ty * 16;
      const isLight = (tx + ty) % 2 === 0;
      c.rect(ox, oy, 16, 16, isLight ? '#f9f5eb' : '#ede6d8');
      c.hline(ox, oy + 15, 16, '#d4cbb8');
      c.vline(ox + 15, oy, 16, '#d4cbb8');
      c.hline(ox, oy, 15, isLight ? '#fffdf7' : '#f4eee2');
      c.vline(ox, oy, 15, isLight ? '#fffdf7' : '#f4eee2');
      c.px(ox + 3, oy + 3, P.WHITE_SPEC);
      if (!isLight) c.px(ox + 11, oy + 11, '#ffffff70');
    }
  }
  c.savePNG('sprites/interior/alfamart_floor.png');
}

// A2. Alfamart Interior Back Wall (480x80 @ 2x = 960x160)
function buildAlfaBackWall() {
  const c = new PixelCanvas(480, 80);

  // Clean warm cream-white store wall
  c.rect(0, 0, 480, 80, '#f5f1e8');
  for (let x = 0; x < 480; x += 24) {
    c.vline(x, 22, 50, '#e3dccd');
    c.vline(x + 1, 22, 50, '#fcfaf5');
  }
  // Top ceiling trim
  c.rect(0, 0, 480, 4, P.SLATE_DARK);
  c.hline(0, 4, 480, P.SLATE_HI);

  // Iconic Alfamart Bold Red Upper Ribbon + Yellow + Blue accent strips!
  c.rect(0, 5, 480, 9, P.ALFA_RED);
  c.hline(0, 5, 480, P.ALFA_RED_HI);
  c.rect(0, 14, 480, 3, P.ALFA_YEL);
  c.hline(0, 14, 480, P.ALFA_YEL_HI);
  c.rect(0, 17, 480, 4, P.ALFA_BLUE);
  c.hline(0, 20, 480, P.ALFA_BLUE_DK);
  c.rect(0, 21, 480, 3, '#1e273620');

  // Fluorescent ceiling lights
  for (let lx = 56; lx <= 424; lx += 92) {
    c.bevelBox(lx - 18, 24, 36, 4, P.WHITE_DEEP, P.WHITE_SPEC, P.WHITE_SPEC, P.WARM_GLOW);
    c.rect(lx - 22, 28, 44, 5, '#fff9de30');
  }

  // Left Wall Poster ("KOPI & SEGAR" above chillers & Bean Spot)
  c.bevelBox(26, 29, 76, 24, P.ALFA_RED_DK, P.ALFA_YEL_HI, P.ALFA_RED, P.ALFA_RED_DK);
  c.rect(28, 31, 72, 3, P.ALFA_YEL);
  drawText5x7(c, 'PROMO!', 64, 38, P.WHITE_SPEC, P.ALFA_RED_DEEP, 1);

  // Split AC unit (left-center)
  c.bevelBox(114, 26, 52, 15, P.WHITE_DEEP, P.WHITE_SPEC, P.WHITE_BASE, P.WHITE_SHAD);
  c.rect(117, 36, 46, 3, P.SLATE_DARK);
  c.hline(117, 37, 46, P.COOL_GLOW);
  c.px(160, 31, P.SNACK_GREEN);
  c.hline(124, 43, 8, '#a6e0ff66');
  c.hline(138, 45, 10, '#a6e0ff55');

  // Center Prominent Minimarket Plaque ("BETAMART")
  c.bevelBox(176, 27, 128, 26, P.ALFA_RED_DK, P.WHITE_SPEC, P.WHITE_SPEC, P.WHITE_SHAD);
  c.rect(178, 29, 124, 2, P.ALFA_RED);
  c.rect(178, 46, 124, 2, P.ALFA_YEL);
  c.rect(178, 48, 124, 3, P.ALFA_BLUE);
  drawText5x7(c, 'BETAMART', 240, 34, P.ALFA_RED, '#f5c7c4', 2);

  // Small blue promo poster right of center
  c.bevelBox(314, 32, 18, 26, P.ALFA_BLUE_DK, P.ALFA_YEL_HI, P.ALFA_BLUE, P.ALFA_BLUE_DK);
  c.rect(316, 34, 14, 7, P.ALFA_YEL);
  c.rect(318, 44, 10, 10, P.WHITE_SPEC);
  c.rect(320, 46, 6, 5, P.ALFA_RED);

  // Back-right wall behind Alfamart cashier: "KASIR" Display Cabinet
  c.bevelBox(338, 29, 112, 39, P.ALFA_RED_DK, P.WHITE_SPEC, P.WHITE_BASE, P.WHITE_SHAD);
  c.rect(339, 30, 110, 10, P.ALFA_RED);
  drawText5x7(c, 'KASIR', 394, 32, P.WHITE_SPEC, P.ALFA_RED_DEEP, 1);
  const backCols = [P.ALFA_YEL, P.ALFA_RED, P.ALFA_BLUE_HI, P.SNACK_GREEN, P.SNACK_ORANGE, P.SNACK_PINK];
  for (let row = 0; row < 3; row++) {
    const sy = 43 + row * 8;
    c.hline(342, sy + 5, 104, P.WHITE_DEEP);
    for (let i = 0; i < 12; i++) {
      const col = backCols[(row * 5 + i) % backCols.length];
      c.rect(344 + i * 8, sy, 6, 5, col);
      c.hline(344 + i * 8, sy, 6, P.WHITE_SPEC);
    }
  }

  // Baseboard ceramic plinth
  c.rect(0, 71, 480, 9, P.WHITE_SHAD);
  c.hline(0, 71, 480, P.WHITE_DEEP);
  c.hline(0, 79, 480, P.SLATE_DARK);
  for (let x = 0; x < 480; x += 16) c.vline(x, 72, 7, P.WHITE_DEEP);

  c.savePNG('sprites/interior/alfamart_wall_back.png');
}

// A3. Alfamart Cashier Counter (128x58 @ 2x = 256x116) — Bold Red + Yellow/Blue Stripe!
function buildAlfaKasirCounter() {
  const c = new PixelCanvas(128, 58);

  // Counter Top Surface (left L-return for top-right placement!)
  c.bevelBox(4, 14, 120, 14, P.SLATE_DARK, P.WHITE_SPEC, P.WHITE_BASE, P.WHITE_SHAD);
  c.bevelBox(4, 6, 16, 22, P.SLATE_DARK, P.WHITE_SPEC, P.WHITE_BASE, P.WHITE_SHAD);

  // Front Counter Body (Alfamart Red with Yellow & Blue bottom ribbons!)
  c.bevelBox(4, 27, 120, 26, P.ALFA_RED_DEEP, P.ALFA_RED_HI, P.ALFA_RED, P.ALFA_RED_DK);
  c.rect(5, 46, 118, 3, P.ALFA_YEL);
  c.hline(5, 46, 118, P.ALFA_YEL_HI);
  c.rect(5, 49, 118, 3, P.ALFA_BLUE);

  // Front White Alfamart Plaque on left half
  c.bevelBox(12, 31, 46, 12, P.ALFA_RED_DEEP, P.WHITE_SPEC, P.WHITE_SPEC, P.WHITE_SHAD);
  c.rect(14, 33, 42, 4, P.ALFA_RED);
  c.rect(14, 38, 42, 2, P.ALFA_YEL);
  c.rect(14, 40, 42, 2, P.ALFA_BLUE);

  // Front Impulse Snack & Candy Display on right half
  c.bevelBox(66, 30, 50, 14, P.ALFA_RED_DEEP, P.WHITE_SPEC, P.WHITE_BASE, P.WHITE_SHAD);
  const candyCols = [P.ALFA_YEL, P.ALFA_RED, P.SNACK_CYAN, P.SNACK_GREEN, P.SNACK_PINK, P.SNACK_ORANGE, P.SNACK_PURPLE];
  for (let row = 0; row < 2; row++) {
    const cy = 32 + row * 6;
    c.hline(68, cy + 4, 46, P.WHITE_DEEP);
    for (let i = 0; i < 8; i++) {
      c.rect(69 + i * 5, cy, 4, 4, candyCols[(row * 4 + i) % candyCols.length]);
      c.px(69 + i * 5, cy, P.WHITE_SPEC);
    }
  }

  // POS Monitor (right-center), Receipt Printer, QRIS Stand
  c.bevelBox(84, 3, 22, 15, P.SLATE_DEEP, P.SLATE_HI, P.SLATE_DARK, P.SLATE_DEEP);
  c.rect(86, 5, 18, 10, P.ALFA_RED);
  c.rect(87, 6, 16, 2, P.ALFA_YEL_HI);
  c.rect(87, 9, 10, 4, P.WHITE_SPEC);
  c.rect(98, 9, 5, 4, P.SNACK_GREEN);
  c.rect(92, 18, 6, 4, P.SLATE_DARK);
  c.bevelBox(80, 20, 30, 6, P.SLATE_DEEP, P.SLATE_HI, P.SLATE_BASE, P.SLATE_DARK);

  // Receipt printer & barcode scanner
  c.bevelBox(62, 13, 12, 9, P.SLATE_DEEP, P.WHITE_SPEC, P.WHITE_BASE, P.WHITE_SHAD);
  c.rect(64, 10, 8, 4, P.WHITE_SPEC);
  c.rect(50, 16, 6, 6, P.SLATE_DARK);
  c.rect(51, 14, 4, 3, P.ALFA_BLUE);

  // QRIS Acrylic Plaque
  c.bevelBox(28, 11, 13, 12, P.ALFA_RED_DK, P.WHITE_SPEC, P.WHITE_SPEC, P.WHITE_SHAD);
  c.rect(30, 13, 9, 2, P.ALFA_RED);
  c.rect(31, 16, 3, 3, P.SLATE_DEEP);
  c.rect(35, 16, 3, 3, P.SLATE_DEEP);
  c.px(32, 17, P.WHITE_SPEC);
  c.px(36, 17, P.WHITE_SPEC);
  c.rect(31, 20, 7, 1, P.SLATE_DEEP);

  c.selectiveOutline(P.OUT);
  c.withGroundShadow(4, 51, 120, 6).savePNG('sprites/interior/alfamart_kasir_counter.png');
}

// A4. Kasir Alfamart NPC (36x44 @ 3x = 108x132 px) — Exact Chibi Style Match with Petani & Kasir Indomaret!
function buildAlfaKasirNpc() {
  const c = new PixelCanvas(36, 44);
  const cx = 18;
  const CHIBI = {
    OUT: '#241414',
    SKIN_HI: '#ffdbba',
    SKIN_BASE: '#f6c294',
    SKIN_SHAD: '#dd9a6d',
    BLUSH: '#ef9084',
    MOUTH: '#c45b49',
    HAIR_HI: '#613e2f',
    HAIR_BASE: '#3d251c',
    HAIR_SHAD: '#2b1813',
    EYE: '#1d1014',
    SHOE_HI: '#464a57',
    SHOE_BASE: '#262833',
    SHOE_SHAD: '#171821',
  };

  // --- 0. SOFT BACK HAIR BOB (Behind Shoulders/Ears for Cute Friendly Alfamart Cashier Silhouette!) ---
  c.layer((l) => {
    l.spanRows(16, [
      [cx - 11, cx + 10], // y = 16
      [cx - 11, cx + 10], // y = 17
      [cx - 11, cx + 10], // y = 18
      [cx - 11, cx + 10], // y = 19
      [cx - 10, cx + 9],  // y = 20
      [cx - 10, cx + 9],  // y = 21
      [cx - 9,  cx + 8],  // y = 22
    ], (x, _y, r) => (r >= 5 || x >= cx + 8 ? CHIBI.HAIR_SHAD : (x <= cx - 8 && r <= 2 ? CHIBI.HAIR_HI : CHIBI.HAIR_BASE)));
  }, CHIBI.OUT);

  // --- 1. STURDY SHORT CHIBI LEGS & NEAT DARK WORK SHOES (y = 31..40) ---
  for (const side of [-1, 1]) {
    const lx = side < 0 ? (cx - 6) : (cx + 1);
    c.layer((l) => {
      l.rect(lx, 31, 5, 6, P.SLATE_DARK);
      l.vline(lx + (side < 0 ? 0 : 1), 31, 6, P.SLATE_BASE);
      l.vline(lx + 4, 31, 6, P.SLATE_DEEP);
      l.hline(lx, 36, 5, P.SLATE_DEEP);
      l.rect(lx, 37, 5, 3, CHIBI.SHOE_BASE);
      l.hline(lx + 1, 37, 3, CHIBI.SHOE_HI);
      l.hline(lx, 39, 5, CHIBI.SHOE_SHAD);
    }, CHIBI.OUT);
  }

  // --- 2. SLOPED CHIBI ARMS (Alfamart Red Uniform Sleeves + Yellow/Blue Cuff + Rounded Hands!) ---
  for (const side of [-1, 1]) {
    const ax = side < 0 ? (cx - 10) : (cx + 7);
    c.layer((l) => {
      if (side < 0) {
        l.hline(ax + 1, 24, 2, P.ALFA_RED_HI);
        l.rect(ax, 25, 3, 3, P.ALFA_RED);
        l.vline(ax, 25, 3, P.ALFA_RED_HI);
      } else {
        l.hline(ax, 24, 2, P.ALFA_RED);
        l.rect(ax, 25, 3, 3, P.ALFA_RED);
        l.vline(ax + 2, 25, 3, P.ALFA_RED_DK);
      }
      // Iconic Alfamart yellow & blue sleeve trim
      l.hline(ax, 26, 3, P.ALFA_YEL);
      l.hline(ax, 27, 3, P.ALFA_BLUE);
      // Cute rounded 3x3 chibi hand
      l.rect(ax, 28, 3, 3, CHIBI.SKIN_BASE);
      l.px(ax + 1, 28, CHIBI.SKIN_HI);
      l.px(ax + (side < 0 ? 0 : 2), 30, CHIBI.SKIN_SHAD);
    }, CHIBI.OUT);
  }

  // --- 3. COMPACT CHIBI TORSO (Iconic Alfamart Red Polo + Yellow/Blue Stripes + Gold Nametag!) ---
  c.layer((l) => {
    const ty = 23;
    l.spanRows(ty, [
      [cx - 5, cx + 4], // ty + 0 (collar)
      [cx - 6, cx + 5], // ty + 1
      [cx - 7, cx + 6], // ty + 2
      [cx - 7, cx + 6], // ty + 3
      [cx - 7, cx + 6], // ty + 4 (yellow stripe)
      [cx - 7, cx + 6], // ty + 5 (blue stripe)
      [cx - 7, cx + 6], // ty + 6 (red hem)
      [cx - 7, cx + 6], // ty + 7 (navy belt)
      [cx - 7, cx + 6], // ty + 8 (belt bot)
    ], (x, _y, r) => {
      if (r >= 7) {
        if (r === 7 && x >= cx - 1 && x <= cx) return P.ALFA_YEL_HI; // crisp gold belt buckle!
        return r === 7 ? P.SLATE_DARK : P.SLATE_DEEP;
      }
      if (r === 4) return x >= cx + 4 ? P.ALFA_YEL_DK : (x <= cx - 2 ? P.ALFA_YEL_HI : P.ALFA_YEL);
      if (r === 5) return x >= cx + 4 ? P.ALFA_BLUE_DK : (x <= cx - 2 ? P.ALFA_BLUE_HI : P.ALFA_BLUE);
      if (x >= cx + 5) return P.ALFA_RED_DK;
      if (x <= cx - 1) return P.ALFA_RED_HI;
      return P.ALFA_RED;
    });
    // Crisp White Alfamart Polo Collar + Tiny Blue Placket
    l.hline(cx - 3, ty, 6, P.WHITE_SPEC);
    l.hline(cx - 2, ty + 1, 4, P.WHITE_SPEC);
    l.vline(cx - 1, ty, 3, P.ALFA_BLUE_DK);
    l.vline(cx, ty, 3, P.ALFA_BLUE_DK);
    // Gleaming Gold Cashier Nametag Pin on right chest
    l.rect(cx + 2, ty + 1, 3, 2, P.ALFA_YEL_HI);
    l.hline(cx + 2, ty + 2, 3, P.ALFA_YEL_DK);
  }, CHIBI.OUT);

  // --- 4. BIG ADORABLE ROUNDED CHIBI HEAD (Exact Match to Petani & Kasir Indomaret!) ---
  c.layer((l) => {
    const hy = 10;

    // Cute protruding rounded ears on both sides
    l.spanRows(hy + 5, [
      [cx - 11, cx - 10],
      [cx - 11, cx - 10],
      [cx - 11, cx - 10],
      [cx - 10, cx - 10],
    ], (x, _y, r) => (r === 0 ? CHIBI.SKIN_HI : (r >= 2 && x === cx - 10 ? CHIBI.SKIN_SHAD : CHIBI.SKIN_BASE)));
    l.spanRows(hy + 5, [
      [cx + 9, cx + 10],
      [cx + 9, cx + 10],
      [cx + 9, cx + 10],
      [cx + 9, cx + 9],
    ], (x, _y, r) => (r === 0 ? CHIBI.SKIN_HI : (r >= 2 && x === cx + 9 ? CHIBI.SKIN_SHAD : CHIBI.SKIN_BASE)));

    // Smooth Softly Tapered Rounded Chibi Head
    l.spanRows(hy, [
      [cx - 8, cx + 7], // hy + 0
      [cx - 9, cx + 8], // hy + 1
      [cx - 9, cx + 8], // hy + 2
      [cx - 9, cx + 8], // hy + 3
      [cx - 9, cx + 8], // hy + 4
      [cx - 9, cx + 8], // hy + 5
      [cx - 9, cx + 8], // hy + 6
      [cx - 9, cx + 8], // hy + 7
      [cx - 9, cx + 8], // hy + 8
      [cx - 8, cx + 7], // hy + 9
      [cx - 7, cx + 6], // hy + 10
      [cx - 5, cx + 4], // hy + 11
      [cx - 3, cx + 2], // hy + 12
    ], (x, _y, r) => {
      if (r >= 11) return CHIBI.SKIN_SHAD;
      if (r >= 3 && r <= 8 && x >= cx - 7 && x <= cx + 5) return CHIBI.SKIN_HI;
      return CHIBI.SKIN_BASE;
    });

    // Neat Side-Parted Chibi Bangs Framing Forehead & Temples (below visor brim!)
    l.rect(cx - 8, hy, 16, 2, CHIBI.HAIR_BASE);
    l.hline(cx - 6, hy + 1, 10, CHIBI.HAIR_HI);
    l.rect(cx - 9, hy + 1, 2, 5, CHIBI.HAIR_BASE);
    l.rect(cx + 7, hy + 1, 2, 5, CHIBI.HAIR_BASE);
    // Cute gentle side-swept hair lock
    l.rect(cx - 4, hy + 2, 4, 1, CHIBI.HAIR_BASE);

    // Floating Eyebrows (clean 1px skin gap!) + Crisp 3x3 Chibi Eyes with White Catchlight!
    l.hline(cx - 7, hy + 3, 3, CHIBI.HAIR_BASE);
    l.hline(cx + 4, hy + 3, 3, CHIBI.HAIR_BASE);
    l.rect(cx - 7, hy + 5, 3, 3, CHIBI.EYE);
    l.px(cx - 7, hy + 5, P.WHITE_SPEC);
    l.rect(cx + 4, hy + 5, 3, 3, CHIBI.EYE);
    l.px(cx + 4, hy + 5, P.WHITE_SPEC);

    // Warm Rosy Cheek Blushes + Clean Friendly Chibi Smile!
    l.hline(cx - 8, hy + 8, 2, CHIBI.BLUSH);
    l.hline(cx + 6, hy + 8, 2, CHIBI.BLUSH);
    l.hline(cx - 1, hy + 10, 2, CHIBI.MOUTH);
  }, CHIBI.OUT);

  // --- 5. CRISP CHIBI ALFAMART RED VISOR CAP (Identical Style to Kasir Indomaret Cap!) ---
  c.layer((l) => {
    const capY = 3;
    l.spanRows(capY, [
      [cx - 5,  cx + 4],  // y = 3 (crown top)
      [cx - 8,  cx + 7],  // y = 4
      [cx - 10, cx + 9],  // y = 5
      [cx - 10, cx + 9],  // y = 6 (widest cap crown)
      [cx - 9,  cx + 8],  // y = 7 (band above visor)
      [cx - 10, cx + 9],  // y = 8 (curved dark-red visor brim!)
      [cx - 9,  cx + 8],  // y = 9 (visor lip)
    ], (x, _y, r) => {
      if (r >= 5) {
        if (r === 5 && x >= cx - 6 && x <= cx + 2) return P.ALFA_RED;
        return r === 6 ? P.ALFA_RED_DEEP : P.ALFA_RED_DK;
      }
      if (r === 4) return P.ALFA_RED_DK;
      if (x <= cx - 1 && r <= 2) return P.ALFA_RED_HI;
      if (x >= cx + 5) return P.ALFA_RED_DK;
      return P.ALFA_RED;
    });
    // Iconic Alfamart Yellow + Blue Emblem Badge centered on front of cap!
    l.rect(cx - 3, capY + 2, 6, 1, P.ALFA_YEL_HI);
    l.rect(cx - 3, capY + 3, 6, 1, P.ALFA_BLUE_HI);
  }, CHIBI.OUT);

  // Soft floor oval shadow underneath shoes (exact match to petani & Indomaret cashier!)
  const out = new PixelCanvas(36, 44);
  out.ellipse(cx, 41, 9, 2.4, '#231c2924');
  out.ellipse(cx, 41, 6.5, 1.6, '#231c2920');
  out.blit(c, 0, 0);
  out.savePNG('sprites/interior/alfamart_kasir_npc.png', 3); // 36x44 @ 3x = 108x132 px!
}

// A5. Alfamart Gondola Shelves (112x56 @ 2x = 224x112) — Bold Red Endcaps!
function buildAlfaShelf(variant, fileName) {
  const c = new PixelCanvas(112, 56);

  c.bevelBox(4, 3, 104, 10, P.SLATE_DARK, P.WHITE_SPEC, P.WHITE_BASE, P.WHITE_SHAD);
  // Iconic Alfamart Red End-cap Pillars
  c.bevelBox(4, 12, 6, 40, P.ALFA_RED_DK, P.ALFA_RED_HI, P.ALFA_RED, P.ALFA_RED_DK);
  c.bevelBox(102, 12, 6, 40, P.ALFA_RED_DK, P.ALFA_RED_HI, P.ALFA_RED, P.ALFA_RED_DK);
  c.rect(10, 12, 92, 39, P.WHITE_SHAD);

  // Red-Yellow Promo Category Topper
  c.bevelBox(36, 1, 40, 9, P.ALFA_RED_DEEP, P.ALFA_YEL_HI, variant === 'snack' ? P.ALFA_RED : P.ALFA_BLUE, P.ALFA_RED_DK);
  c.rect(38, 3, 36, 2, P.ALFA_YEL);
  c.rect(42, 6, 28, 2, P.WHITE_SPEC);

  const pal = variant === 'snack'
    ? [P.ALFA_RED, P.ALFA_YEL, P.SNACK_PINK, P.SNACK_CYAN, P.SNACK_ORANGE, P.SNACK_GREEN, P.SNACK_PURPLE]
    : [P.ALFA_BLUE_HI, P.CREAM_HI, P.ALFA_YEL, P.ALFA_RED, P.SNACK_GREEN, P.SNACK_ORANGE, P.WHITE_BASE];

  for (let row = 0; row < 3; row++) {
    const shelfY = 23 + row * 12;
    c.rect(10, shelfY, 92, 3, P.WHITE_SPEC);
    c.hline(10, shelfY + 2, 92, P.ALFA_RED);
    for (let px = 14; px < 96; px += 15) {
      c.rect(px, shelfY + 1, 6, 2, P.ALFA_YEL_HI);
      c.px(px + 1, shelfY + 1, P.ALFA_BLUE);
    }

    let x = 12;
    let idx = row * 5 + 1;
    while (x < 94) {
      const col = pal[idx % pal.length];
      if (variant === 'snack') {
        const w = (idx % 3 === 0) ? 9 : 7;
        const h = (idx % 2 === 0) ? 9 : 8;
        c.rect(x, shelfY - h, w, h, col);
        c.hline(x, shelfY - h, w, P.WHITE_SPEC);
        c.rect(x + 1, shelfY - h + 3, w - 2, 2, P.ALFA_YEL_HI);
        x += w + 2;
      } else {
        if (idx % 3 === 0) {
          c.rect(x + 1, shelfY - 10, 4, 2, P.ALFA_BLUE);
          c.rect(x, shelfY - 8, 6, 8, col);
          c.rect(x + 1, shelfY - 6, 4, 3, P.WHITE_SPEC);
          x += 8;
        } else {
          c.rect(x, shelfY - 8, 10, 8, col);
          c.hline(x, shelfY - 8, 10, P.WHITE_SPEC);
          c.rect(x + 2, shelfY - 6, 6, 3, P.ALFA_BLUE);
          x += 12;
        }
      }
      idx++;
    }
  }

  c.rect(4, 49, 104, 4, P.SLATE_DARK);
  c.hline(5, 49, 102, P.ALFA_RED_DK);

  c.selectiveOutline(P.OUT);
  c.withGroundShadow(4, 50, 104, 6).savePNG(`sprites/interior/${fileName}`);
}

// A6. Alfamart Bean Spot Coffee & Hot Snack Corner (76x64 @ 2x = 152x128)
function buildAlfaCoffeeSpot() {
  const c = new PixelCanvas(76, 64);

  // Warm wood & dark-slate Bean Spot cafe counter!
  c.bevelBox(4, 24, 68, 34, P.WOOD_DEEP, P.WOOD_HI, P.WOOD_BASE, P.WOOD_DARK);
  c.rect(5, 25, 66, 6, P.CREAM_HI); // counter top
  c.hline(5, 31, 66, P.WOOD_DARK);
  // Red-Yellow "BEAN SPOT" front bar
  c.rect(8, 36, 60, 10, P.ALFA_RED);
  c.rect(8, 46, 60, 2, P.ALFA_YEL);
  drawText5x7(c, 'KOPI', 38, 38, P.WHITE_SPEC, P.ALFA_RED_DEEP, 1);

  // Espresso / Coffee Machine on left side of counter
  c.bevelBox(8, 5, 24, 22, P.SLATE_DEEP, P.SLATE_HI, P.SLATE_DARK, P.SLATE_DEEP);
  c.rect(11, 8, 18, 6, P.ALFA_RED);
  c.rect(13, 10, 4, 2, P.SNACK_GREEN);
  c.rect(19, 10, 6, 2, P.ALFA_YEL_HI);
  c.rect(12, 16, 16, 9, P.SLATE_BASE);
  // Warm paper coffee cup sitting underneath nozzle!
  c.rect(17, 19, 6, 6, P.WHITE_SPEC);
  c.rect(17, 21, 6, 2, P.WOOD_BASE);

  // Glass Pastry & Warm Bun Display Case on right side
  c.bevelBox(36, 8, 32, 19, P.WOOD_DEEP, P.GLASS_SPEC, P.GLASS_HI, P.GLASS_MID);
  c.rect(38, 10, 28, 15, '#ffecc2'); // warm display lamp glow inside!
  c.hline(38, 17, 28, P.WOOD_MID);
  // Croissants & buns inside display
  for (let i = 0; i < 3; i++) {
    c.ellipse(43 + i * 9, 14, 3, 2, P.WOOD_HI);
    c.ellipse(43 + i * 9, 22, 3, 2, P.TERR_HI);
  }

  c.selectiveOutline(P.OUT);
  c.withGroundShadow(4, 56, 68, 6).savePNG('sprites/interior/alfamart_coffee_spot.png');
}

// A7. Alfamart Blue Exit Mat & Sliding Door Sill (64x36 @ 2x = 128x72)
function buildAlfaExitMat() {
  const c = new PixelCanvas(64, 36);

  // Classic Alfamart Blue Welcome / Exit Mat with Yellow border!
  c.bevelBox(6, 2, 52, 22, P.ALFA_BLUE_DK, P.ALFA_BLUE_HI, P.ALFA_BLUE, P.ALFA_BLUE_DK);
  c.frame(9, 5, 46, 16, P.ALFA_YEL, null);
  for (let y = 7; y <= 19; y += 3) c.hline(11, y, 42, '#0f449c');
  // White exit down arrow
  c.rect(30, 8, 4, 6, P.WHITE_SPEC);
  c.hline(27, 14, 10, P.WHITE_SPEC);
  c.hline(28, 15, 8, P.WHITE_SPEC);
  c.hline(29, 16, 6, P.WHITE_SPEC);
  c.hline(30, 17, 4, P.WHITE_SPEC);
  c.hline(31, 18, 2, P.WHITE_SPEC);

  // Red-framed automatic glass door threshold bar
  c.bevelBox(2, 26, 60, 9, P.ALFA_RED_DK, P.GLASS_SPEC, P.GLASS_MID, P.ALFA_RED_DK);
  c.rect(4, 28, 56, 3, P.GLASS_HI);
  c.vline(31, 26, 9, P.ALFA_RED_DK);
  c.vline(32, 26, 9, P.ALFA_RED_DK);

  c.savePNG('sprites/interior/alfamart_exit_mat.png');
}

// A8. Alfamart Exterior Open Sliding Glass Door Overlay (28x60 @ 2x = 56x120)
// Pixel-perfect match to alfamart.png cx: 66..94, cy: 63..123!
function buildAlfaExteriorOpenDoor() {
  const c = new PixelCanvas(28, 60);

  // Red doorframe matching buildAlfamart() bevelBox(66, 63, 28, 53)
  c.bevelBox(0, 0, 28, 53, P.ALFA_RED_DK, P.ALFA_RED_HI, P.ALFA_RED, P.ALFA_RED_DK);

  // Bright warm interior glowing inside doorway
  c.rect(3, 3, 22, 47, '#fff6d6');
  c.rect(3, 3, 22, 7, '#ffe8b5');
  c.rect(7, 15, 14, 3, P.ALFA_RED);
  c.rect(7, 18, 14, 1, P.ALFA_YEL);
  c.rect(7, 19, 14, 2, P.ALFA_BLUE);
  c.rect(3, 38, 22, 12, '#f5ebd4');
  c.hline(3, 43, 22, '#dfd2b5');
  c.vline(14, 38, 12, '#dfd2b5');

  // Parted glass sliding doors
  c.rect(3, 3, 5, 47, P.GLASS_MID);
  c.vline(7, 3, 47, P.ALFA_RED_DK);
  c.rect(5, 23, 1, 7, P.WHITE_SPEC);
  c.rect(20, 3, 5, 47, P.GLASS_MID);
  c.vline(20, 3, 47, P.ALFA_RED_DK);
  c.rect(22, 23, 1, 7, P.WHITE_SPEC);

  // Warm interior light spilling onto blue mat
  c.rect(3, 52, 22, 3, '#fff3b888');
  c.rect(2, 55, 24, 3, '#fff3b855');
  c.rect(4, 58, 20, 2, '#fff3b828');

  c.savePNG('sprites/interior/alfamart_door_open.png');
}

// ============================================================================
// PART B: RUMAH MC ("RUMAHKU") COZY INDONESIAN VILLAGE HOME ASSETS
// ============================================================================

// B1. Warm Honey Teakwood Floorboards Tile (32x32 @ 2x = 64x64)
function buildRumahWoodFloor() {
  const c = new PixelCanvas(32, 32);
  const tones = ['#c98c53', '#bf8249', '#cc9057', '#b87a42'];
  for (let row = 0; row < 4; row++) {
    const py = row * 8;
    const base = tones[row % tones.length];
    c.rect(0, py, 32, 8, base);
    c.hline(0, py, 32, '#db9f66'); // top plank highlight
    c.hline(0, py + 7, 32, '#8c5527'); // plank seam shadow
    // Staggered vertical plank joints
    const jointX = (row % 2 === 0) ? 14 : 26;
    c.vline(jointX, py, 8, '#8c5527');
    c.vline(jointX + 1, py + 1, 6, '#db9f66');
    // Subtle wood grain lines
    c.hline((row * 7 + 3) % 24, py + 3, 6, '#ab6e38');
    c.hline((row * 11 + 5) % 22, py + 5, 5, '#d69a60');
  }
  c.savePNG('sprites/interior/rumah_floor_wood.png');
}

// B2. Cozy Indonesian Home Back Wall (384x80 @ 2x = 768x160)
function buildRumahBackWall() {
  const c = new PixelCanvas(384, 80);

  // Warm cream plaster upper wall
  c.rect(0, 0, 384, 56, P.CREAM_BASE);
  c.rect(0, 8, 384, 4, P.CREAM_SHAD); // subtle ceiling beam shadow
  // Rustic exposed wooden ceiling beam along top
  c.rect(0, 0, 384, 8, P.WOOD_DARK);
  c.hline(0, 1, 384, P.WOOD_MID);
  c.hline(0, 7, 384, P.WOOD_DEEP);

  // Warm wooden wainscoting paneling along lower wall (y: 54..79)
  c.rect(0, 54, 384, 26, P.WOOD_BASE);
  c.rect(0, 53, 384, 3, P.WOOD_HI);
  c.hline(0, 56, 384, P.WOOD_DARK);
  for (let x = 0; x < 384; x += 12) {
    c.vline(x, 56, 23, P.WOOD_MID);
    c.vline(x + 1, 56, 23, P.WOOD_HI);
  }
  c.hline(0, 79, 384, P.WOOD_DEEP);

  // Vertical decorative wooden timber pillars
  for (const px of [0, 126, 252, 376]) {
    c.bevelBox(px, 8, 8, 71, P.WOOD_DEEP, P.WOOD_HI, P.WOOD_BASE, P.WOOD_DARK);
  }

  // Sunlit Village Window 1 (left-center, above bedside) & Window 2 (right-center, above dining!)
  const drawHomeWindow = (wx, wy) => {
    c.bevelBox(wx, wy, 44, 34, P.WOOD_DEEP, P.WOOD_HI, P.WOOD_BASE, P.WOOD_DARK);
    // Bright morning sky & green hills outside!
    c.rect(wx + 4, wy + 4, 36, 26, '#9be0ff');
    c.rect(wx + 4, wy + 18, 36, 12, '#6cd43b');
    c.rect(wx + 4, wy + 23, 36, 7, '#42ad28');
    // Golden sunbeam diagonal reflections
    for (let i = 0; i < 14; i++) {
      c.px(wx + 8 + i, wy + 20 - i, '#ffffff88');
      c.px(wx + 9 + i, wy + 20 - i, '#fff6cc66');
    }
    // Cross muntin bars
    c.rect(wx + 21, wy + 4, 2, 26, P.WOOD_MID);
    c.rect(wx + 4, wy + 16, 36, 2, P.WOOD_MID);
    // Cozy warm red-cream side curtains!
    c.rect(wx + 4, wy + 4, 6, 26, P.TERR_HI);
    c.vline(wx + 9, wy + 4, 26, P.TERR_DK);
    c.rect(wx + 34, wy + 4, 6, 26, P.TERR_HI);
    c.vline(wx + 34, wy + 4, 26, P.TERR_DK);
    // Sill
    c.bevelBox(wx - 2, wy + 31, 48, 5, P.WOOD_DEEP, P.WOOD_SPEC, P.WOOD_HI, P.WOOD_DARK);
  };

  drawHomeWindow(44, 15);
  drawHomeWindow(296, 15);

  // Center Framed Indonesian Sawah Landscape Painting (between pillars!)
  c.bevelBox(152, 16, 48, 30, P.WOOD_DEEP, P.BAMB_HI, P.WOOD_BASE, P.WOOD_DARK);
  c.rect(156, 20, 40, 22, '#8fd4f5'); // sky
  c.ellipse(186, 25, 4, 4, P.WARM_LAMP); // warm sun
  // Distant volcanic mountain silhouette (Gunung desa!)
  for (let dy = 0; dy < 9; dy++) {
    c.hline(168 - dy, 26 + dy, 6 + dy * 2, '#5a7899');
  }
  c.rect(156, 34, 40, 8, P.LEAF_HI); // lush paddy fields
  c.hline(156, 37, 40, P.LEAF_BASE);
  c.hline(156, 40, 40, P.LEAF_DARK);

  // Classic Round Wall Clock (Jam Dinding) next to painting
  c.ellipse(222, 27, 9, 9, P.WOOD_DARK);
  c.ellipse(222, 27, 7, 7, P.CREAM_SPEC);
  c.vline(222, 22, 5, P.OUT); // hour hand
  c.hline(222, 27, 5, P.ALFA_RED); // minute hand
  c.px(222, 27, P.OUT);

  // Spare Woven Bamboo Caping hanging on wooden peg on far left wall!
  c.ellipse(24, 34, 9, 5, P.BAMB_BASE);
  c.ellipse(24, 33, 7, 3, P.BAMB_HI);
  c.rect(22, 31, 4, 2, P.BAMB_SPEC);
  c.px(24, 28, P.WOOD_DEEP); // wooden peg

  c.savePNG('sprites/interior/rumah_wall_back.png');
}

// B3. Handwoven Batik / Nusantara Living Room Rug (108x64 @ 2x = 216x128)
function buildRumahRug() {
  const c = new PixelCanvas(108, 64);

  // Warm terracotta-burgundy woven rug with golden batik border & diamond motifs
  c.rect(4, 2, 100, 60, '#a83328');
  c.frame(5, 3, 98, 58, '#731e18', null);
  c.frame(8, 6, 92, 52, P.BAMB_HI, null);
  c.frame(11, 9, 86, 46, '#c44533', '#b83c2c');

  // Traditional woven golden diamond motifs across center
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 4; col++) {
      const mx = 24 + col * 20;
      const my = 22 + row * 20;
      for (let r = 0; r <= 5; r++) {
        c.hline(mx - (5 - r), my - r, (5 - r) * 2 + 1, r === 0 ? P.BAMB_SPEC : P.BAMB_HI);
        c.hline(mx - (5 - r), my + r, (5 - r) * 2 + 1, r === 0 ? P.BAMB_SPEC : P.BAMB_HI);
      }
      c.rect(mx - 1, my - 1, 3, 3, '#731e18');
    }
  }

  // Woven cream tassels on left & right edges!
  for (let y = 5; y <= 58; y += 4) {
    c.rect(1, y, 3, 2, P.CREAM_HI);
    c.rect(104, y, 3, 2, P.CREAM_HI);
  }

  c.savePNG('sprites/interior/rumah_karpet_batik.png');
}

// B4. Cozy Teak Wooden Bed + Nightstand Lamp (86x66 @ 2x = 172x132)
function buildRumahBed() {
  const c = new PixelCanvas(86, 66);

  // Carved Wooden Headboard & Bed Frame (left side: x 4..58)
  c.bevelBox(4, 6, 54, 14, P.WOOD_DEEP, P.WOOD_HI, P.WOOD_BASE, P.WOOD_DARK);
  c.bevelBox(8, 9, 46, 8, P.WOOD_DARK, P.WOOD_MID, P.WOOD_MID, P.WOOD_HI);
  // Mattress & Wooden Footboard
  c.bevelBox(4, 18, 54, 42, P.WOOD_DEEP, P.WOOD_HI, P.CREAM_SPEC, P.WOOD_DARK);
  c.rect(6, 56, 50, 5, P.WOOD_DARK); // footboard
  c.hline(6, 56, 50, P.WOOD_HI);

  // Fluffy White Pillows (2 pillows!)
  c.bevelBox(9, 19, 20, 11, P.CREAM_DEEP, P.WHITE_SPEC, P.WHITE_SPEC, P.CREAM_SHAD);
  c.bevelBox(33, 19, 20, 11, P.CREAM_DEEP, P.WHITE_SPEC, P.WHITE_SPEC, P.CREAM_SHAD);

  // Cozy Folded Batik/Terracotta Blanket + Cream Fold-Over Edge
  c.rect(6, 30, 50, 5, P.CREAM_HI);
  c.hline(6, 34, 50, P.CREAM_SHAD);
  c.rect(6, 35, 50, 21, P.TERR_BASE);
  c.hline(6, 35, 50, P.TERR_HI);
  // Subtle golden batik diamond pattern on quilt
  for (let qx = 11; qx <= 45; qx += 11) {
    c.rect(qx, 40, 4, 4, P.BAMB_HI);
    if (qx + 5 <= 48) c.rect(qx + 5, 48, 4, 4, P.BAMB_HI);
  }

  // Bedside Nightstand Table (right side: x 62..82) + Warm Glowing Lamp!
  c.bevelBox(62, 22, 20, 24, P.WOOD_DEEP, P.WOOD_HI, P.WOOD_BASE, P.WOOD_DARK);
  c.bevelBox(65, 29, 14, 7, P.WOOD_DEEP, P.WOOD_MID, P.WOOD_MID, P.WOOD_HI);
  c.rect(71, 32, 2, 2, P.BAMB_SPEC); // drawer knob
  // Warm bedside lamp
  c.rect(70, 17, 4, 5, P.WOOD_DARK);
  c.bevelBox(66, 9, 12, 9, P.BAMB_DARK, P.WARM_GLOW, P.WARM_LAMP, P.BAMB_BASE);

  c.selectiveOutline(P.OUT);
  const out = c.withGroundShadow(4, 59, 78, 6);
  // Soft warm lamp halo added AFTER selectiveOutline so it stays translucent & glowing!
  out.ellipse(72, 13, 10, 8, '#ffe8852c');
  out.savePNG('sprites/interior/rumah_kasur.png');
}

// B5. Cozy Village Kitchen Counter & Stove (104x52 @ 2x = 208x104)
function buildRumahDapur() {
  const c = new PixelCanvas(104, 52);

  // Rustic wooden kitchen counter & tiled countertop
  c.bevelBox(4, 16, 96, 30, P.WOOD_DEEP, P.WOOD_HI, P.WOOD_BASE, P.WOOD_DARK);
  c.rect(5, 17, 94, 10, P.CREAM_HI);
  c.hline(5, 26, 94, P.CREAM_SHAD);
  // 3 cabinet doors with brass knobs
  for (let i = 0; i < 3; i++) {
    const cx = 8 + i * 30;
    c.bevelBox(cx, 29, 26, 14, P.WOOD_DEEP, P.WOOD_MID, P.WOOD_MID, P.WOOD_HI);
    c.rect(cx + 12, 35, 2, 2, P.BAMB_SPEC);
  }

  // Classic Indonesian 2-Burner Gas Stove on left side + Boiling Kettle (Teko)!
  c.bevelBox(10, 12, 34, 12, P.SLATE_DEEP, P.WHITE_SPEC, P.WHITE_BASE, P.WHITE_SHAD);
  c.ellipse(19, 18, 5, 3, P.SLATE_DARK);
  c.ellipse(35, 18, 5, 3, P.SLATE_DARK);
  // Cute silver/blue kettle on left burner
  c.bevelBox(15, 7, 10, 10, P.SLATE_DEEP, P.GLASS_SPEC, P.GLASS_MID, P.GLASS_DARK);
  c.rect(18, 5, 4, 2, P.SLATE_DARK); // lid knob
  c.rect(25, 10, 3, 2, P.SLATE_DARK); // spout

  // Rice Cooker (Magic Com) in center!
  c.bevelBox(50, 9, 16, 15, P.SLATE_DARK, P.WHITE_SPEC, P.WHITE_SPEC, P.WHITE_SHAD);
  c.rect(52, 12, 12, 4, P.TERR_HI); // cute floral/terracotta band
  c.rect(57, 19, 3, 2, P.SNACK_GREEN); // "Warm" indicator LED!

  // Wooden Cutting Board + Fresh Chili & Veggies on right!
  c.bevelBox(72, 16, 20, 8, P.WOOD_DARK, P.BAMB_SPEC, P.BAMB_HI, P.BAMB_BASE);
  c.rect(76, 18, 4, 3, P.ALFA_RED); // cabai merah!
  c.rect(82, 18, 5, 3, P.LEAF_HI); // sayuran segar!

  c.selectiveOutline(P.OUT);
  const out = c.withGroundShadow(4, 44, 96, 6);
  // Soft airy steam wisps drawn AFTER outline
  out.px(27, 7, '#ffffffcc');
  out.px(28, 5, '#ffffff88');
  out.savePNG('sprites/interior/rumah_dapur.png');
}

// B6. Cozy Wooden Dining Table with Warm Tea & Nasi Goreng (80x56 @ 2x = 160x112)
function buildRumahMejaMakan() {
  const c = new PixelCanvas(80, 56);

  // Wooden Stools/Chairs tucked on left & right
  c.bevelBox(4, 20, 14, 18, P.WOOD_DEEP, P.WOOD_HI, P.WOOD_BASE, P.WOOD_DARK);
  c.bevelBox(62, 20, 14, 18, P.WOOD_DEEP, P.WOOD_HI, P.WOOD_BASE, P.WOOD_DARK);

  // Teak Dining Table Top & Legs
  c.rect(18, 38, 6, 12, P.WOOD_DARK);
  c.rect(56, 38, 6, 12, P.WOOD_DARK);
  c.bevelBox(14, 12, 52, 28, P.WOOD_DEEP, P.WOOD_SPEC, P.WOOD_HI, P.WOOD_BASE);
  // Table runner cloth
  c.rect(32, 13, 16, 26, P.CREAM_HI);
  c.vline(34, 13, 26, P.TERR_HI);
  c.vline(45, 13, 26, P.TERR_HI);

  // Plate of Nasi Goreng + Sunny-side-up Egg (Telur Ceplok!) & Tea Mug!
  c.ellipse(27, 25, 6, 5, P.WHITE_SPEC);
  c.ellipse(27, 25, 4, 3, P.BAMB_BASE); // nasi goreng
  c.ellipse(28, 24, 2, 1.5, P.WHITE_SPEC); // putih telur
  c.px(28, 24, P.ALFA_YEL_HI); // kuning telur!
  // Warm Tea Teapot & Mug on right
  c.ellipse(51, 21, 5, 4, P.POT_BASE);
  c.px(50, 20, P.POT_HI);
  c.rect(48, 28, 5, 5, P.CREAM_SPEC);
  c.rect(49, 29, 3, 2, P.WOOD_BASE); // warm teh manis!

  c.selectiveOutline(P.OUT);
  c.withGroundShadow(12, 46, 56, 6).savePNG('sprites/interior/rumah_meja_makan.png');
}

// B7. Farmer's Wooden Storage Chest / Lemari Penyimpanan (54x56 @ 2x = 108x112)
function buildRumahLemari() {
  const c = new PixelCanvas(54, 56);

  // Sturdy carved teak storage chest/wardrobe
  c.bevelBox(4, 6, 46, 44, P.WOOD_DEEP, P.WOOD_SPEC, P.WOOD_BASE, P.WOOD_DARK);
  // Double paneled wooden doors
  c.bevelBox(8, 11, 18, 34, P.WOOD_DEEP, P.WOOD_HI, P.WOOD_MID, P.WOOD_DARK);
  c.bevelBox(28, 11, 18, 34, P.WOOD_DEEP, P.WOOD_HI, P.WOOD_MID, P.WOOD_DARK);
  // Brass lockplate & handles
  c.rect(24, 25, 2, 5, P.BAMB_SPEC);
  c.rect(28, 25, 2, 5, P.BAMB_SPEC);
  // Little potted indoor succulent on top of cabinet!
  c.bevelBox(20, 1, 10, 6, P.POT_DK, P.POT_HI, P.POT_BASE, P.POT_DK);
  c.ellipse(25, 1, 4, 2, P.LEAF_HI);

  c.selectiveOutline(P.OUT);
  c.withGroundShadow(4, 48, 46, 6).savePNG('sprites/interior/rumah_lemari.png');
}

// B8. Nostalgic Cozy Living Corner: Wooden Cabinet + Retro TV + Potted Plant (72x58 @ 2x = 144x116)
function buildRumahTvCorner() {
  const c = new PixelCanvas(72, 58);

  // Wooden TV Stand
  c.bevelBox(6, 28, 42, 24, P.WOOD_DEEP, P.WOOD_HI, P.WOOD_BASE, P.WOOD_DARK);
  c.rect(10, 33, 34, 8, P.WOOD_DEEP); // shelf cubby
  c.rect(13, 35, 12, 4, P.SLATE_BASE); // retro radio/DVD
  c.rect(30, 35, 10, 4, P.ALFA_RED); // books!

  // Classic Cozy CRT TV with Rabbit-Ear Antennas!
  c.bevelBox(12, 9, 30, 21, P.SLATE_DEEP, P.SLATE_HI, P.SLATE_DARK, P.SLATE_DEEP);
  c.rect(15, 12, 20, 14, '#5bc0eb'); // glowing TV screen!
  c.rect(15, 20, 20, 6, P.LEAF_HI);
  c.rect(18, 14, 6, 2, P.WHITE_SPEC);
  c.rect(37, 13, 3, 3, P.ALFA_YEL); // tuning dials
  c.rect(37, 18, 3, 3, P.SLATE_HI);
  // V-shaped antennas
  c.px(24, 7, P.SLATE_HI); c.px(22, 5, P.SLATE_HI); c.px(20, 3, P.WHITE_SPEC);
  c.px(29, 7, P.SLATE_HI); c.px(31, 5, P.SLATE_HI); c.px(33, 3, P.WHITE_SPEC);

  // Lush Indoor Potted Fern on right
  c.bevelBox(52, 34, 14, 16, P.POT_DK, P.POT_HI, P.POT_BASE, P.POT_DK);
  c.rect(51, 33, 16, 3, P.POT_HI);
  c.ellipse(59, 27, 7, 7, P.LEAF_DARK);
  c.ellipse(56, 22, 5, 5, P.LEAF_BASE);
  c.ellipse(62, 23, 5, 5, P.LEAF_BASE);
  c.ellipse(59, 18, 4, 4, P.LEAF_HI);

  c.selectiveOutline(P.OUT);
  c.withGroundShadow(6, 50, 60, 6).savePNG('sprites/interior/rumah_tv_corner.png');
}

// B9. Woven Pandan Exit Mat & Wooden Door Threshold (64x34 @ 2x = 128x68)
function buildRumahExitMat() {
  const c = new PixelCanvas(64, 34);

  // Woven golden-brown village doormat (Keset Sabut Kelapa)
  c.bevelBox(8, 2, 48, 20, P.WOOD_DEEP, P.BAMB_HI, P.BAMB_BASE, P.BAMB_DARK);
  c.frame(11, 5, 42, 14, P.WOOD_MID, null);
  for (let y = 7; y <= 17; y += 3) c.hline(13, y, 38, P.BAMB_MID);
  // Crisp warm cream down arrow
  c.rect(30, 7, 4, 5, P.CREAM_SPEC);
  c.hline(27, 12, 10, P.CREAM_SPEC);
  c.hline(28, 13, 8, P.CREAM_SPEC);
  c.hline(29, 14, 6, P.CREAM_SPEC);
  c.hline(30, 15, 4, P.CREAM_SPEC);
  c.hline(31, 16, 2, P.CREAM_SPEC);

  // Wooden door sill threshold bar
  c.bevelBox(4, 24, 56, 8, P.WOOD_DEEP, P.WOOD_SPEC, P.WOOD_HI, P.WOOD_DARK);

  c.savePNG('sprites/interior/rumah_exit_mat.png');
}

// B10. Rumah MC Exterior Open Wooden Door Overlay (28x55 @ 2x = 56x110)
// Pixel-perfect match to rumah_desa.png drawVillageDoor(30, 76, 28, 48) + step cy: 124..131!
function buildRumahMcOpenDoor() {
  const c = new PixelCanvas(28, 55);

  // Outer carved wooden doorframe (matches drawVillageDoor bevelBox(30, 76, 28, 48))
  c.bevelBox(0, 0, 28, 48, P.WOOD_DEEP, P.WOOD_MID, P.WOOD_DEEP, P.WOOD_DEEP);
  // Boven ventilation lattice glowing warmly from indoor lamp!
  c.rect(2, 2, 24, 6, '#ffe599');
  for (let bx = 5; bx < 24; bx += 4) c.vline(bx, 2, 6, P.WOOD_MID);
  c.hline(2, 8, 24, P.WOOD_DEEP);
  c.hline(2, 9, 24, P.WOOD_MID);

  // Warm golden cozy home interior revealed inside open doorway (y: 10..47)
  c.rect(2, 10, 24, 37, '#ffe8ad');
  c.rect(2, 10, 24, 8, '#fff4cf'); // warm indoor lamp ceiling glow
  // Hint of warm honey floorboards inside
  c.rect(2, 36, 24, 11, '#d99e62');
  c.hline(2, 40, 24, '#b5783f');
  c.hline(2, 44, 24, '#b5783f');

  // Red wooden door swung ajar inward on the left edge!
  c.bevelBox(2, 10, 6, 37, P.WOOD_DEEP, P.ALFA_RED_HI, P.ALFA_RED, P.ALFA_RED_DK);
  c.px(6, 29, P.ALFA_YEL_HI); // brass doorknob visible on ajar edge!

  // Soft warm golden light spilling onto porch step & woven doormat (y: 47..54)
  c.rect(3, 47, 22, 3, '#ffe89c88');
  c.rect(2, 50, 24, 3, '#ffe89c52');
  c.rect(4, 53, 20, 2, '#ffe89c28');

  c.savePNG('sprites/interior/rumah_mc_door_open.png');
}

// B11. Cute Exterior Mailbox / Nameplate Sign ("RUMAHKU") next to MC's front gate (34x36 @ 2x = 68x72)
function buildRumahMcSignpost() {
  const c = new PixelCanvas(34, 36);

  // Sturdy wooden post
  c.bevelBox(14, 14, 6, 20, P.WOOD_DEEP, P.WOOD_HI, P.WOOD_BASE, P.WOOD_DARK);
  // Cozy painted wooden signboard plaque with tiny roof cap!
  c.bevelBox(2, 4, 30, 14, P.WOOD_DEEP, P.CREAM_SPEC, P.CREAM_HI, P.CREAM_SHAD);
  c.rect(1, 2, 32, 3, P.TERR_BASE); // cute mini genteng roof cap on signpost!
  c.hline(2, 2, 30, P.TERR_HI);
  // Crisp tiny red house icon + "KU" / "HOME" motif
  drawText5x7(c, 'HOME', 17, 7, P.WOOD_DEEP, P.CREAM_SHAD, 1);

  c.selectiveOutline(P.OUT);
  c.withGroundShadow(11, 31, 12, 4).savePNG('sprites/interior/papan_rumah_mc.png');
}

// ============================================================================
// PART C: SYNTHESIZED AUDIO SFX (Alfamart Chime & Cozy Wooden House Door)
// ============================================================================
function writeWav(filePath, floatSamples) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const numSamples = floatSamples.length;
  const dataSize = numSamples * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(SAMPLE_RATE, 24);
  buf.writeUInt32LE(SAMPLE_RATE * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < numSamples; i++) {
    const s = Math.max(-1, Math.min(1, floatSamples[i]));
    buf.writeInt16LE(Math.round(s * 32767), 44 + i * 2);
  }
  fs.writeFileSync(filePath, buf);
}

function synth(durationSec, fn) {
  const n = Math.floor(SAMPLE_RATE * durationSec);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = fn(i / SAMPLE_RATE, i / n, i);
  return out;
}

function generateNewSFX() {
  // 1. Alfamart Bright Welcoming 3-Note Chime (C5 -> E5 -> G5 sparkly store bell!)
  {
    const dur = 0.68;
    const notes = [
      { f: 523.25, start: 0.0 },
      { f: 659.25, start: 0.13 },
      { f: 783.99, start: 0.26 },
    ];
    const raw = synth(dur, (t) => {
      let s = 0;
      for (const n of notes) {
        if (t >= n.start) {
          const lt = t - n.start;
          const env = Math.min(1, lt / 0.008) * Math.exp(-lt * 6.0);
          s += (Math.sin(2 * Math.PI * n.f * lt) * 0.62
              + Math.sin(2 * Math.PI * n.f * 2 * lt) * 0.22 * Math.exp(-lt * 9.0)
              + Math.sin(2 * Math.PI * n.f * 3 * lt) * 0.07 * Math.exp(-lt * 14.0)) * env;
        }
      }
      return s * 0.45;
    });
    writeWav('audio/sfx/alfamart_chime.wav', raw);
  }

  // 2. Cozy Wooden House Door Latch + Gentle Open (warm rustic click-creak!)
  {
    let seed = 4242;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return (seed / 4294967296) * 2 - 1;
    };
    const raw = synth(0.28, (t, u) => {
      // Initial crisp wooden latch click (0..0.05s)
      let s = 0;
      if (t < 0.06) {
        const lu = t / 0.06;
        const click = Math.sin(2 * Math.PI * (420 - 160 * lu) * t) * Math.exp(-lu * 9.0) * 0.55;
        s += click;
      }
      // Gentle warm wooden door swing resonance (0.04..0.28s)
      if (t >= 0.04) {
        const lt = t - 0.04;
        const lu = lt / 0.24;
        const env = Math.sin(Math.PI * lu) * Math.exp(-lu * 2.2);
        const woodCreak = Math.sin(2 * Math.PI * (190 + 75 * Math.sin(lu * Math.PI)) * lt) * 0.28
                        + rng() * 0.16;
        s += woodCreak * env;
      }
      return s * 0.65;
    });
    const lp = new Float32Array(raw.length);
    let y = 0;
    for (let i = 0; i < raw.length; i++) {
      y = y + 0.25 * (raw[i] - y);
      lp[i] = y;
    }
    writeWav('audio/sfx/wood_door.wav', lp);
  }
}

console.log('Generating Alfamart & Rumah MC interior sprites + SFX...');
buildAlfaFloor();
buildAlfaBackWall();
buildAlfaKasirCounter();
buildAlfaKasirNpc();
buildAlfaShelf('snack', 'alfamart_shelf_snack.png');
buildAlfaShelf('kebutuhan', 'alfamart_shelf_kebutuhan.png');
buildAlfaCoffeeSpot();
buildAlfaExitMat();
buildAlfaExteriorOpenDoor();

buildRumahWoodFloor();
buildRumahBackWall();
buildRumahRug();
buildRumahBed();
buildRumahDapur();
buildRumahMejaMakan();
buildRumahLemari();
buildRumahTvCorner();
buildRumahExitMat();
buildRumahMcOpenDoor();
buildRumahMcSignpost();

generateNewSFX();
console.log('Done! All 20 sprites & 2 SFX WAVs generated.');
