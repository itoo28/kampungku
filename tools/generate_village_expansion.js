/**
 * Kampungku — Rural Village Expansion Asset Generator (@ SCALE = 2)
 * Palette: "Desa Nusantara Asri & Teduh" (100% harmonious with existing village buildings & ground!)
 *
 * Generates 16 rich Indonesian countryside landmarks, terrain, & props:
 *   Buildings (sprites/bangunan/):
 *     1. musholla.png       (304x264) — Surau / Musholla Kampung + kubah, bedug, & tempat wudhu
 *     2. balai_desa.png     (352x272) — Pendopo Balai Desa + Bendera Merah Putih & papan info
 *     3. lumbung_padi.png   (224x240) — Lumbung Padi panggung tradisional + karung gabah
 *     4. kandang_ayam.png   (256x192) — Kandang Ayam & Bebek bambu
 *     5. gapura_desa.png    (320x224) — Gapura Selamat Datang "KAMPUNGKU" (lebar jalan 128px aman!)
 *     6. sumur_desa.png     (144x176) — Sumur Timba batu kali beratap sirap
 *   Terrain & Water (sprites/lingkungan/):
 *     7. sungai_h.png       (128x128) — Kali / Sungai Desa mengalir (tileable horizontal)
 *     8. jembatan_kayu.png  (192x160) — Jembatan Kayu & Bambu melintasi kali
 *     9. kolam_ikan.png     (256x192) — Empang / Kolam Ikan desa + teratai & dermaga bambu
 *   Props (sprites/properti/):
 *    10. pohon_pisang.png   (160x176) — Rumpun Pohon Pisang + tandan & jantung pisang
 *    11. rumpun_bambu.png   (176x224) — Rumpun Bambu teduh
 *    12. tumpukan_jerami.png(128x104) — Tumpukan Jerami padi + garpu kayu
 *    13. orang_sawah.png    (96x144)  — Orang-orangan Sawah bercaping
 *    14. jemuran_baju.png   (192x128) — Jemuran Pakaian & sarung batik kampung
 *    15. gerobak_kayu.png   (152x112) — Gerobak Tani kayu + karung gabah & jagung
 *    16. batu_kali.png      (96x80)   — Batu Kali berlumut & pakis liar
 *
 * Run: node tools/generate_village_expansion.js
 */

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const SCALE = 2;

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

  line(x0, y0, x1, y1, hex) {
    let ix0 = Math.round(x0), iy0 = Math.round(y0);
    const ix1 = Math.round(x1), iy1 = Math.round(y1);
    const dx = Math.abs(ix1 - ix0), sx = ix0 < ix1 ? 1 : -1;
    const dy = -Math.abs(iy1 - iy0), sy = iy0 < iy1 ? 1 : -1;
    let err = dx + dy;
    while (true) {
      this.px(ix0, iy0, hex);
      if (ix0 === ix1 && iy0 === iy1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; ix0 += sx; }
      if (e2 <= dx) { err += dx; iy0 += sy; }
    }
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

  blit(other, ox = 0, oy = 0) {
    for (let y = 0; y < other.h; y++) {
      for (let x = 0; x < other.w; x++) {
        const rgba = other.getPx(x, y);
        if (rgba[3] > 0) this.px(ox + x, oy + y, rgba);
      }
    }
  }

  selectiveOutline(darkHex = '#261e1a') {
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
          const blend = (nD && !nU) ? 0.28 : 0.16;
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

  withGroundShadow(cx, cy, rx, ry) {
    const out = new PixelCanvas(this.w, this.h);
    out.ellipse(cx, cy, rx, ry, '#1c181426');
    out.ellipse(cx, cy, rx * 0.74, ry * 0.70, '#1c181424');
    out.blit(this, 0, 0);
    return out;
  }

  withRectShadow(x0, y0, w, h) {
    const out = new PixelCanvas(this.w, this.h);
    out.rect(x0 + 3, y0 + 1, w - 6, h, '#1c181424');
    out.rect(x0, y0 + 2, w, h - 2, '#1c18142a');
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
        const r = this.data[si], g = this.data[si + 1], b = this.data[si + 2];
        for (let sy = 0; sy < scale; sy++) {
          const rs = ((y * scale + sy) * outW + x * scale) * 4;
          for (let sx = 0; sx < scale; sx++) {
            const di = rs + sx * 4;
            outBuf[di] = r; outBuf[di + 1] = g; outBuf[di + 2] = b; outBuf[di + 3] = a;
          }
        }
      }
    }
    fs.writeFileSync(filePath, encodePNG(outW, outH, outBuf));
  }
}

// Crisp 5x7 Pixel Typography
const FONT_5X7 = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  C: ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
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
// MASTER EARTHY INDONESIAN RURAL PALETTE (100% Matched to Desa Nusantara Asri!)
// ============================================================================
const P = {
  OUT: '#261e1a',

  // Terracotta Javanese Roof Tiles (Genteng Tanah Liat)
  TERR_SPEC: '#cf825b',
  TERR_HI: '#b86843',
  TERR_BASE: '#964e32',
  TERR_SHAD: '#733824',
  TERR_DEEP: '#4f2417',

  // Thatch / Ijuk / Palm Shingle Roof
  THATCH_HI: '#ccb06e',
  THATCH_BASE: '#ad8e4e',
  THATCH_SHAD: '#826735',
  THATCH_DEEP: '#574321',

  // Weathered Sage-Teal Metal Dome (Kubah Musholla)
  DOME_SPEC: '#b8ccb0',
  DOME_HI: '#8ea889',
  DOME_BASE: '#668265',
  DOME_SHAD: '#486149',
  DOME_DEEP: '#2f4232',

  // Teak Timber (Kayu Jati)
  WOOD_HI: '#b58457',
  WOOD_BASE: '#91633d',
  WOOD_DARK: '#6e472a',
  WOOD_DEEP: '#472c1a',

  // Bamboo (Bambu & Gedek)
  BAMB_SPEC: '#e6d39c',
  BAMB_HI: '#d4ba7a',
  BAMB_BASE: '#b59a5e',
  BAMB_DARK: '#8a7241',
  BAMB_DEEP: '#5c4a28',

  // Warm Ivory Plaster Walls (Tembok Kapur Desa)
  WALL_SPEC: '#f2ead9',
  WALL_HI: '#e8dec8',
  WALL_BASE: '#d9ccb2',
  WALL_SHAD: '#bfaf93',
  WALL_DEEP: '#99886c',

  // Red Brick (Bata Merah Gapura)
  BRICK_HI: '#c26c4c',
  BRICK_BASE: '#a15035',
  BRICK_DARK: '#7a3824',
  BRICK_DEEP: '#542416',

  // River Stone (Batu Kali)
  STONE_SPEC: '#ded7c8',
  STONE_HI: '#c7bfb0',
  STONE_BASE: '#a8a090',
  STONE_DARK: '#827a6d',
  STONE_DEEP: '#59534a',

  // Grass & Tropical Foliage (Earthy Olive-Emerald)
  GRASS_HI: '#8d9e58',
  GRASS_LIGHT: '#7e914d',
  GRASS_BASE: '#6e8242',
  GRASS_MID: '#617538',
  GRASS_DARK: '#4f632e',
  GRASS_DEEP: '#3b4d23',

  LEAF_SPEC: '#9cb05d',
  LEAF_HI: '#7e9649',
  LEAF_BASE: '#607a37',
  LEAF_DARK: '#475e28',
  LEAF_DEEP: '#32451d',

  // Calm Rural River & Fishpond Water (Air Kali & Empang Asri!)
  RIVER_DEEP: '#3c5454',
  RIVER_MID: '#4e6c6b',
  RIVER_LIGHT: '#668782',
  RIVER_FOAM: '#c2d1c4',
  RIVER_GLINT: '#d8e3d5',

  // Earthy Accents (Red-White Flag, Straw Gold, Lantern, Cloth, Banana Flower)
  FLAG_RED: '#b83932',
  FLAG_RED_HI: '#d45148',
  FLAG_WHITE: '#f2ece1',
  GOLD_SPEC: '#f0da8c',
  GOLD_HI: '#dfc16c',
  GOLD_BASE: '#c49d4b',
  GOLD_DARK: '#947130',
  LAMP_CORE: '#fff2bf',
  LAMP_AMBER: '#e8bd61',
  MAROON: '#7d3038',
  MAROON_HI: '#9e444d',
  CLOTH_BATIK: '#8c4c34',
  CLOTH_SARUNG: '#4c734b',
  CLOTH_BLUE: '#4b6d8a',
  CLOTH_CREAM: '#ebe1c8',
  KOI_ORANGE: '#cf7444',
  LOTUS_PINK: '#d9989a',
  DIRT_MID: '#734e31',
  DIRT_DARK: '#573923',
  DIRT_DEEP: '#3b2516',
};

// Helper: Curved Javanese Terracotta Tile Roof
function drawTiledRoof(c, cx, topY, topW, botW, h, palette = 'terr', seed = 11) {
  const pal = palette === 'thatch'
    ? { spec: P.THATCH_HI, hi: P.THATCH_HI, base: P.THATCH_BASE, shad: P.THATCH_SHAD, deep: P.THATCH_DEEP }
    : { spec: P.TERR_SPEC, hi: P.TERR_HI, base: P.TERR_BASE, shad: P.TERR_SHAD, deep: P.TERR_DEEP };

  for (let dy = 0; dy < h; dy++) {
    const t = dy / Math.max(1, h - 1);
    const curve = Math.pow(t, 0.85);
    const curW = topW + (botW - topW) * curve;
    const x0 = Math.round(cx - curW / 2);
    const x1 = Math.round(cx + curW / 2);
    const y = topY + dy;
    const rowIdx = Math.floor(dy / 5);
    const rowLocal = dy % 5;

    for (let x = x0; x <= x1; x++) {
      let col = pal.base;
      if (dy <= 1) col = pal.spec;
      else if (dy === h - 1) col = pal.deep;
      else if (palette === 'thatch') {
        const n = hash2(x, dy >> 1, seed);
        col = n > 0.65 ? pal.hi : (n < 0.25 ? pal.shad : pal.base);
        if (dy > h - 4 && (x % 3 === 0)) col = pal.deep;
      } else {
        const tilePhase = ((x - x0) + (rowIdx % 2) * 3) % 6;
        if (rowLocal === 0) col = pal.hi;
        else if (rowLocal === 4) col = pal.deep;
        else if (tilePhase === 0) col = pal.shad;
        else if (tilePhase === 2) col = pal.hi;
        if (dy > h - 3) col = pal.shad;
        if (hash2(Math.floor(x / 6), rowIdx, seed) > 0.78 && rowLocal < 3) col = pal.spec;
      }
      if (x === x0 || x === x1) col = pal.deep;
      c.px(x, y, col);
    }
  }
  // Wooden ridge beam along crest
  c.hline(Math.round(cx - topW / 2) + 1, topY, topW - 2, pal.spec);
  c.hline(Math.round(cx - topW / 2), topY + 1, topW, pal.shad);
}

// Helper: Plaster Wall with Subtle Texture & Stone Plinth
function drawPlasterWall(c, x, y, w, h, seed = 21) {
  c.rect(x, y, w, h, P.WALL_BASE);
  c.hline(x, y, w, P.WALL_SHAD);
  c.rect(x, y, w, 3, P.WALL_SHAD); // under-eave shadow
  for (let py = y + 4; py < y + h - 8; py++) {
    for (let px = x + 1; px < x + w - 1; px++) {
      const n = hash2(px >> 1, py >> 1, seed);
      if (n > 0.84) c.px(px, py, P.WALL_HI);
      else if (n < 0.14) c.px(px, py, P.WALL_SHAD);
    }
  }
  // Stone plinth foundation
  const py0 = y + h - 8;
  c.rect(x, py0, w, 8, P.STONE_BASE);
  c.hline(x, py0, w, P.STONE_HI);
  c.hline(x, y + h - 1, w, P.STONE_DEEP);
  for (let sx = x + 6; sx < x + w - 2; sx += 9) {
    c.vline(sx, py0 + 1, 6, P.STONE_DARK);
  }
}

// Helper: Woven Bamboo Wall (Gedek)
function drawGedekWall(c, x, y, w, h) {
  c.rect(x, y, w, h, P.BAMB_BASE);
  for (let py = y; py < y + h; py++) {
    for (let px = x; px < x + w; px++) {
      const pat = ((px >> 1) + (py >> 1)) % 2;
      if (pat === 0) c.px(px, py, (px + py) % 4 === 0 ? P.BAMB_HI : P.BAMB_BASE);
      else c.px(px, py, P.BAMB_DARK);
    }
  }
  c.frame(x, y, w, h, P.WOOD_DEEP);
}

// ============================================================================
// 1. MUSHOLLA / SURAU KAMPUNG (152x132 @ 2x = 304x264 px)
// ============================================================================
function buildMusholla() {
  const c = new PixelCanvas(152, 132);

  // Raised tiled verandah base & stone foundation
  c.bevelBox(14, 108, 124, 16, P.STONE_DEEP, P.STONE_SPEC, P.STONE_HI, P.STONE_DARK);
  for (let x = 22; x < 134; x += 12) c.vline(x, 110, 12, P.STONE_BASE);
  // Central entrance steps
  c.bevelBox(58, 118, 36, 8, P.STONE_DEEP, P.STONE_SPEC, P.STONE_BASE, P.STONE_DARK);
  c.hline(60, 122, 32, P.STONE_DEEP);

  // Main ivory plaster prayer hall walls
  drawPlasterWall(c, 22, 62, 108, 50, 101);
  // Subtle sage-green decorative trim band along lower wall
  c.rect(23, 98, 106, 6, P.DOME_BASE);
  c.hline(23, 98, 106, P.DOME_HI);
  c.hline(23, 103, 106, P.DOME_DEEP);

  // 4 Wooden Serambi Porch Pillars + Carved Railing
  for (const px of [18, 48, 100, 130]) {
    c.bevelBox(px, 60, 6, 52, P.WOOD_DEEP, P.WOOD_HI, P.WOOD_BASE, P.WOOD_DARK);
    c.rect(px - 1, 107, 8, 5, P.STONE_DARK);
  }
  // Left & Right carved wooden porch balustrades
  c.bevelBox(24, 96, 24, 12, P.WOOD_DEEP, P.WOOD_HI, P.WOOD_BASE, P.WOOD_DARK);
  c.bevelBox(106, 96, 24, 12, P.WOOD_DEEP, P.WOOD_HI, P.WOOD_BASE, P.WOOD_DARK);
  for (let bx = 28; bx < 46; bx += 4) c.vline(bx, 99, 7, P.WOOD_DEEP);
  for (let bx = 110; bx < 128; bx += 4) c.vline(bx, 99, 7, P.WOOD_DEEP);

  // Twin Arched Wooden-Lattice Windows (Left & Right — glow warmly at night!)
  for (const wx of [29, 105]) {
    c.bevelBox(wx, 72, 18, 22, P.WOOD_DEEP, P.WOOD_HI, P.DOME_DEEP, P.WOOD_DARK);
    c.rect(wx + 2, 74, 14, 18, '#667b7d');
    // Pointed arch top corner trims
    c.rect(wx + 2, 74, 3, 3, P.WOOD_BASE);
    c.rect(wx + 13, 74, 3, 3, P.WOOD_BASE);
    // Warm timber lattice mullions
    c.vline(wx + 9, 74, 18, P.WOOD_DARK);
    c.hline(wx + 2, 83, 14, P.WOOD_DARK);
  }

  // Central Double Teak Arched Entrance Doorway + Calligraphy Plaque
  c.bevelBox(62, 71, 28, 39, P.WOOD_DEEP, P.WOOD_HI, P.WOOD_BASE, P.WOOD_DARK);
  c.vline(76, 73, 35, P.WOOD_DEEP);
  c.rect(65, 76, 9, 13, P.WOOD_DARK);
  c.rect(78, 76, 9, 13, P.WOOD_DARK);
  c.rect(65, 92, 9, 13, P.WOOD_DARK);
  c.rect(78, 92, 9, 13, P.WOOD_DARK);
  c.px(73, 91, P.GOLD_HI);
  c.px(78, 91, P.GOLD_HI);
  // Crisp green-gold "MUSHOLLA" fascia nameplate above doorway!
  c.bevelBox(48, 56, 56, 13, P.DOME_DEEP, P.DOME_HI, P.DOME_BASE, P.DOME_SHAD);
  drawText5x7(c, 'MUSHOLLA', 76, 59, P.GOLD_SPEC, P.DOME_DEEP, 1);

  // Iconic Hanging Wooden Bedug (Mosque Drum) on Left Serambi!
  c.vline(32, 62, 18, P.WOOD_DEEP);
  c.vline(42, 62, 18, P.WOOD_DEEP);
  c.bevelBox(28, 79, 18, 12, P.WOOD_DEEP, P.WOOD_HI, P.WOOD_BASE, P.WOOD_DARK);
  c.ellipse(29, 85, 2.5, 5.5, P.WALL_HI); // drumhead leather!
  c.ellipse(45, 85, 2.5, 5.5, P.WALL_SHAD);

  // Authentic Stone Tempat Wudhu (Ablution Faucet & Basin) on Right Side!
  c.bevelBox(133, 95, 14, 17, P.STONE_DEEP, P.STONE_SPEC, P.STONE_BASE, P.STONE_DARK);
  c.rect(135, 99, 10, 9, P.RIVER_MID);
  c.hline(135, 99, 10, P.RIVER_FOAM);
  c.rect(134, 91, 4, 4, P.STONE_HI); // brass/iron tap pipe
  c.vline(137, 94, 5, P.RIVER_GLINT); // clear water trickle!

  // Two-Tiered Traditional Javanese Limasan/Tajug Roof!
  drawTiledRoof(c, 76, 36, 102, 142, 24, 'terr', 105);
  drawTiledRoof(c, 76, 20, 42, 92, 18, 'terr', 109);

  // Weathered Sage-Green Onion Dome (Kubah) + Gold Crescent Spire (Mustaka)!
  c.ellipse(76, 15, 13, 9, P.DOME_SHAD);
  c.ellipse(75, 14, 11, 8, P.DOME_BASE);
  c.ellipse(72, 12, 6, 4.5, P.DOME_HI);
  c.ellipse(71, 11, 3, 2, P.DOME_SPEC);
  c.rect(64, 19, 24, 3, P.DOME_DEEP);
  // Spire & subtle crescent
  c.vline(76, 2, 5, P.GOLD_BASE);
  c.px(75, 3, P.GOLD_SPEC);
  c.px(77, 3, P.GOLD_HI);
  c.px(76, 2, P.GOLD_SPEC);

  // Hanging porch lantern (outline-safe, glow added after outline!)
  c.vline(76, 69, 3, P.WOOD_DEEP);
  c.rect(74, 71, 4, 4, P.LAMP_AMBER);
  c.px(75, 72, P.LAMP_CORE);

  c.selectiveOutline(P.OUT);
  c.withRectShadow(12, 118, 128, 10).savePNG('sprites/bangunan/musholla.png');
}

// ============================================================================
// 2. BALAI DESA / PENDOPO KAMPUNG (176x136 @ 2x = 352x272 px)
// ============================================================================
function buildBalaiDesa() {
  const c = new PixelCanvas(176, 136);

  // Grand Elevated Stone Pendopo Terrace + Wide Center Steps
  c.bevelBox(12, 106, 152, 20, P.STONE_DEEP, P.STONE_SPEC, P.STONE_HI, P.STONE_DARK);
  for (let x = 20; x < 158; x += 14) c.vline(x, 108, 14, P.STONE_BASE);
  // Central staircase
  c.bevelBox(66, 117, 44, 11, P.STONE_DEEP, P.STONE_SPEC, P.STONE_BASE, P.STONE_DARK);
  c.hline(68, 121, 40, P.STONE_DEEP);
  c.hline(68, 124, 40, P.STONE_DEEP);

  // Recessed Back Plaster Office Wall (Behind Open Pendopo Hall!)
  drawPlasterWall(c, 26, 66, 124, 42, 201);
  // Double Teak Office Door + Left/Right Tall Glass Windows
  c.bevelBox(76, 74, 24, 32, P.WOOD_DEEP, P.WOOD_HI, P.WOOD_BASE, P.WOOD_DARK);
  c.vline(88, 76, 28, P.WOOD_DEEP);
  for (const wx of [38, 114]) {
    c.bevelBox(wx, 75, 24, 20, P.WOOD_DEEP, P.WOOD_HI, '#5e7a82', P.WOOD_DARK);
    c.vline(wx + 12, 76, 18, P.WOOD_DARK);
    c.hline(wx + 1, 85, 22, P.WOOD_DARK);
    c.px(wx + 4, 78, P.WALL_SPEC);
  }
  // Wooden Village Meeting Table & Woven Tikar Mat in Open Pendopo Front
  c.rect(58, 102, 60, 6, P.THATCH_BASE);
  c.hline(58, 102, 60, P.THATCH_HI);
  c.bevelBox(68, 95, 40, 8, P.WOOD_DEEP, P.WOOD_HI, P.WOOD_BASE, P.WOOD_DARK);

  // 4 Carved Teak Soko Guru Pillars supporting the Pendopo Eaves!
  for (const px of [20, 56, 114, 150]) {
    c.bevelBox(px, 60, 7, 50, P.WOOD_DEEP, P.WOOD_HI, P.WOOD_BASE, P.WOOD_DARK);
    c.rect(px - 1, 105, 9, 6, P.STONE_DARK); // carved stone umpak pedestal!
    c.hline(px, 105, 7, P.STONE_HI);
  }
  // Decorative Carved Teak Frieze Beam (Lisplang Pendopo)
  c.bevelBox(16, 56, 144, 7, P.WOOD_DEEP, P.GOLD_HI, P.WOOD_BASE, P.WOOD_DARK);

  // Two-Tier Javanese Joglo Roof (Grand Pyramidal Center + Wide Skirt!)
  drawTiledRoof(c, 88, 34, 114, 162, 24, 'terr', 205);
  drawTiledRoof(c, 88, 10, 26, 98, 26, 'terr', 209);
  // Terracotta ridge ornaments (Makuta Joglo)
  c.rect(74, 8, 28, 3, P.TERR_SPEC);
  c.px(75, 7, P.GOLD_HI);
  c.px(100, 7, P.GOLD_HI);

  // Prominent Wooden Signboard "BALAI DESA" mounted proudly on front beam!
  c.bevelBox(48, 48, 80, 15, P.WOOD_DEEP, P.GOLD_HI, P.WOOD_DARK, P.WOOD_DEEP);
  c.hline(50, 50, 76, P.FLAG_RED);
  drawText5x7(c, 'BALAI DESA', 88, 53, P.WALL_SPEC, P.WOOD_DEEP, 1);

  // Village Wooden Notice Board (Papan Pengumuman Desa) on Front Left
  c.vline(30, 100, 14, P.WOOD_DEEP);
  c.vline(46, 100, 14, P.WOOD_DEEP);
  c.bevelBox(27, 87, 23, 15, P.WOOD_DEEP, P.WOOD_HI, P.BAMB_HI, P.BAMB_DARK);
  c.rect(30, 90, 6, 8, P.WALL_SPEC); // pinned paper notice 1
  c.rect(38, 90, 8, 5, P.GOLD_SPEC); // pinned notice 2
  c.rect(38, 96, 6, 4, P.WALL_HI);

  // Proud Indonesian Bendera Merah Putih Flagpole on Front Right (fits cleanly inside 176px!)
  c.bevelBox(151, 110, 12, 14, P.STONE_DEEP, P.STONE_SPEC, P.STONE_BASE, P.STONE_DARK);
  c.rect(156, 14, 3, 98, P.STONE_HI);
  c.vline(156, 14, 98, P.STONE_SPEC);
  c.vline(158, 14, 98, P.STONE_DARK);
  c.rect(155, 12, 5, 3, P.GOLD_HI); // brass finial
  // Gently rippling Merah-Putih flag (x = 159..172, zero right-edge clipping!)
  for (let fx = 0; fx < 14; fx++) {
    const wave = Math.round(Math.sin(fx * 0.5) * 1.0);
    c.rect(159 + fx, 16 + wave, 1, 5, fx % 5 === 1 ? P.FLAG_RED_HI : P.FLAG_RED);
    c.rect(159 + fx, 21 + wave, 1, 5, fx % 5 === 3 ? P.WALL_SHAD : P.FLAG_WHITE);
  }

  c.selectiveOutline(P.OUT);
  c.withRectShadow(10, 120, 156, 10).savePNG('sprites/bangunan/balai_desa.png');
}

// ============================================================================
// 3. LUMBUNG PADI TRADISIONAL (112x120 @ 2x = 224x240 px)
// ============================================================================
function buildLumbungPadi() {
  const c = new PixelCanvas(112, 120);

  // 4 Sturdy Timber Stilts (Tiang Panggung) + Anti-Mouse Wooden Discs
  for (const sx of [26, 44, 62, 80]) {
    c.bevelBox(sx, 74, 7, 38, P.WOOD_DEEP, P.WOOD_HI, P.WOOD_BASE, P.WOOD_DARK);
    c.rect(sx - 2, 86, 11, 3, P.WOOD_DARK); // traditional anti-pest collar
  }
  // Cross bracing beams under platform
  c.bevelBox(22, 72, 68, 7, P.WOOD_DEEP, P.WOOD_HI, P.WOOD_BASE, P.WOOD_DARK);

  // Plump Burlap Rice Sacks (Karung Gabah) stacked neatly underneath lumbung!
  for (const [bx, by] of [[34, 104], [49, 105], [41, 96]]) {
    c.ellipse(bx, by, 9, 6.5, P.BAMB_DARK);
    c.ellipse(bx - 1, by - 1, 7.5, 5.2, P.BAMB_HI);
    c.ellipse(bx - 2, by - 2, 4, 2.5, P.BAMB_SPEC);
    c.hline(bx - 3, by - 5, 6, P.WOOD_DEEP); // tied rope neck
  }

  // Elevated Woven Bamboo Grain Chamber (Slightly tapered Indonesian silhouette!)
  drawGedekWall(c, 26, 44, 60, 30);
  // Small Wooden Hatch Door on Front
  c.bevelBox(46, 51, 20, 22, P.WOOD_DEEP, P.WOOD_HI, P.WOOD_BASE, P.WOOD_DARK);
  c.hline(48, 60, 16, P.WOOD_DEEP);
  c.rect(61, 61, 2, 3, P.GOLD_HI);

  // Leaning Split-Bamboo Access Ladder on Right!
  c.line(74, 74, 86, 112, P.BAMB_DEEP);
  c.line(75, 74, 87, 112, P.BAMB_HI);
  c.line(83, 74, 95, 112, P.BAMB_DEEP);
  c.line(84, 74, 96, 112, P.BAMB_HI);
  for (let r = 0; r < 5; r++) {
    const ry = 80 + r * 7;
    const rx = 76 + r * 2;
    c.hline(rx, ry, 9, P.BAMB_HI);
    c.hline(rx, ry + 1, 9, P.BAMB_DEEP);
  }

  // Tall Steep Curved Thatched / Ijuk Roof (Classic Nusantara Lumbung Dome-A-Frame!)
  drawTiledRoof(c, 56, 8, 18, 94, 42, 'thatch', 301);
  // Crossed Bamboo Ridge Finials
  c.line(44, 11, 50, 4, P.WOOD_DEEP);
  c.line(68, 11, 62, 4, P.WOOD_DEEP);
  c.hline(46, 8, 20, P.WOOD_BASE);

  c.selectiveOutline(P.OUT);
  c.withRectShadow(20, 108, 76, 9).savePNG('sprites/bangunan/lumbung_padi.png');
}

// ============================================================================
// 4. KANDANG AYAM & BEBEK BAMBU (128x96 @ 2x = 256x192 px)
// ============================================================================
function buildKandangAyam() {
  const c = new PixelCanvas(128, 96);

  // Left Rustic Elevated Bamboo Coop House
  for (const sx of [16, 62]) {
    c.bevelBox(sx, 62, 6, 22, P.WOOD_DEEP, P.WOOD_HI, P.WOOD_BASE, P.WOOD_DARK);
  }
  drawGedekWall(c, 14, 34, 56, 32);
  // Slatted Bamboo Ventilation Window
  c.bevelBox(20, 40, 22, 14, P.WOOD_DEEP, P.WOOD_DARK, P.DIRT_DEEP, P.WOOD_DEEP);
  for (let vx = 24; vx < 40; vx += 4) c.vline(vx, 41, 12, P.BAMB_HI);
  // Small Dark Coop Door + Wooden Chicken Ramp!
  c.bevelBox(47, 44, 16, 20, P.WOOD_DEEP, P.WOOD_DARK, P.DIRT_DEEP, P.WOOD_DEEP);
  // Angled wooden ramp with rungs
  for (let i = 0; i < 16; i++) {
    c.rect(52 + i, 62 + Math.round(i * 0.9), 8, 2, i % 4 === 0 ? P.WOOD_DEEP : P.WOOD_HI);
  }

  // Sloped Terracotta & Bamboo Shingle Coop Roof
  drawTiledRoof(c, 42, 14, 54, 74, 24, 'terr', 401);

  // Right Fenced Bamboo Chicken Pen Yard
  c.bevelBox(70, 56, 48, 4, P.BAMB_DEEP, P.BAMB_HI, P.BAMB_BASE, P.BAMB_DARK);
  c.bevelBox(70, 68, 48, 4, P.BAMB_DEEP, P.BAMB_HI, P.BAMB_BASE, P.BAMB_DARK);
  for (const fx of [72, 88, 104, 114]) {
    c.bevelBox(fx, 49, 5, 34, P.BAMB_DEEP, P.BAMB_HI, P.BAMB_BASE, P.BAMB_DARK);
    c.rect(fx - 1, 56, 7, 2, P.WOOD_DEEP);
    c.rect(fx - 1, 68, 7, 2, P.WOOD_DEEP);
  }
  // Wooden water & grain trough inside yard
  c.bevelBox(80, 74, 24, 8, P.WOOD_DEEP, P.WOOD_HI, P.RIVER_LIGHT, P.WOOD_DARK);
  c.hline(82, 76, 20, P.RIVER_FOAM);

  c.selectiveOutline(P.OUT);

  // Composite soft un-outlined scratched earth patch + scattered grains underneath!
  const out = new PixelCanvas(128, 96);
  out.ellipse(64, 79, 56, 13, '#734e3178');
  out.ellipse(64, 78, 46, 10, '#8a6846aa');
  for (const [gx, gy] of [[78, 84], [85, 86], [92, 83], [97, 87], [81, 81], [103, 84]]) {
    out.px(gx, gy, P.GOLD_HI);
    out.px(gx + 1, gy, P.GOLD_BASE);
  }
  out.blit(c, 0, 0);
  out.savePNG('sprites/bangunan/kandang_ayam.png');
}

// ============================================================================
// 5. GAPURA SELAMAT DATANG "KAMPUNGKU" (160x112 @ 2x = 320x224 px)
//    Center open roadway span: x = 42..118 (76 logical px = 152 real px > 128px road!)
// ============================================================================
function buildGapuraDesa() {
  const c = new PixelCanvas(160, 112);

  // Twin Authentic Javanese Red-Brick & Ivory-Plaster Gate Pillars (Left: 14..40, Right: 120..146)
  for (const px of [14, 120]) {
    // Wide stone pedestal base
    c.bevelBox(px - 2, 92, 30, 14, P.STONE_DEEP, P.STONE_SPEC, P.STONE_BASE, P.STONE_DARK);
    // Red-brick lower shaft with mortar lines
    c.bevelBox(px, 50, 26, 44, P.BRICK_DEEP, P.BRICK_HI, P.BRICK_BASE, P.BRICK_DARK);
    for (let by = 56; by < 92; by += 6) {
      c.hline(px + 1, by, 24, P.BRICK_DEEP);
      for (let bx = px + 5 + ((by / 6) % 2) * 4; bx < px + 24; bx += 8) {
        c.vline(bx, by - 5, 5, P.BRICK_DEEP);
      }
    }
    // Cream plaster decorative inset panel on pillar face
    c.bevelBox(px + 6, 58, 14, 26, P.STONE_DEEP, P.WALL_SPEC, P.WALL_BASE, P.WALL_SHAD);
    c.rect(px + 10, 62, 6, 18, P.GOLD_BASE);
    c.rect(px + 11, 63, 4, 16, P.GOLD_HI);

    // Traditional Tiered Terracotta Pillar Cap (Mahkota Gapura)
    drawTiledRoof(c, px + 13, 34, 12, 34, 18, 'terr', 501 + px);

    // Warm Hanging Gate Lantern on Inner Side of Pillar!
    const lx = px < 80 ? px + 26 : px - 8;
    c.rect(lx, 56, 8, 3, P.WOOD_DEEP);
    c.bevelBox(lx + 1, 59, 6, 8, P.WOOD_DEEP, P.LAMP_CORE, P.LAMP_AMBER, P.GOLD_DARK);
  }

  // Grand Archway Crossbeam Spanning Road (y = 18..40, high above walking player!)
  c.bevelBox(20, 20, 120, 22, P.WOOD_DEEP, P.WOOD_HI, P.WOOD_BASE, P.WOOD_DARK);
  // Subtle red-white independence ribbon band across top of signboard
  c.rect(24, 22, 112, 3, P.FLAG_RED);
  c.rect(24, 25, 112, 2, P.FLAG_WHITE);
  // Crisp framed signboard: "KAMPUNGKU"
  c.bevelBox(36, 27, 88, 13, P.WOOD_DEEP, P.WALL_SPEC, P.WALL_HI, P.WALL_SHAD);
  drawText5x7(c, 'KAMPUNGKU', 80, 30, P.BRICK_DEEP, P.WALL_SPEC, 2);

  // Sloped Terracotta Archway Crown Roof above Crossbeam
  drawTiledRoof(c, 80, 6, 86, 132, 16, 'terr', 515);

  // Festive Muted Red-White Rural Pennant Garland hanging softly under arch!
  for (let i = 0; i < 9; i++) {
    const gx = 46 + i * 8;
    const sag = Math.round(Math.sin((i / 8) * Math.PI) * 5);
    const col = i % 2 === 0 ? P.FLAG_RED : P.FLAG_WHITE;
    c.rect(gx, 42 + sag, 5, 4, col);
    c.rect(gx + 1, 46 + sag, 3, 2, col);
    c.px(gx + 2, 48 + sag, col);
  }

  c.selectiveOutline(P.OUT);

  // Separate shadows under left & right pillars ONLY (center road stays clean!)
  const out = new PixelCanvas(160, 112);
  out.ellipse(27, 105, 17, 5, '#1c181428');
  out.ellipse(133, 105, 17, 5, '#1c181428');
  // Soft borderless warm lantern halos AFTER selectiveOutline!
  out.ellipse(43, 63, 7.5, 7.0, '#e8bd6126');
  out.ellipse(117, 63, 7.5, 7.0, '#e8bd6126');
  out.blit(c, 0, 0);
  out.savePNG('sprites/bangunan/gapura_desa.png');
}

// ============================================================================
// 6. SUMUR TIMBA BATU KALI (72x88 @ 2x = 144x176 px)
// ============================================================================
function buildSumurDesa() {
  const c = new PixelCanvas(72, 88);

  // Wet mossy stone splash apron around base
  c.ellipse(36, 74, 26, 10, P.STONE_DARK);
  c.ellipse(36, 73, 22, 8, P.STONE_BASE);

  // Circular Mossy River-Stone Well Wall
  c.ellipse(36, 70, 18, 9, P.STONE_DEEP);
  c.rect(18, 52, 36, 18, P.STONE_BASE);
  c.ellipse(36, 52, 18, 8, P.STONE_HI);
  c.ellipse(36, 52, 14, 6, P.RIVER_DEEP); // deep cool well water inside!
  c.ellipse(34, 53, 8, 3, P.RIVER_MID);
  c.hline(31, 52, 6, P.RIVER_GLINT);
  // Stone masonry courses + green moss patches
  for (let sy = 58; sy < 70; sy += 5) {
    c.hline(19, sy, 34, P.STONE_DEEP);
    for (let sx = 22 + (sy % 2) * 4; sx < 50; sx += 8) c.vline(sx, sy - 4, 4, P.STONE_DARK);
  }
  c.rect(20, 62, 5, 4, P.GRASS_DARK);
  c.px(22, 62, P.GRASS_HI);
  c.rect(47, 64, 5, 3, P.GRASS_DARK);

  // Twin Teak Timber Roof Posts + Crossbar Windlass & Rope Bucket!
  c.bevelBox(16, 26, 5, 34, P.WOOD_DEEP, P.WOOD_HI, P.WOOD_BASE, P.WOOD_DARK);
  c.bevelBox(51, 26, 5, 34, P.WOOD_DEEP, P.WOOD_HI, P.WOOD_BASE, P.WOOD_DARK);
  c.rect(20, 34, 32, 4, P.WOOD_BASE);
  c.hline(20, 34, 32, P.WOOD_HI);
  c.rect(31, 33, 10, 6, P.BAMB_BASE); // coiled rope drum
  c.vline(36, 39, 13, P.BAMB_HI);
  // Wooden water bucket resting on front rim
  c.bevelBox(44, 58, 10, 11, P.WOOD_DEEP, P.WOOD_HI, P.WOOD_BASE, P.WOOD_DARK);
  c.hline(45, 62, 8, P.STONE_HI); // iron hoop

  // Shingled Terracotta Well Canopy Roof
  drawTiledRoof(c, 36, 8, 36, 62, 20, 'terr', 601);

  c.selectiveOutline(P.OUT);
  c.withGroundShadow(36, 75, 26, 8).savePNG('sprites/bangunan/sumur_desa.png');
}

// ============================================================================
// 7. KALI / SUNGAI DESA MENGALIR (sprites/lingkungan/sungai_h.png) - 64x64 @ 2x = 128x128 (Tileable H!)
// ============================================================================
function buildSungaiH() {
  const c = new PixelCanvas(64, 64);
  const TAU = Math.PI * 2;

  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const u = (x / 64) * TAU;
      const topBank = 9 + Math.round(Math.sin(u * 2) * 1.4);
      const botBank = 54 + Math.round(Math.cos(u * 2 + 0.8) * 1.4);
      const n = hash2(x >> 1, y >> 1, 701);

      if (y < topBank - 3 || y > botBank + 3) {
        // Blends seamlessly with olive village grass!
        c.px(x, y, n > 0.72 ? P.GRASS_LIGHT : (n < 0.22 ? P.GRASS_MID : P.GRASS_BASE));
      } else if (y < topBank || y > botBank) {
        // Mossy river-stone & earthy embankment edge
        const isStone = ((x + (y > 32 ? 3 : 0)) % 9) < 5;
        if (isStone) {
          c.px(x, y, y === topBank - 1 || y === botBank + 1 ? P.STONE_DEEP : (n > 0.5 ? P.STONE_BASE : P.STONE_DARK));
        } else {
          c.px(x, y, n > 0.5 ? P.DIRT_MID : P.GRASS_DARK);
        }
      } else {
        // Calm Reflective Earthy-Teal Indonesian Rural River Water (gentle horizontal current!)
        const distTop = y - topBank;
        const distBot = botBank - y;
        let col = P.RIVER_MID;
        if (distTop <= 4) col = P.RIVER_DEEP; // shaded bank depth!
        else if (distBot <= 2) col = P.RIVER_DEEP;
        else if (Math.sin(u + Math.cos(y * 0.45) * 0.9) > 0.62 && (y % 4 < 2)) col = P.RIVER_LIGHT;
        else if (n < 0.14) col = P.RIVER_DEEP;
        c.px(x, y, col);
      }
    }
  }

  // Gentle horizontal flowing current foam streaks (seamlessly tileable!)
  for (const [fx, fy, len] of [[6, 19, 10], [34, 24, 12], [18, 34, 14], [46, 40, 10], [8, 45, 9], [28, 16, 8]]) {
    for (let i = 0; i < len; i++) {
      c.px((fx + i) % 64, fy, (i === 0 || i === len - 1) ? P.RIVER_LIGHT : P.RIVER_FOAM);
    }
  }
  // Subtle submerged river pebbles near shallow edge
  for (const [px, py] of [[12, 13], [42, 14], [24, 49], [52, 48]]) {
    c.ellipse(px, py, 2.2, 1.4, P.STONE_DEEP);
    c.px(px, py - 1, P.RIVER_LIGHT);
  }

  c.savePNG('sprites/lingkungan/sungai_h.png');
}

// ============================================================================
// 8. JEMBATAN KAYU & BAMBU DESA (sprites/lingkungan/jembatan_kayu.png) - 96x80 @ 2x = 192x160
// ============================================================================
function buildJembatanKayu() {
  const c = new PixelCanvas(96, 80);

  // Subtle shadow cast onto river beneath bridge deck
  c.rect(12, 10, 72, 62, '#1c181428');

  // Stone Abutment Anchors on Top & Bottom Riverbanks
  c.bevelBox(14, 1, 68, 9, P.STONE_DEEP, P.STONE_SPEC, P.STONE_BASE, P.STONE_DARK);
  c.bevelBox(14, 70, 68, 9, P.STONE_DEEP, P.STONE_SPEC, P.STONE_BASE, P.STONE_DARK);

  // Warm Weathered Timber Plank Walkway Deck (Spanning y = 7..73!)
  c.bevelBox(16, 7, 64, 66, P.WOOD_DEEP, P.WOOD_HI, P.WOOD_BASE, P.WOOD_DARK);
  for (let py = 11; py < 71; py += 5) {
    c.hline(17, py, 62, P.WOOD_DEEP);
    c.hline(17, py + 1, 62, (py % 10 === 1) ? P.WOOD_HI : P.WOOD_BASE);
    // Tiny wood plank nail heads
    c.px(21, py + 2, P.STONE_DEEP);
    c.px(74, py + 2, P.STONE_DEEP);
    // Subtle worn lighter center footpath
    if (py % 10 === 6) c.hline(34, py + 2, 28, P.WOOD_HI);
  }

  // Left & Right Sturdy Bamboo-and-Timber Handrails + Rope Lashings!
  for (const rx of [12, 78]) {
    // Vertical side handrail beam
    c.bevelBox(rx, 4, 6, 72, P.BAMB_DEEP, P.BAMB_SPEC, P.BAMB_BASE, P.BAMB_DARK);
    // 4 stout timber handrail posts along each side
    for (const postY of [3, 25, 47, 69]) {
      c.bevelBox(rx - 2, postY, 10, 8, P.WOOD_DEEP, P.WOOD_HI, P.WOOD_BASE, P.WOOD_DARK);
      c.hline(rx - 1, postY + 5, 8, P.WOOD_DEEP); // dark ijuk rope tie
    }
  }

  c.savePNG('sprites/lingkungan/jembatan_kayu.png');
}

// ============================================================================
// 9. EMPANG / KOLAM IKAN DESA (sprites/lingkungan/kolam_ikan.png) - 128x96 @ 2x = 256x192
// ============================================================================
function buildKolamIkan() {
  const c = new PixelCanvas(128, 96);

  for (let y = 0; y < 96; y++) {
    for (let x = 0; x < 128; x++) {
      const nx = (x - 64) / 56;
      const ny = (y - 48) / 40;
      const wobble = Math.sin(x * 0.14) * 0.04 + Math.cos(y * 0.16) * 0.04;
      const dist = nx * nx + ny * ny + wobble;
      const n = hash2(x >> 1, y >> 1, 901);

      if (dist > 1.06) {
        // Outer seamless village grass
        c.px(x, y, n > 0.7 ? P.GRASS_LIGHT : (n < 0.2 ? P.GRASS_MID : P.GRASS_BASE));
      } else if (dist > 0.90) {
        // Organic grassy & earthy pond bank with occasional mossy rocks (no zebra stripes!)
        const rock = hash2(x >> 2, y >> 2, 919);
        if (rock > 0.64) c.px(x, y, n > 0.5 ? P.STONE_BASE : P.STONE_DARK);
        else c.px(x, y, n > 0.55 ? P.GRASS_DARK : P.DIRT_MID);
      } else if (dist > 0.78 || (ny < -0.52 && dist > 0.50)) {
        c.px(x, y, P.RIVER_DEEP);
      } else {
        let col = P.RIVER_MID;
        if (n > 0.80 && (y % 3 === 0)) col = P.RIVER_LIGHT;
        c.px(x, y, col);
      }
    }
  }

  // Subtle submerged golden Koi / Gurame fish silhouettes swimming!
  for (const [fx, fy, dir] of [[44, 42, 1], [78, 56, -1], [56, 66, 1]]) {
    c.ellipse(fx, fy, 4.2, 1.8, P.KOI_ORANGE);
    c.px(fx + dir * 2, fy, P.GOLD_SPEC);
    c.px(fx - dir * 5, fy, P.KOI_ORANGE);
    c.hline(fx - 3, fy + 3, 7, P.RIVER_FOAM);
  }

  // Lush Floating Green Lily Pads & Soft Lotus Buds!
  for (const [lx, ly, r, hasFlower] of [[32, 34, 5.5, true], [41, 29, 4.0, false], [92, 64, 5.5, true], [84, 70, 4.0, false], [96, 36, 4.5, false]]) {
    c.ellipse(lx, ly, r, r * 0.75, P.LEAF_DARK);
    c.ellipse(lx - 0.5, ly - 0.5, r - 1, (r - 1) * 0.75, P.LEAF_BASE);
    c.px(lx + Math.round(r * 0.6), ly, P.RIVER_MID); // classic lily pad notch!
    if (hasFlower) {
      c.ellipse(lx, ly - 1, 2.2, 1.8, P.LOTUS_PINK);
      c.px(lx, ly - 1, P.WALL_SPEC);
    }
  }

  // Short Rustic Wooden Feeding Jetty (Dermaga Bambu Empang) on Bottom-Left
  c.bevelBox(18, 60, 26, 14, P.WOOD_DEEP, P.WOOD_HI, P.WOOD_BASE, P.WOOD_DARK);
  for (let px = 22; px < 42; px += 4) c.vline(px, 61, 12, P.WOOD_DEEP);
  c.rect(41, 58, 4, 18, P.BAMB_DEEP);
  c.vline(42, 59, 16, P.BAMB_HI);

  c.savePNG('sprites/lingkungan/kolam_ikan.png');
}

// ============================================================================
// 10. RUMPUN POHON PISANG (sprites/properti/pohon_pisang.png) - 80x88 @ 2x = 160x176
// ============================================================================
function buildPohonPisang() {
  const c = new PixelCanvas(80, 88);

  // Two clustering fibrous green-brown banana stalks (Main + Young Shoot)
  for (const [tx, ty0, ty1, w] of [[37, 36, 78, 7], [47, 48, 79, 5]]) {
    for (let y = ty0; y <= ty1; y++) {
      for (let x = tx; x < tx + w; x++) {
        const u = (x - tx) / w;
        let col = u < 0.35 ? P.LEAF_HI : (u > 0.72 ? P.WOOD_DARK : P.LEAF_DARK);
        if (y > ty1 - 8) col = P.WOOD_DARK;
        c.px(x, y, col);
      }
    }
  }

  // Hanging Green Banana Bunch (Tandan Pisang) + Maroon Jantung Pisang!
  c.line(40, 38, 30, 50, P.WOOD_DARK);
  for (let row = 0; row < 3; row++) {
    c.ellipse(31, 47 + row * 4, 4.5, 2.2, P.LEAF_SPEC);
    c.hline(28, 48 + row * 4, 6, P.LEAF_DARK);
  }
  c.ellipse(30, 61, 2.6, 4.2, P.MAROON);
  c.px(29, 60, P.MAROON_HI);

  // 7 Broad Arching Notched Tropical Banana Fronds!
  const fronds = [
    { x0: 40, y0: 36, dx: -1.0, dy: -0.35, len: 31, droop: 0.025, w: 5.2 },
    { x0: 40, y0: 36, dx: 1.0,  dy: -0.30, len: 30, droop: 0.025, w: 5.2 },
    { x0: 40, y0: 34, dx: -0.75, dy: -0.78, len: 26, droop: 0.022, w: 4.8 },
    { x0: 40, y0: 34, dx: 0.75,  dy: -0.78, len: 26, droop: 0.022, w: 4.8 },
    { x0: 40, y0: 32, dx: -0.18, dy: -0.98, len: 22, droop: 0.018, w: 4.4 },
    { x0: 49, y0: 48, dx: 0.95,  dy: -0.45, len: 21, droop: 0.024, w: 4.0 },
    { x0: 39, y0: 40, dx: -0.92, dy: 0.15,  len: 23, droop: 0.022, w: 4.2 },
  ];
  for (const f of fronds) {
    for (let s = 2; s <= f.len; s++) {
      const fx = Math.round(f.x0 + f.dx * s);
      const fy = Math.round(f.y0 + f.dy * s + s * s * f.droop);
      const halfBlade = Math.max(1, Math.round(f.w * Math.sin((s / f.len) * Math.PI)));
      // Occasional natural banana leaf wind-split notch!
      const notch = (s % 7 === 0 && s > 6 && s < f.len - 4);
      for (let b = -halfBlade; b <= halfBlade; b++) {
        if (notch && b > 1) continue;
        let col = b < 0 ? P.LEAF_HI : (b > halfBlade - 2 ? P.LEAF_DEEP : P.LEAF_BASE);
        if (b === 0) col = P.LEAF_SPEC; // bright central leaf midrib
        c.px(fx, fy + b, col);
      }
    }
  }

  c.selectiveOutline(P.OUT);
  c.withGroundShadow(42, 79, 20, 5.5).savePNG('sprites/properti/pohon_pisang.png');
}

// ============================================================================
// 11. RUMPUN BAMBU TEDUH (sprites/properti/rumpun_bambu.png) - 88x112 @ 2x = 176x224
// ============================================================================
function buildRumpunBambu() {
  const c = new PixelCanvas(88, 112);

  // 7 Graceful Tall Slightly-Arching Jointed Bamboo Culms
  const stalks = [
    { x: 30, top: 20, sway: -6, w: 3 },
    { x: 37, top: 12, sway: -3, w: 4 },
    { x: 43, top: 8,  sway: 0,  w: 4 },
    { x: 50, top: 14, sway: 4,  w: 4 },
    { x: 56, top: 22, sway: 8,  w: 3 },
    { x: 25, top: 34, sway: -9, w: 3 },
    { x: 61, top: 36, sway: 10, w: 3 },
  ];

  for (const st of stalks) {
    const h = 102 - st.top;
    for (let y = st.top; y <= 102; y++) {
      const t = 1.0 - (y - st.top) / h; // 0 at base, 1 at top
      const cx = Math.round(st.x + st.sway * t * t);
      const isNode = (y % 11 === 0);
      for (let dx = 0; dx < st.w; dx++) {
        let col = isNode ? P.BAMB_DEEP : (dx === 0 ? P.LEAF_SPEC : (dx === st.w - 1 ? P.LEAF_DARK : P.LEAF_HI));
        if (y > 82 && !isNode && dx === 1) col = P.BAMB_BASE; // warm golden-green lower culms
        c.px(cx + dx, y, col);
      }
    }
  }

  // Feathery Layered Clusters of Delicate Bamboo Leaves (Upper & Mid Crown!)
  const clusters = [
    [22, 34, 13, 8], [34, 22, 16, 10], [45, 16, 17, 10],
    [58, 22, 15, 9], [66, 36, 12, 8],  [28, 46, 11, 7],
    [56, 44, 12, 7], [43, 30, 15, 9],
  ];
  for (const [lx, ly, rx, ry] of clusters) {
    c.ellipse(lx, ly + 2, rx, ry, P.LEAF_DEEP);
    c.ellipse(lx, ly, rx - 1, ry - 1, P.LEAF_DARK);
    c.ellipse(lx - 1, ly - 1, rx * 0.72, ry * 0.68, P.LEAF_BASE);
    c.ellipse(lx - 2, ly - 2, rx * 0.45, ry * 0.42, P.LEAF_HI);
    // Pointed feathery bamboo blade tips sticking out!
    for (let k = -2; k <= 2; k++) {
      c.line(lx + k * 4, ly, lx + k * 6, ly + (k % 2 === 0 ? -ry - 2 : ry + 2), P.LEAF_HI);
    }
  }

  c.selectiveOutline(P.OUT);
  c.withGroundShadow(44, 103, 24, 6).savePNG('sprites/properti/rumpun_bambu.png');
}

// ============================================================================
// 12. TUMPUKAN JERAMI PADI (sprites/properti/tumpukan_jerami.png) - 64x52 @ 2x = 128x104
// ============================================================================
function buildTumpukanJerami() {
  const c = new PixelCanvas(64, 52);

  // Rounded Conical Golden Rice-Straw Haystack (smooth organic shading!)
  for (let y = 10; y <= 44; y++) {
    const t = (y - 10) / 34;
    const halfW = Math.round(5 + Math.pow(t, 0.62) * 20);
    for (let x = 32 - halfW; x <= 32 + halfW; x++) {
      const u = (x - (32 - halfW)) / Math.max(1, halfW * 2);
      const straw = hash2(x, y >> 1, 1201);
      const shade = u * 0.72 + t * 0.35 + (straw - 0.5) * 0.22;
      let col = P.GOLD_BASE;
      if (shade < 0.38) col = straw > 0.45 ? P.GOLD_HI : P.GOLD_SPEC;
      else if (shade < 0.64) col = straw > 0.70 ? P.GOLD_HI : P.GOLD_BASE;
      else if (shade < 0.84) col = P.GOLD_DARK;
      else col = P.THATCH_DEEP;
      c.px(x, y, col);
    }
  }
  // Loose protruding straw wisps around perimeter
  for (const [wx, wy, dx, dy] of [[11, 38, -4, 3], [14, 28, -4, 2], [52, 36, 4, 3], [49, 26, 4, 2], [29, 10, -2, -3], [35, 10, 3, -3]]) {
    c.line(wx, wy, wx + dx, wy + dy, P.GOLD_HI);
  }
  // Leaning Wooden Farmer's Pitchfork on Right!
  c.line(48, 44, 57, 13, P.WOOD_DEEP);
  c.line(47, 44, 56, 13, P.WOOD_HI);
  c.line(54, 14, 59, 15, P.STONE_HI);
  c.line(54, 14, 55, 8, P.STONE_HI);
  c.line(57, 14, 58, 8, P.STONE_SPEC);
  c.line(59, 15, 61, 9, P.STONE_BASE);

  c.selectiveOutline(P.OUT);
  c.withGroundShadow(32, 44, 23, 5).savePNG('sprites/properti/tumpukan_jerami.png');
}

// ============================================================================
// 13. ORANG-ORANGAN SAWAH (sprites/properti/orang_sawah.png) - 48x72 @ 2x = 96x144
// ============================================================================
function buildOrangSawah() {
  const c = new PixelCanvas(48, 72);

  // Bamboo Vertical Stake + Horizontal Arm Pole
  c.bevelBox(22, 18, 4, 48, P.BAMB_DEEP, P.BAMB_HI, P.BAMB_BASE, P.BAMB_DARK);
  c.bevelBox(6, 29, 36, 4, P.BAMB_DEEP, P.BAMB_HI, P.BAMB_BASE, P.BAMB_DARK);

  // Straw Tufts Bursting Out of Sleeves & Shirt Hem!
  for (const [sx, sy] of [[6, 31], [41, 31], [20, 48], [28, 48]]) {
    c.line(sx, sy, sx + (sx < 24 ? -3 : 3), sy + 4, P.GOLD_HI);
    c.line(sx, sy, sx + (sx < 24 ? -2 : 2), sy - 2, P.GOLD_BASE);
  }

  // Patched Rustic Terracotta-Plaid Shirt & Fluttering Sleeves!
  c.bevelBox(15, 28, 18, 20, P.BRICK_DEEP, P.BRICK_HI, P.BRICK_BASE, P.BRICK_DARK);
  c.rect(9, 28, 7, 7, P.BRICK_BASE); // left sleeve
  c.rect(32, 28, 7, 7, P.BRICK_BASE); // right sleeve
  c.hline(16, 35, 16, P.CLOTH_CREAM); // plaid stripe
  c.vline(21, 29, 18, P.BRICK_DEEP);
  c.vline(27, 29, 18, P.BRICK_DEEP);
  c.rect(18, 39, 5, 5, P.CLOTH_BLUE); // stitched denim patch!
  // Rope belt
  c.hline(15, 43, 18, P.BAMB_HI);
  c.hline(15, 44, 18, P.BAMB_DEEP);

  // Stuffed Burlap Sack Head + Simple Stitched Eyes & Smile
  c.ellipse(24, 22, 6.2, 6.2, P.BAMB_HI);
  c.ellipse(25, 23, 5.2, 5.0, P.BAMB_BASE);
  c.px(21, 22, P.OUT);
  c.px(26, 22, P.OUT);
  c.hline(22, 25, 4, P.WOOD_DEEP);

  // Classic Woven Indonesian Caping Conical Hat!
  for (let dy = 0; dy < 11; dy++) {
    const hw = Math.round(1 + dy * 1.45);
    const y = 7 + dy;
    for (let x = 24 - hw; x <= 24 + hw; x++) {
      const col = dy === 10 ? P.BAMB_DEEP : ((x + dy) % 3 === 0 ? P.GOLD_HI : P.BAMB_BASE);
      c.px(x, y, col);
    }
  }

  c.selectiveOutline(P.OUT);
  c.withGroundShadow(24, 66, 11, 3.5).savePNG('sprites/properti/orang_sawah.png');
}

// ============================================================================
// 14. JEMURAN PAKAIAN KAMPUNG (sprites/properti/jemuran_baju.png) - 96x64 @ 2x = 192x128
// ============================================================================
function buildJemuranBaju() {
  const c = new PixelCanvas(96, 64);

  // Left & Right Tied Bamboo Poles
  for (const px of [9, 82]) {
    c.bevelBox(px, 10, 5, 48, P.BAMB_DEEP, P.BAMB_HI, P.BAMB_BASE, P.BAMB_DARK);
    c.hline(px + 1, 24, 3, P.BAMB_DEEP);
    c.hline(px + 1, 40, 3, P.BAMB_DEEP);
  }

  // Gently Sagging Laundry Rope!
  for (let x = 14; x <= 82; x++) {
    const t = (x - 14) / 68;
    const ry = 15 + Math.round(Math.sin(t * Math.PI) * 5);
    c.px(x, ry, P.WOOD_DEEP);
  }

  // 4 Rustic Drying Indonesian Garments (Earthy Palette — Calm & Cozy!)
  // 1. Cream Village Shirt (Kemeja)
  c.bevelBox(18, 17, 14, 21, P.WALL_DEEP, P.WALL_SPEC, P.CLOTH_CREAM, P.WALL_SHAD);
  c.rect(14, 18, 4, 9, P.CLOTH_CREAM);
  c.rect(32, 18, 4, 9, P.CLOTH_CREAM);
  c.px(21, 16, P.WOOD_HI); c.px(29, 16, P.WOOD_HI); // wooden clothespins!

  // 2. Classic Village Green Checkered Sarung!
  c.bevelBox(38, 20, 14, 25, P.LEAF_DEEP, P.LEAF_HI, P.CLOTH_SARUNG, P.LEAF_DARK);
  for (let gy = 24; gy < 43; gy += 5) c.hline(39, gy, 12, P.GOLD_BASE);
  for (let gx = 42; gx < 51; gx += 4) c.vline(gx, 21, 23, P.LEAF_DEEP);
  c.px(41, 19, P.WOOD_HI); c.px(49, 19, P.WOOD_HI);

  // 3. Earthy Javanese Brown Batik Cloth (Kain Batik)
  c.bevelBox(55, 20, 11, 23, P.BRICK_DEEP, P.BRICK_HI, P.CLOTH_BATIK, P.BRICK_DARK);
  for (let py = 23; py < 41; py += 4) {
    for (let px = 57; px < 65; px += 4) c.px(px, py, P.GOLD_HI);
  }
  c.px(58, 19, P.WOOD_HI); c.px(63, 19, P.WOOD_HI);

  // 4. Muted Slate-Blue Work Shorts / Towel
  c.bevelBox(69, 17, 10, 16, P.STONE_DEEP, '#6e93b3', P.CLOTH_BLUE, '#355069');
  c.px(72, 16, P.WOOD_HI); c.px(76, 16, P.WOOD_HI);

  c.selectiveOutline(P.OUT);
  const out = new PixelCanvas(96, 64);
  out.ellipse(12, 57, 7, 2.5, '#1c181426');
  out.ellipse(84, 57, 7, 2.5, '#1c181426');
  out.ellipse(48, 57, 30, 3.0, '#1c181418');
  out.blit(c, 0, 0);
  out.savePNG('sprites/properti/jemuran_baju.png');
}

// ============================================================================
// 15. GEROBAK KAYU TANI & KARUNG GABAH (sprites/properti/gerobak_kayu.png) - 76x56 @ 2x = 152x112
// ============================================================================
function buildGerobakKayu() {
  const c = new PixelCanvas(76, 56);

  // Pulling Handles extending right
  c.bevelBox(56, 29, 16, 4, P.WOOD_DEEP, P.WOOD_HI, P.WOOD_BASE, P.WOOD_DARK);
  c.bevelBox(56, 36, 14, 3, P.WOOD_DEEP, P.WOOD_HI, P.WOOD_DARK, P.WOOD_DEEP);
  // Rest leg prop on right
  c.bevelBox(52, 36, 4, 12, P.WOOD_DEEP, P.WOOD_HI, P.WOOD_BASE, P.WOOD_DARK);

  // Plump Rice Sacks & Fresh Corn Ears Piled Inside Cart Bed!
  c.ellipse(25, 21, 11, 7, P.BAMB_DARK);
  c.ellipse(24, 20, 9.5, 5.8, P.BAMB_HI);
  c.ellipse(23, 19, 5, 3, P.BAMB_SPEC);

  c.ellipse(43, 21, 10, 6.5, P.BAMB_DARK);
  c.ellipse(42, 20, 8.5, 5.2, P.BAMB_BASE);
  // Golden harvested corn peeking on top
  c.ellipse(34, 15, 6, 3.5, P.GOLD_HI);
  c.ellipse(34, 16, 4, 2.0, P.GOLD_BASE);
  c.line(29, 16, 26, 13, P.LEAF_HI);
  c.line(39, 16, 42, 13, P.LEAF_HI);

  // Sturdy Wooden Slatted Cart Body
  c.bevelBox(11, 22, 46, 17, P.WOOD_DEEP, P.WOOD_HI, P.WOOD_BASE, P.WOOD_DARK);
  for (let sx = 18; sx < 54; sx += 9) c.vline(sx, 23, 15, P.WOOD_DEEP);
  c.hline(12, 30, 44, P.WOOD_DARK);

  // Large Spoked Wooden Village Cart Wheel (Left-Center!)
  c.ellipse(32, 40, 10, 10, P.WOOD_DEEP);
  c.ellipse(32, 40, 8, 8, P.WOOD_BASE);
  c.ellipse(32, 40, 6, 6, '#00000000'); // transparent wheel gaps simulated with dark backing
  c.ellipse(32, 40, 6, 6, P.DIRT_DEEP);
  // Wooden spokes + iron hub
  c.hline(25, 40, 15, P.WOOD_HI);
  c.vline(32, 33, 15, P.WOOD_HI);
  c.line(27, 35, 37, 45, P.WOOD_BASE);
  c.line(37, 35, 27, 45, P.WOOD_BASE);
  c.ellipse(32, 40, 2.4, 2.4, P.STONE_HI);

  c.selectiveOutline(P.OUT);
  c.withGroundShadow(36, 49, 25, 4.5).savePNG('sprites/properti/gerobak_kayu.png');
}

// ============================================================================
// 16. BATU KALI BERLUMUT & PAKIS (sprites/properti/batu_kali.png) - 48x40 @ 2x = 96x80
// ============================================================================
function buildBatuKali() {
  const c = new PixelCanvas(48, 40);

  // Wild tropical fern fronds sprouting behind mossy river boulders
  for (const [dx, dy] of [[-11, -10], [-6, -13], [6, -12], [12, -8]]) {
    c.line(24, 22, 24 + dx, 22 + dy, P.LEAF_DARK);
    c.line(24, 21, 24 + dx, 21 + dy, P.LEAF_HI);
  }

  // Main Weathered River Boulder
  c.ellipse(21, 25, 13, 9, P.STONE_DEEP);
  c.ellipse(20, 24, 11.5, 7.8, P.STONE_DARK);
  c.ellipse(19, 22, 9.5, 6.0, P.STONE_BASE);
  c.ellipse(17, 20, 5.5, 3.2, P.STONE_HI);
  c.ellipse(16, 19, 2.5, 1.5, P.STONE_SPEC);
  // Soft green moss cap hugging top-left of boulder
  c.ellipse(15, 21, 4.5, 2.2, P.GRASS_DARK);
  c.ellipse(14, 20, 3.0, 1.4, P.GRASS_HI);

  // Companion Small River Stone on Right
  c.ellipse(34, 28, 7.5, 5.5, P.STONE_DEEP);
  c.ellipse(33, 27, 6.2, 4.5, P.STONE_BASE);
  c.ellipse(32, 26, 3.5, 2.2, P.STONE_HI);

  // Small grass tuft in front
  c.px(25, 32, P.GRASS_DARK); c.px(26, 31, P.GRASS_HI); c.px(27, 32, P.GRASS_DARK);

  c.selectiveOutline(P.OUT);
  c.withGroundShadow(24, 33, 18, 4.5).savePNG('sprites/properti/batu_kali.png');
}

console.log('Generating 16 Earthy Indonesian Village Expansion Assets (@ 2x)...');
buildMusholla();
buildBalaiDesa();
buildLumbungPadi();
buildKandangAyam();
buildGapuraDesa();
buildSumurDesa();
buildSungaiH();
buildJembatanKayu();
buildKolamIkan();
buildPohonPisang();
buildRumpunBambu();
buildTumpukanJerami();
buildOrangSawah();
buildJemuranBaju();
buildGerobakKayu();
buildBatuKali();
console.log('Done! All 16 rural expansion buildings, river, bridge, pond, and props saved.');
