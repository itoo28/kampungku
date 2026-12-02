/**
 * High-Detail 16-bit/32-bit Pixel Art Indomaret Interior Asset & Chime SFX Generator
 * Resolution: SCALE = 2 (matching petani & village buildings pixel density!)
 * Pure Node.js (zero external dependencies)
 *
 * Run: node tools/generate_indomaret_interior.js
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

function hash2(x, y, seed = 1337) {
  let n = (Math.floor(x) * 374761393 + Math.floor(y) * 668265263 + seed * 1442695041) | 0;
  n = (n ^ (n >> 13)) * 1274126177;
  return ((n ^ (n >> 16)) >>> 0) / 4294967296;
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

// ============================================================================
// 5x7 Pixel Typography
// ============================================================================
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
  J: ['00111', '00010', '00010', '00010', '10010', '10010', '01100'],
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
  V: ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  W: ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  X: ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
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

// ============================================================================
// Harmonized Indomaret Palette (Matches Exterior Indomaret & Pemuda Desa)
// ============================================================================
const P = {
  OUT: '#231720',
  INDO_RED_HI: '#ff524d',
  INDO_RED: '#e02424',
  INDO_RED_DK: '#9e131b',
  INDO_YEL_HI: '#ffe863',
  INDO_YEL: '#facc15',
  INDO_YEL_DK: '#c98e08',
  INDO_BLUE_HI: '#3b8df2',
  INDO_BLUE: '#1559c2',
  INDO_BLUE_DK: '#0d3782',
  INDO_BLUE_DEEP: '#082254',

  WHITE_SPEC: '#ffffff',
  WHITE_BASE: '#f4f6fa',
  WHITE_SHAD: '#dce3ee',
  WHITE_DEEP: '#b4c1d4',

  FLOOR_A: '#f4f2eb',
  FLOOR_A_HI: '#fcfbf7',
  FLOOR_B: '#e8e6de',
  FLOOR_GROUT: '#cdc9be',

  WALL_HI: '#f9fbff',
  WALL_BASE: '#ebf0f7',
  WALL_SHAD: '#cfd9e8',
  WALL_DEEP: '#a5b4cb',

  SLATE_HI: '#7189a3',
  SLATE_BASE: '#51667d',
  SLATE_DARK: '#2c394a',
  SLATE_DEEP: '#1e2736',

  GLASS_SPEC: '#e3f7ff',
  GLASS_HI: '#a6e0ff',
  GLASS_MID: '#5ba8d9',
  GLASS_DARK: '#2e6794',
  COOL_GLOW: '#b8ecff',

  WARM_GLOW: '#fff2b5',
  WARM_LIGHT: '#ffe585',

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
  CREAM_HI: '#fff6de',
  CREAM_SHAD: '#dfd0ad',
};

// ============================================================================
// 1. SEAMLESS MINIMARKET CERAMIC TILE FLOOR (32x32 @ 2x = 64x64 px)
// ============================================================================
function buildFloorTile() {
  const c = new PixelCanvas(32, 32);
  // 2x2 glossy subtle checkered ceramic tiles inside each 64x64 cell
  for (let ty = 0; ty < 2; ty++) {
    for (let tx = 0; tx < 2; tx++) {
      const ox = tx * 16;
      const oy = ty * 16;
      const isLight = (tx + ty) % 2 === 0;
      const base = isLight ? P.FLOOR_A : P.FLOOR_B;
      c.rect(ox, oy, 16, 16, base);
      // Grout edges
      c.hline(ox, oy + 15, 16, P.FLOOR_GROUT);
      c.vline(ox + 15, oy, 16, P.FLOOR_GROUT);
      // Top-left subtle ceramic bevel highlight
      c.hline(ox, oy, 15, isLight ? P.FLOOR_A_HI : P.FLOOR_A);
      c.vline(ox, oy, 15, isLight ? P.FLOOR_A_HI : P.FLOOR_A);
      // Tiny diagonal sheen fleck
      c.px(ox + 3, oy + 3, P.WHITE_SPEC);
      c.px(ox + 4, oy + 2, P.WHITE_SPEC);
      if (isLight) {
        c.px(ox + 10, oy + 11, '#ffffff80');
      }
    }
  }
  c.savePNG('sprites/interior/indomaret_floor.png');
}

// ============================================================================
// 2. INDOMARET BACK WALL (480x80 @ 2x = 960x160 px)
// ============================================================================
function buildBackWall() {
  const c = new PixelCanvas(480, 80);

  // Clean bright minimarket wall background
  c.rect(0, 0, 480, 80, P.WALL_BASE);
  // Subtle vertical architectural wall panels
  for (let x = 0; x < 480; x += 24) {
    c.vline(x, 22, 50, P.WALL_SHAD);
    c.vline(x + 1, 22, 50, P.WALL_HI);
  }
  // Top ceiling trim molding
  c.rect(0, 0, 480, 4, P.SLATE_DARK);
  c.hline(0, 4, 480, P.SLATE_HI);

  // Iconic Indomaret Continuous Interior Header Ribbon (Red -> Yellow -> Blue)
  c.rect(0, 5, 480, 6, P.INDO_RED);
  c.hline(0, 5, 480, P.INDO_RED_HI);
  c.rect(0, 11, 480, 3, P.INDO_YEL);
  c.hline(0, 11, 480, P.INDO_YEL_HI);
  c.rect(0, 14, 480, 7, P.INDO_BLUE);
  c.hline(0, 20, 480, P.INDO_BLUE_DK);
  // Soft shadow cast below ribbon
  c.rect(0, 21, 480, 3, '#1e273620');

  // Ceiling fluorescent tube light fixtures along upper wall + soft warm-white glow
  for (let lx = 56; lx <= 424; lx += 92) {
    c.bevelBox(lx - 18, 24, 36, 4, P.WHITE_DEEP, P.WHITE_SPEC, P.WHITE_SPEC, P.GLASS_HI);
    c.rect(lx - 22, 28, 44, 5, '#ffffff2c');
  }

  // Center Prominent Signboard ("INDOMARET KAMPUNG" + "SELAMAT DATANG")
  c.bevelBox(172, 27, 136, 26, P.INDO_BLUE_DK, P.WHITE_SPEC, P.WHITE_SPEC, P.WHITE_SHAD);
  c.rect(174, 29, 132, 2, P.INDO_RED);
  c.rect(174, 31, 132, 1, P.INDO_YEL);
  c.rect(174, 49, 132, 2, P.INDO_BLUE);
  drawText5x7(c, 'INDOMARET', 240, 34, P.INDO_BLUE_DK, '#cfe0f7', 2);
  // Subtle subtitle dots/bar
  c.rect(198, 44, 84, 3, P.INDO_RED);
  c.rect(202, 45, 76, 1, P.INDO_YEL_HI);

  // Back-left wall behind cashier: Mini Cigarette / Top-Up / Pulsa Display Wall Cabinet
  c.bevelBox(30, 29, 112, 39, P.INDO_BLUE_DK, P.WHITE_SPEC, P.WHITE_BASE, P.WHITE_SHAD);
  c.rect(31, 30, 110, 10, P.INDO_BLUE);
  drawText5x7(c, 'KASIR', 86, 32, P.WHITE_SPEC, P.INDO_BLUE_DK, 1);
  // 3 small display rows behind cashier (pulsa vouchers, medicines, batteries, snacks)
  const backCols = [P.INDO_RED, P.INDO_YEL, P.SNACK_GREEN, P.INDO_BLUE_HI, P.SNACK_ORANGE, P.SNACK_PINK];
  for (let row = 0; row < 3; row++) {
    const sy = 43 + row * 8;
    c.hline(34, sy + 5, 104, P.WHITE_DEEP);
    for (let i = 0; i < 12; i++) {
      const col = backCols[(row * 5 + i) % backCols.length];
      c.rect(36 + i * 8, sy, 6, 5, col);
      c.hline(36 + i * 8, sy, 6, P.WHITE_SPEC);
    }
  }

  // Split AC Indoor Unit mounted on upper wall (right-center)
  c.bevelBox(322, 26, 54, 15, P.WHITE_DEEP, P.WHITE_SPEC, P.WHITE_BASE, P.WHITE_SHAD);
  c.rect(325, 36, 48, 3, P.SLATE_DARK); // AC vent louver
  c.hline(325, 37, 48, P.COOL_GLOW);
  c.px(370, 31, P.SNACK_GREEN); // AC green LED indicator
  // Subtle cool breeze pixel wisps under AC
  c.hline(332, 43, 8, '#a6e0ff66');
  c.hline(346, 45, 10, '#a6e0ff55');
  c.hline(360, 43, 8, '#a6e0ff66');

  // Promotional Wall Posters ("PROMO" & "SEGAR!")
  // Poster 1 (left of center sign)
  c.bevelBox(148, 32, 18, 26, P.INDO_RED_DK, P.INDO_YEL_HI, P.INDO_YEL, P.INDO_YEL_DK);
  c.rect(150, 34, 14, 7, P.INDO_RED);
  c.rect(152, 44, 10, 10, P.WHITE_SPEC);
  c.rect(154, 46, 6, 5, P.INDO_BLUE);

  // Poster 2 (right of AC, near drink chillers)
  c.bevelBox(392, 29, 72, 24, P.INDO_BLUE_DK, P.COOL_GLOW, P.GLASS_MID, P.GLASS_DARK);
  c.rect(394, 31, 68, 4, P.INDO_BLUE);
  drawText5x7(c, 'SEGAR!', 428, 39, P.WHITE_SPEC, P.INDO_BLUE_DK, 1);

  // Baseboard ceramic plinth along bottom of back wall
  c.rect(0, 71, 480, 9, P.WHITE_SHAD);
  c.hline(0, 71, 480, P.WHITE_DEEP);
  c.hline(0, 79, 480, P.SLATE_DARK);
  for (let x = 0; x < 480; x += 16) {
    c.vline(x, 72, 7, P.WHITE_DEEP);
  }

  c.savePNG('sprites/interior/indomaret_wall_back.png');
}

// ============================================================================
// 3. CASHIER COUNTER / MEJA KASIR (128x58 @ 2x = 256x116 px)
// ============================================================================
function buildKasirCounter() {
  const c = new PixelCanvas(128, 58);

  // Counter Top Surface (light glossy laminate)
  c.bevelBox(4, 14, 120, 14, P.SLATE_DARK, P.WHITE_SPEC, P.WHITE_BASE, P.WHITE_SHAD);
  // L-shaped side return on right edge
  c.bevelBox(108, 6, 16, 22, P.SLATE_DARK, P.WHITE_SPEC, P.WHITE_BASE, P.WHITE_SHAD);

  // Front Counter Body (Iconic Indomaret Blue with Red & Yellow Stripes)
  c.bevelBox(4, 27, 120, 26, P.INDO_BLUE_DEEP, P.INDO_BLUE_HI, P.INDO_BLUE, P.INDO_BLUE_DK);
  c.rect(5, 29, 118, 3, P.INDO_RED);
  c.hline(5, 29, 118, P.INDO_RED_HI);
  c.rect(5, 32, 118, 2, P.INDO_YEL);
  c.hline(5, 32, 118, P.INDO_YEL_HI);

  // Impulse Candy & Gum Display Rack built into front of counter!
  c.bevelBox(12, 36, 48, 14, P.INDO_BLUE_DEEP, P.WHITE_SPEC, P.WHITE_BASE, P.WHITE_SHAD);
  const candyCols = [P.INDO_RED, P.INDO_YEL, P.SNACK_PINK, P.SNACK_GREEN, P.SNACK_ORANGE, P.SNACK_CYAN, P.SNACK_PURPLE];
  for (let row = 0; row < 2; row++) {
    const cy = 38 + row * 6;
    c.hline(14, cy + 4, 44, P.WHITE_DEEP);
    for (let i = 0; i < 8; i++) {
      c.rect(15 + i * 5, cy, 4, 4, candyCols[(row * 3 + i) % candyCols.length]);
      c.px(15 + i * 5, cy, P.WHITE_SPEC);
    }
  }

  // Indomaret Front Counter Logo Badge on right half
  c.bevelBox(68, 37, 46, 12, P.INDO_BLUE_DEEP, P.WHITE_SPEC, P.WHITE_SPEC, P.WHITE_SHAD);
  c.rect(70, 39, 42, 2, P.INDO_RED);
  c.rect(70, 41, 42, 1, P.INDO_YEL);
  c.rect(70, 42, 42, 5, P.INDO_BLUE);
  c.rect(74, 44, 34, 1, P.WHITE_SPEC);

  // POS Cash Register Monitor on Counter Top (left-center)
  c.bevelBox(22, 3, 22, 15, P.SLATE_DEEP, P.SLATE_HI, P.SLATE_DARK, P.SLATE_DEEP);
  c.rect(24, 5, 18, 10, P.INDO_BLUE_HI);
  c.rect(25, 6, 16, 2, P.INDO_YEL_HI); // POS header bar
  c.rect(25, 9, 10, 4, P.WHITE_SPEC); // receipt/price preview
  c.rect(36, 9, 5, 4, P.SNACK_GREEN); // OK button
  // Monitor stand + cash drawer
  c.rect(30, 18, 6, 4, P.SLATE_DARK);
  c.bevelBox(18, 20, 30, 6, P.SLATE_DEEP, P.SLATE_HI, P.SLATE_BASE, P.SLATE_DARK);

  // Barcode Scanner + Receipt Printer + Plastic Bag Holder on Counter Top
  c.bevelBox(54, 13, 12, 9, P.SLATE_DEEP, P.WHITE_SPEC, P.WHITE_BASE, P.WHITE_SHAD);
  c.rect(56, 10, 8, 4, P.WHITE_SPEC); // receipt paper poking out!
  // Handheld barcode scanner cradle
  c.rect(72, 16, 6, 6, P.SLATE_DARK);
  c.rect(73, 14, 4, 3, P.INDO_RED);
  // Acrylic QRIS Stand ("QRIS" payment plaque — authentic Indonesian Indomaret detail!)
  c.bevelBox(86, 11, 13, 12, P.INDO_BLUE_DK, P.WHITE_SPEC, P.WHITE_SPEC, P.WHITE_SHAD);
  c.rect(88, 13, 9, 2, P.INDO_RED);
  // QR dot pattern
  c.rect(89, 16, 3, 3, P.SLATE_DEEP);
  c.rect(93, 16, 3, 3, P.SLATE_DEEP);
  c.px(90, 17, P.WHITE_SPEC);
  c.px(94, 17, P.WHITE_SPEC);
  c.rect(89, 20, 7, 1, P.SLATE_DEEP);

  c.selectiveOutline(P.OUT);
  c.withGroundShadow(4, 51, 120, 6).savePNG('sprites/interior/indomaret_kasir_counter.png');
}

// ============================================================================
// 4. KASIR INDOMARET NPC (36x44 @ 3x = 108x132 px, exact chibi style match with petani!)
// ============================================================================
function buildKasirNpc() {
  const c = new PixelCanvas(36, 44);
  const cx = 18;
  const CHIBI = {
    OUT: '#241414',
    SKIN_HI: '#ffdbba',
    SKIN_BASE: '#f6c294',
    SKIN_SHAD: '#dd9a6d',
    BLUSH: '#ef9084',
    MOUTH: '#b56146',
    HAIR_HI: '#613e2f',
    HAIR_BASE: '#3d251c',
    HAIR_SHAD: '#2b1813',
    EYE: '#1d1014',
    SHOE_HI: '#464a57',
    SHOE_BASE: '#262833',
    SHOE_SHAD: '#171821',
  };

  // --- 1. STURDY SHORT CHIBI LEGS & NEAT DARK WORK SHOES (y = 31..40) ---
  for (const side of [-1, 1]) {
    const lx = side < 0 ? (cx - 6) : (cx + 1);
    c.layer((l) => {
      // Pressed dark navy trousers with crisp center separation
      l.rect(lx, 31, 5, 6, P.SLATE_DARK);
      l.vline(lx + (side < 0 ? 0 : 1), 31, 6, P.SLATE_BASE);
      l.vline(lx + 4, 31, 6, P.SLATE_DEEP);
      l.hline(lx, 36, 5, P.SLATE_DEEP);
      // Clean rounded work shoes
      l.rect(lx, 37, 5, 3, CHIBI.SHOE_BASE);
      l.hline(lx + 1, 37, 3, CHIBI.SHOE_HI);
      l.hline(lx, 39, 5, CHIBI.SHOE_SHAD);
    }, CHIBI.OUT);
  }

  // --- 2. SLOPED CHIBI ARMS (Indomaret Blue Uniform Sleeves + Rounded Hands!) ---
  for (const side of [-1, 1]) {
    const ax = side < 0 ? (cx - 10) : (cx + 7);
    c.layer((l) => {
      // Naturally sloped outer shoulder corner matching petani & reference policeman!
      if (side < 0) {
        l.hline(ax + 1, 24, 2, P.INDO_BLUE_HI);
        l.rect(ax, 25, 3, 3, P.INDO_BLUE);
        l.vline(ax, 25, 3, P.INDO_BLUE_HI);
      } else {
        l.hline(ax, 24, 2, P.INDO_BLUE);
        l.rect(ax, 25, 3, 3, P.INDO_BLUE);
        l.vline(ax + 2, 25, 3, P.INDO_BLUE_DK);
      }
      // Red uniform sleeve stripe + cuff shade
      l.hline(ax, 26, 3, P.INDO_RED);
      l.hline(ax, 27, 3, P.INDO_YEL);
      // Cute rounded 3x3 chibi hand
      l.rect(ax, 28, 3, 3, CHIBI.SKIN_BASE);
      l.px(ax + 1, 28, CHIBI.SKIN_HI);
      l.px(ax + (side < 0 ? 0 : 2), 30, CHIBI.SKIN_SHAD);
    }, CHIBI.OUT);
  }

  // --- 3. COMPACT CHIBI TORSO (Iconic Indomaret Blue Polo + Red/Yellow Stripes + Gold Nametag!) ---
  c.layer((l) => {
    const ty = 23;
    l.spanRows(ty, [
      [cx - 5, cx + 4], // ty + 0 (collar)
      [cx - 6, cx + 5], // ty + 1
      [cx - 7, cx + 6], // ty + 2
      [cx - 7, cx + 6], // ty + 3 (red stripe)
      [cx - 7, cx + 6], // ty + 4 (yellow stripe)
      [cx - 7, cx + 6], // ty + 5
      [cx - 7, cx + 6], // ty + 6
      [cx - 7, cx + 6], // ty + 7 (navy belt)
      [cx - 7, cx + 6], // ty + 8 (belt bot)
    ], (x, _y, r) => {
      if (r >= 7) {
        if (r === 7 && x >= cx - 1 && x <= cx) return P.INDO_YEL_HI; // crisp belt buckle!
        return r === 7 ? P.SLATE_DARK : P.SLATE_DEEP;
      }
      if (r === 3) return x >= cx + 4 ? P.INDO_RED_DK : (x <= cx - 2 ? P.INDO_RED_HI : P.INDO_RED);
      if (r === 4) return x >= cx + 4 ? P.INDO_YEL_DK : (x <= cx - 2 ? P.INDO_YEL_HI : P.INDO_YEL);
      if (x >= cx + 5) return P.INDO_BLUE_DK;
      if (x <= cx - 1) return P.INDO_BLUE_HI;
      return P.INDO_BLUE;
    });
    // Crisp White Indomaret Polo Collar + Tiny Blue Placket
    l.hline(cx - 3, ty, 6, P.WHITE_SPEC);
    l.hline(cx - 2, ty + 1, 4, P.WHITE_SPEC);
    l.vline(cx - 1, ty, 3, P.INDO_BLUE_DK);
    l.vline(cx, ty, 3, P.INDO_BLUE_DK);
    // Gleaming Gold Cashier Nametag Pin on right chest
    l.rect(cx + 2, ty + 1, 3, 2, P.INDO_YEL_HI);
    l.hline(cx + 2, ty + 2, 3, P.INDO_YEL_DK);
  }, CHIBI.OUT);

  // --- 4. BIG ADORABLE ROUNDED CHIBI HEAD (Exact Match to Petani & Reference Style!) ---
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

    // Smooth Neat Dark Hair Framing Forehead & Temples (below visor brim!)
    l.rect(cx - 8, hy, 16, 2, CHIBI.HAIR_BASE);
    l.hline(cx - 6, hy + 1, 10, CHIBI.HAIR_HI);
    l.rect(cx - 9, hy + 1, 2, 5, CHIBI.HAIR_BASE);
    l.rect(cx + 7, hy + 1, 2, 5, CHIBI.HAIR_BASE);
    // Cute neat center hair lock
    l.rect(cx - 2, hy + 2, 3, 1, CHIBI.HAIR_BASE);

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
    l.hline(cx - 1, hy + 10, 2, '#c45b49');
  }, CHIBI.OUT);

  // --- 5. CRISP CHIBI INDOMARET VISOR CAP (Styled Like Reference Policeman Cap!) ---
  c.layer((l) => {
    const capY = 3;
    l.spanRows(capY, [
      [cx - 5,  cx + 4],  // y = 3 (crown top)
      [cx - 8,  cx + 7],  // y = 4
      [cx - 10, cx + 9],  // y = 5
      [cx - 10, cx + 9],  // y = 6 (widest cap crown)
      [cx - 9,  cx + 8],  // y = 7 (band above visor)
      [cx - 10, cx + 9],  // y = 8 (curved dark visor brim!)
      [cx - 9,  cx + 8],  // y = 9 (visor lip)
    ], (x, _y, r) => {
      if (r >= 5) {
        // Glossy dark-blue visor brim with subtle sunlit highlight!
        if (r === 5 && x >= cx - 6 && x <= cx + 2) return P.INDO_BLUE;
        return r === 6 ? P.INDO_BLUE_DEEP : P.INDO_BLUE_DK;
      }
      if (r === 4) return P.INDO_BLUE_DK;
      if (x <= cx - 1 && r <= 2) return P.INDO_BLUE_HI;
      if (x >= cx + 5) return P.INDO_BLUE_DK;
      return P.INDO_BLUE;
    });
    // Iconic Indomaret Red + Yellow Emblem Badge centered on front of cap!
    l.rect(cx - 3, capY + 2, 6, 1, P.INDO_RED_HI);
    l.rect(cx - 3, capY + 3, 6, 1, P.INDO_YEL_HI);
  }, CHIBI.OUT);

  // Soft floor oval shadow underneath shoes (exact match to petani shadow!)
  const out = new PixelCanvas(36, 44);
  out.ellipse(cx, 41, 9, 2.4, '#231c2924');
  out.ellipse(cx, 41, 6.5, 1.6, '#231c2920');
  out.blit(c, 0, 0);
  out.savePNG('sprites/interior/indomaret_kasir_npc.png', 3); // 36x44 @ 3x = 108x132 px!
}

// ============================================================================
// 5. GONDOLA SHELVES (112x56 @ 2x = 224x112 px) — Snack & Sembako Variants
// ============================================================================
function buildGondolaShelf(variant, fileName) {
  const c = new PixelCanvas(112, 56);

  // Top metallic gondola cap with Indomaret blue/red header bar
  c.bevelBox(4, 3, 104, 10, P.SLATE_DARK, P.WHITE_SPEC, P.WHITE_BASE, P.WHITE_SHAD);
  // End-cap blue trim pillars
  c.bevelBox(4, 12, 6, 40, P.INDO_BLUE_DK, P.INDO_BLUE_HI, P.INDO_BLUE, P.INDO_BLUE_DK);
  c.bevelBox(102, 12, 6, 40, P.INDO_BLUE_DK, P.INDO_BLUE_HI, P.INDO_BLUE, P.INDO_BLUE_DK);
  // Backboard behind products
  c.rect(10, 12, 92, 39, P.WHITE_SHAD);

  // Small promotional category topper sign in center of shelf
  c.bevelBox(38, 1, 36, 9, P.INDO_BLUE_DK, P.INDO_YEL_HI, variant === 'snack' ? P.INDO_RED : P.INDO_BLUE, P.INDO_BLUE_DK);
  c.rect(40, 3, 32, 2, P.INDO_YEL);
  c.rect(44, 6, 24, 2, P.WHITE_SPEC);

  // 3 richly stocked product tiers!
  const snackPalette = [
    P.INDO_RED, P.INDO_YEL, P.SNACK_ORANGE, P.SNACK_PINK,
    P.SNACK_GREEN, P.SNACK_CYAN, P.SNACK_PURPLE, P.INDO_BLUE_HI,
  ];
  const sembakoPalette = [
    P.INDO_YEL, P.CREAM_HI, P.INDO_RED, P.SNACK_GREEN,
    P.SNACK_ORANGE, P.INDO_BLUE, P.SNACK_BROWN, P.WHITE_BASE,
  ];
  const pal = variant === 'snack' ? snackPalette : sembakoPalette;

  for (let row = 0; row < 3; row++) {
    const shelfY = 23 + row * 12;
    // Shelf deck & iconic Indomaret Yellow/Red price tag strip!
    c.rect(10, shelfY, 92, 3, P.WHITE_SPEC);
    c.hline(10, shelfY + 2, 92, P.INDO_BLUE);
    // Little yellow price tags along rail
    for (let px = 14; px < 96; px += 14) {
      c.rect(px, shelfY + 1, 6, 2, P.INDO_YEL_HI);
      c.px(px + 1, shelfY + 1, P.INDO_RED);
    }

    // Draw varied products sitting on this shelf
    let x = 12;
    let idx = row * 7;
    while (x < 94) {
      const col = pal[idx % pal.length];
      if (variant === 'snack') {
        // Chips bags, biscuit boxes, wafer packs
        const w = (idx % 3 === 0) ? 9 : 7;
        const h = (idx % 2 === 0) ? 9 : 8;
        c.rect(x, shelfY - h, w, h, col);
        c.hline(x, shelfY - h, w, P.WHITE_SPEC); // bag crimp highlight
        c.rect(x + 1, shelfY - h + 3, w - 2, 2, P.INDO_YEL_HI); // label stripe
        c.vline(x + w - 1, shelfY - h + 1, h - 1, '#1c141d38');
        x += w + 2;
      } else {
        // Instant noodle multipacks, cooking oil bottles, rice/sugar packs
        if (idx % 4 === 0) {
          // Tall oil/drink bottle
          c.rect(x + 1, shelfY - 10, 4, 2, P.INDO_RED); // cap
          c.rect(x, shelfY - 8, 6, 8, P.INDO_YEL);
          c.rect(x + 1, shelfY - 6, 4, 3, P.WHITE_SPEC);
          x += 8;
        } else {
          // Box / Rice / Indomie pack
          const w = 10;
          const h = 8;
          c.rect(x, shelfY - h, w, h, col);
          c.hline(x, shelfY - h, w, P.WHITE_SPEC);
          c.rect(x + 2, shelfY - h + 2, w - 4, 3, P.INDO_RED);
          c.vline(x + w - 1, shelfY - h + 1, h - 1, '#1c141d35');
          x += w + 2;
        }
      }
      idx++;
    }
  }

  // Bottom kickplate
  c.rect(4, 49, 104, 4, P.SLATE_DARK);
  c.hline(5, 49, 102, P.INDO_BLUE_DK);

  c.selectiveOutline(P.OUT);
  c.withGroundShadow(4, 50, 104, 6).savePNG(`sprites/interior/${fileName}`);
}

// ============================================================================
// 6. TALL ILLUMINATED COLD DRINK COOLER / KULKAS MINUMAN (80x76 @ 2x = 160x152 px)
// ============================================================================
function buildDrinkCooler() {
  const c = new PixelCanvas(80, 76);

  // Outer refrigerator cabinet body
  c.bevelBox(4, 3, 72, 68, P.SLATE_DEEP, P.WHITE_SPEC, P.WHITE_BASE, P.WHITE_SHAD);
  // Top illuminated header banner ("MINUMAN DINGIN")
  c.rect(6, 5, 68, 10, P.INDO_BLUE);
  c.hline(6, 5, 68, P.INDO_BLUE_HI);
  c.rect(6, 13, 68, 2, P.INDO_RED);
  c.rect(12, 8, 56, 3, P.COOL_GLOW);
  c.rect(18, 9, 44, 1, P.WHITE_SPEC);

  // Double glass cooler doors (cool cyan interior glow!)
  const drawDoor = (dx) => {
    c.bevelBox(dx, 17, 32, 46, P.SLATE_DARK, P.WHITE_SPEC, P.GLASS_DARK, P.SLATE_DARK);
    c.rect(dx + 2, 19, 28, 42, '#3a88ba');
    c.rect(dx + 2, 19, 28, 6, '#79d2f5'); // top LED cooler bar glow

    const rowDrinkCols = [
      [P.SNACK_CYAN, P.WHITE_SPEC, P.SNACK_CYAN, P.INDO_BLUE_HI, P.WHITE_SPEC],
      [P.INDO_RED, P.INDO_RED, P.SNACK_ORANGE, P.INDO_YEL, P.INDO_YEL],
      [P.SNACK_GREEN, P.SNACK_GREEN, P.LEAF_HI, P.SNACK_PINK, P.SNACK_PURPLE],
      [P.SNACK_BROWN, P.CREAM_HI, P.INDO_BLUE, P.INDO_RED, P.WHITE_BASE],
    ];
    for (let r = 0; r < 4; r++) {
      const sy = 28 + r * 9;
      c.hline(dx + 2, sy + 1, 28, P.WHITE_SPEC);
      c.hline(dx + 2, sy + 2, 28, P.GLASS_DARK);
      for (let b = 0; b < 5; b++) {
        const bx = dx + 4 + b * 5;
        c.rect(bx + 1, sy - 6, 2, 1, P.WHITE_SPEC); // bottle cap
        c.rect(bx, sy - 5, 4, 6, rowDrinkCols[r][b]);
        c.vline(bx, sy - 5, 5, '#ffffff66');
      }
    }
    // Diagonal frosty glass reflection
    for (let i = 0; i < 16; i++) {
      c.px(dx + 4 + i, 35 - i, '#ffffff66');
      c.px(dx + 5 + i, 35 - i, '#e3f7ff44');
    }
  };

  drawDoor(7);
  drawDoor(41);
  // Chrome vertical door handles in center
  c.rect(37, 34, 2, 12, P.WHITE_SPEC);
  c.rect(41, 34, 2, 12, P.WHITE_SPEC);

  // Bottom compressor vent grille
  c.rect(7, 65, 66, 5, P.SLATE_DARK);
  for (let vx = 10; vx < 70; vx += 4) {
    c.vline(vx, 66, 3, P.SLATE_DEEP);
  }

  c.selectiveOutline(P.OUT);
  c.withGroundShadow(4, 69, 72, 6).savePNG('sprites/interior/indomaret_cooler.png');
}

// ============================================================================
// 7. ICE CREAM CHEST FREEZER / FREEZER ES KRIM (72x48 @ 2x = 144x96 px)
// ============================================================================
function buildIceCreamFreezer() {
  const c = new PixelCanvas(72, 48);

  // Top sliding glass lid frame
  c.bevelBox(4, 4, 64, 22, P.SLATE_DARK, P.WHITE_SPEC, P.GLASS_MID, P.SLATE_BASE);
  c.rect(6, 6, 60, 18, '#7cc9eb');
  // Colorful ice cream tubs & popsicles visible inside
  const iceCols = [P.SNACK_PINK, P.INDO_YEL_HI, P.SNACK_CYAN, P.SNACK_GREEN, P.INDO_RED_HI, P.CREAM_HI];
  for (let r = 0; r < 2; r++) {
    for (let col = 0; col < 6; col++) {
      const ix = 8 + col * 9;
      const iy = 8 + r * 8;
      c.rect(ix, iy, 7, 6, iceCols[(r * 3 + col) % iceCols.length]);
      c.hline(ix, iy, 7, P.WHITE_SPEC);
    }
  }
  // Glass lid sliding seam & reflections
  c.vline(36, 5, 20, P.SLATE_DARK);
  c.rect(33, 13, 2, 5, P.WHITE_SPEC);
  c.rect(37, 13, 2, 5, P.WHITE_SPEC);
  for (let i = 0; i < 12; i++) {
    c.px(8 + i, 18 - i, '#ffffff77');
    c.px(42 + i, 18 - i, '#ffffff77');
  }

  // Front white chest freezer body with festive ice-cream stripe!
  c.bevelBox(4, 25, 64, 18, P.SLATE_DARK, P.WHITE_SPEC, P.WHITE_BASE, P.WHITE_SHAD);
  c.rect(6, 28, 60, 4, P.INDO_RED);
  c.rect(6, 32, 60, 2, P.INDO_YEL);
  c.rect(6, 34, 60, 5, P.INDO_BLUE);
  // Small white wavy label
  c.rect(18, 35, 36, 3, P.WHITE_SPEC);
  c.rect(22, 36, 28, 1, P.INDO_RED);

  c.selectiveOutline(P.OUT);
  c.withGroundShadow(4, 41, 64, 6).savePNG('sprites/interior/indomaret_freezer.png');
}

// ============================================================================
// 8. INTERIOR EXIT MAT & GLASS DOOR THRESHOLD (64x36 @ 2x = 128x72 px)
// ============================================================================
function buildExitMat() {
  const c = new PixelCanvas(64, 36);

  // Classic Red Indomaret Welcome / Exit Mat
  c.bevelBox(6, 2, 52, 22, P.INDO_RED_DK, P.INDO_RED_HI, P.INDO_RED, P.INDO_RED_DK);
  c.frame(9, 5, 46, 16, P.INDO_YEL, null);
  // Subtle ribbed rubber mat texture
  for (let y = 7; y <= 19; y += 3) {
    c.hline(11, y, 42, '#b81a1f');
  }
  // Crisp down exit chevron arrow on mat
  c.rect(30, 8, 4, 6, P.WHITE_SPEC);
  c.hline(27, 14, 10, P.WHITE_SPEC);
  c.hline(28, 15, 8, P.WHITE_SPEC);
  c.hline(29, 16, 6, P.WHITE_SPEC);
  c.hline(30, 17, 4, P.WHITE_SPEC);
  c.hline(31, 18, 2, P.WHITE_SPEC);

  // Bottom aluminum automatic sliding glass door sill bar
  c.bevelBox(2, 26, 60, 9, P.INDO_BLUE_DK, P.GLASS_SPEC, P.GLASS_MID, P.INDO_BLUE_DK);
  c.rect(4, 28, 56, 3, P.GLASS_HI);
  c.vline(31, 26, 9, P.INDO_BLUE_DK);
  c.vline(32, 26, 9, P.INDO_BLUE_DK);

  c.savePNG('sprites/interior/indomaret_exit_mat.png');
}

// ============================================================================
// 9. CORNER PROMO BASKET & PLANT DECOR (44x48 @ 2x = 88x96 px)
// ============================================================================
function buildPromoBasket() {
  const c = new PixelCanvas(44, 48);

  // Stack of iconic Indomaret Red Shopping Baskets on left
  for (let i = 0; i < 3; i++) {
    const by = 32 - i * 5;
    c.bevelBox(4, by, 18, 10, P.INDO_RED_DK, P.INDO_RED_HI, P.INDO_RED, P.INDO_RED_DK);
    c.hline(6, by + 4, 14, P.INDO_RED_DK);
    c.hline(6, by + 7, 14, P.INDO_RED_DK);
    // Yellow handle
    c.rect(7, by - 1, 12, 2, P.INDO_YEL);
  }

  // Indoor Decorative Potted Palm on right
  c.bevelBox(26, 28, 14, 14, P.POT_DK, P.POT_HI, P.POT_BASE, P.POT_DK);
  c.rect(25, 27, 16, 3, P.POT_HI);
  // Lush green fronds
  c.ellipse(33, 22, 6, 6, P.LEAF_DARK);
  c.ellipse(30, 17, 5, 4, P.LEAF_BASE);
  c.ellipse(36, 17, 5, 4, P.LEAF_BASE);
  c.ellipse(33, 13, 4, 5, P.LEAF_HI);
  c.ellipse(27, 22, 4, 3, P.LEAF_HI);
  c.ellipse(39, 22, 4, 3, P.LEAF_HI);

  c.selectiveOutline(P.OUT);
  c.withGroundShadow(4, 40, 36, 6).savePNG('sprites/interior/indomaret_corner_decor.png');
}

// ============================================================================
// 10. EXTERIOR OPEN SLIDING GLASS DOOR OVERLAY (28x60 @ 2x = 56x120 px)
// Aligns pixel-perfectly to cx: 66..94, cy: 63..123 of indomaret.png!
// ============================================================================
function buildExteriorOpenDoorOverlay() {
  const c = new PixelCanvas(28, 60);

  // Outer blue doorframe (exact match to indomaret.png bevelBox(66, 63, 28, 53))
  c.bevelBox(0, 0, 28, 53, P.INDO_BLUE_DK, P.INDO_BLUE_HI, P.INDO_BLUE, P.INDO_BLUE_DK);

  // Bright warm interior glowing inside the open automatic sliding doorway!
  c.rect(3, 3, 22, 47, '#fff7d4');
  // Subtle interior ceiling & shelf hints visible through open doorway
  c.rect(3, 3, 22, 7, '#a8e4ff'); // bright indoor fluorescent ceiling
  c.rect(7, 15, 14, 2, P.INDO_RED); // tiny distant Indomaret interior stripe!
  c.rect(7, 17, 14, 1, P.INDO_YEL);
  c.rect(7, 18, 14, 2, P.INDO_BLUE);
  // Warm interior tiled floor perspective
  c.rect(3, 38, 22, 12, '#f5ebd1');
  c.hline(3, 43, 22, '#e3d5b3');
  c.vline(14, 38, 12, '#e3d5b3');

  // Left & Right Sliding Glass Door Panels parted open to the sides!
  c.rect(3, 3, 5, 47, P.GLASS_MID);
  c.vline(7, 3, 47, P.INDO_BLUE_DK);
  c.rect(5, 23, 1, 7, P.WHITE_SPEC); // left handle
  c.rect(20, 3, 5, 47, P.GLASS_MID);
  c.vline(20, 3, 47, P.INDO_BLUE_DK);
  c.rect(22, 23, 1, 7, P.WHITE_SPEC); // right handle

  // Warm welcoming indoor light beam spilling softly onto the porch & red mat (y: 53..59)
  c.rect(3, 52, 22, 3, '#fff3b888');
  c.rect(2, 55, 24, 3, '#fff3b855');
  c.rect(4, 58, 20, 2, '#fff3b828');

  c.savePNG('sprites/interior/indomaret_door_open.png');
}

// ============================================================================
// 11. SYNTHESIZED COZY INDOMARET DOOR CHIME & SLIDE SFX (WAV 16-bit PCM)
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

function generateInteriorSFX() {
  // Iconic Minimarket Automatic Door Chime ("Ting-Tong!" — bright warm bell G5 -> E5 -> C6 sparkle)
  {
    const dur = 0.62;
    const raw = synth(dur, (t) => {
      let s = 0;
      // Note 1: G5 (783.99 Hz) from t=0.0
      if (t >= 0.0) {
        const lt = t;
        const env = Math.min(1, lt / 0.008) * Math.exp(-lt * 6.5);
        s += (Math.sin(2 * Math.PI * 783.99 * lt) * 0.62
            + Math.sin(2 * Math.PI * 1567.98 * lt) * 0.20 * Math.exp(-lt * 10.0)
            + Math.sin(2 * Math.PI * 2351.97 * lt) * 0.07 * Math.exp(-lt * 16.0)) * env;
      }
      // Note 2: E5 (659.25 Hz) from t=0.17
      if (t >= 0.17) {
        const lt = t - 0.17;
        const env = Math.min(1, lt / 0.008) * Math.exp(-lt * 5.2);
        s += (Math.sin(2 * Math.PI * 659.25 * lt) * 0.65
            + Math.sin(2 * Math.PI * 1318.51 * lt) * 0.22 * Math.exp(-lt * 9.0)
            + Math.sin(2 * Math.PI * 1977.76 * lt) * 0.06 * Math.exp(-lt * 14.0)) * env;
      }
      return s * 0.52;
    });
    writeWav('audio/sfx/indomaret_chime.wav', raw);
  }

  // Gentle Automatic Sliding Glass Door Whoosh (subtle pneumatic slide)
  {
    let seed = 909;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return (seed / 4294967296) * 2 - 1;
    };
    const raw = synth(0.18, (t, u) => {
      const env = Math.sin(Math.PI * u) * (1.0 - 0.3 * u);
      const hum = Math.sin(2 * Math.PI * (240 + 110 * u) * t) * 0.14;
      return (rng() * 0.28 + hum) * env * 0.45;
    });
    // Smooth lowpass
    const lp = new Float32Array(raw.length);
    let y = 0;
    for (let i = 0; i < raw.length; i++) {
      y = y + 0.18 * (raw[i] - y);
      lp[i] = y;
    }
    writeWav('audio/sfx/door_slide.wav', lp);
  }
}

console.log('Generating Indomaret Interior pixel art sprites & door chime SFX...');
buildFloorTile();
buildBackWall();
buildKasirCounter();
buildKasirNpc();
buildGondolaShelf('snack', 'indomaret_shelf_snack.png');
buildGondolaShelf('sembako', 'indomaret_shelf_sembako.png');
buildDrinkCooler();
buildIceCreamFreezer();
buildExitMat();
buildPromoBasket();
buildExteriorOpenDoorOverlay();
generateInteriorSFX();
console.log('Done! All Indomaret interior sprites & SFX created.');
