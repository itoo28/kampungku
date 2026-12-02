/**
 * Authentic Earthy Indonesian Rural Village Environment & Props Generator
 * Resolution: SCALE = 2 (4x finer pixel detail, exact same output dimensions as original sprites!)
 * Art Direction: "Desa Nusantara Asri & Teduh"
 *   - Calm warm olive-meadow grass (replaces harsh neon green)
 *   - Sun-baked rural dirt & river-stone village lanes (jalan makadam/desa)
 *   - Natural reflective muddy-olive rice paddies (sawah air) with grassy pematang & bamboo pancuran
 *   - Volcanic loamy farm plot (area_ladang) & organic hand-hoed dry/wet soil tiles
 *   - Detailed Nusantara trees (Pohon Mangga/Beringin & Pohon Kelapa), split-bamboo fences,
 *     bamboo lincak bench, rustic lamp post with warm glow, terracotta gentong, wild ferns, & signpost
 *
 * Run: node tools/generate_village_environment.js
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

  selectiveOutline(darkHex = '#241b1a') {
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
          const blend = (nD && !nU) ? 0.30 : 0.16;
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
    out.ellipse(cx, cy, rx * 0.72, ry * 0.70, '#1c181424');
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

// Crisp 5x7 font for wooden farm signpost "LADANG"
const FONT_5X7 = {
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  G: ['01110', '10001', '10000', '10111', '10001', '10001', '01110'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  N: ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
};

function drawText5x7(c, text, cx, y, color, shadowColor = null) {
  const chars = text.toUpperCase().split('');
  const totalW = chars.length * 6 - 1;
  let x = Math.round(cx - totalW / 2);
  for (const ch of chars) {
    const g = FONT_5X7[ch];
    if (g) {
      for (let gy = 0; gy < 7; gy++) {
        for (let gx = 0; gx < 5; gx++) {
          if (g[gy][gx] === '1') {
            if (shadowColor) c.px(x + gx, y + gy + 1, shadowColor);
            c.px(x + gx, y + gy, color);
          }
        }
      }
    }
    x += 6;
  }
}

// ============================================================================
// MASTER EARTHY INDONESIAN RURAL VILLAGE PALETTE ("Desa Nusantara Asri")
// Calm, warm, sun-baked organic tones — ZERO neon crayon saturation!
// ============================================================================
const E = {
  OUT: '#261e1a',

  // Calm Olive-Sage Rural Village Meadow Grass
  GRASS_HI: '#8d9e58',
  GRASS_LIGHT: '#7e914d',
  GRASS_BASE: '#6e8242',
  GRASS_MID: '#617538',
  GRASS_DARK: '#4f632e',
  GRASS_DEEP: '#3b4d23',
  DRY_GRASS: '#9c925e',

  // Warm Sun-Baked Village Dirt Road (Jalan Tanah / Makadam Desa)
  ROAD_HI: '#d1be9b',
  ROAD_BASE: '#bfa884',
  ROAD_MID: '#ad946f',
  ROAD_SHAD: '#947c5b',
  ROAD_DARK: '#786045',
  ROAD_DEEP: '#594430',

  // Weathered River Stones (Batu Kali)
  STONE_HI: '#cfc8b8',
  STONE_BASE: '#b3ab9c',
  STONE_DARK: '#8c8477',
  STONE_DEEP: '#635d54',

  // Volcanic Javanese Earth / Cliff / Soil
  DIRT_HI: '#a67b54',
  DIRT_BASE: '#8c6340',
  DIRT_MID: '#734e31',
  DIRT_DARK: '#573923',
  DIRT_DEEP: '#3b2516',

  // Watered Moist Volcanic Loam
  WET_HI: '#5e402b',
  WET_BASE: '#4a3120',
  WET_DARK: '#362215',
  WET_SHEEN: '#786c5c',

  // Natural Reflective Muddy-Olive Rice Paddy Water (Sawah Asli!)
  SAWAH_DEEP: '#4c5e4e',
  SAWAH_MID: '#647864',
  SAWAH_LIGHT: '#7f947c',
  SAWAH_GLINT: '#b5c2a8',

  // Lush Muted Tropical Tree & Rice Foliage
  LEAF_SPEC: '#98ab5c',
  LEAF_HI: '#7d9448',
  LEAF_BASE: '#5f7836',
  LEAF_DARK: '#475e28',
  LEAF_DEEP: '#32451d',

  // Ripe Golden Rice & Warm Straw
  GOLD_HI: '#e3c674',
  GOLD_BASE: '#c9a451',
  GOLD_DARK: '#9c7834',

  // Weathered Bamboo & Teak Timber
  BAMB_HI: '#d9c084',
  BAMB_BASE: '#baa063',
  BAMB_DARK: '#8f7744',
  BAMB_DEEP: '#5e4c2a',

  WOOD_HI: '#b58457',
  WOOD_BASE: '#91633d',
  WOOD_DARK: '#6e472a',
  WOOD_DEEP: '#472c1a',

  // Weathered Terracotta Clay & Stoneware
  CLAY_HI: '#c97855',
  CLAY_BASE: '#a85b3d',
  CLAY_DARK: '#7d3e28',
  CLAY_DEEP: '#542719',

  // Soft Natural Wildflowers & Warm Amber Lamp Glow
  FLOWER_CREAM: '#ede3c7',
  FLOWER_YEL: '#dec064',
  FLOWER_SOFT_RED: '#c76e5a',
  LAMP_CORE: '#fff2bf',
  LAMP_AMBER: '#e8bd61',
  MANGO: '#d6a447',
  COCONUT_GRN: '#62753a',
  COCONUT_BRN: '#6b472b',
};

// ============================================================================
// 1. SEAMLESS EARTHY RURAL VILLAGE GRASS (sprites/rumput_tile.png) - 64x64 @ 2x = 128x128
// ============================================================================
function buildGrassTile() {
  const c = new PixelCanvas(64, 64);

  // Calm seamless velvety olive-meadow base with organic low-contrast periodic mottling (tiles 100% invisibly!)
  const TAU = Math.PI * 2;
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const u = (x / 64) * TAU;
      const v = (y / 64) * TAU;
      // Seamless irregular multi-frequency meadow undulation (zero geometric ellipses!)
      const wave =
        Math.sin(u + Math.cos(v * 2) * 0.65) * 0.42 +
        Math.cos(v - Math.sin(u * 2) * 0.60) * 0.36 +
        Math.sin(u * 2 + v * 2 + 1.1) * 0.22;
      const grain = hash2(x, y, 227);
      let col = E.GRASS_BASE;
      if (wave > 0.42 && grain > 0.38) col = E.GRASS_LIGHT;
      else if (wave < -0.42 && grain > 0.38) col = E.GRASS_MID;
      c.px(x, y, col);
    }
  }

  // Delicate hand-placed organic grass blade clusters (natural curved strokes, varied sizes!)
  const tufts = [
    [6, 8, 1], [22, 5, 0], [38, 11, 1], [54, 7, 0],
    [13, 21, 0], [31, 24, 1], [47, 19, 0], [59, 28, 1],
    [7, 36, 1], [24, 41, 0], [42, 35, 1], [53, 46, 0],
    [15, 55, 0], [34, 57, 1], [49, 59, 0], [4, 51, 1],
    [27, 13, 0], [44, 29, 1], [18, 46, 0], [56, 37, 1],
    [9, 28, 0], [36, 48, 0], [60, 14, 0], [29, 61, 0],
  ];
  for (let i = 0; i < tufts.length; i++) {
    const [tx, ty, big] = tufts[i];
    const tip = (i % 5 === 0) ? E.DRY_GRASS : E.GRASS_HI;
    // Tiny shaded root under tuft
    c.px(tx, ty, E.GRASS_DARK);
    c.px((tx + 1) % 64, ty, E.GRASS_MID);
    // Left & right subtle blades
    c.px((tx + 63) % 64, (ty + 63) % 64, E.GRASS_MID);
    c.px(tx, (ty + 63) % 64, tip);
    if (big) {
      c.px((tx + 2) % 64, (ty + 63) % 64, E.GRASS_LIGHT);
      c.px((tx + 1) % 64, (ty + 62) % 64, E.GRASS_LIGHT);
    }
  }

  // Subtle tiny wildflower specks (warm cream & muted ochre — rustic, never distracting!)
  c.px(18, 31, E.GRASS_DARK); c.px(19, 30, E.FLOWER_CREAM);
  c.px(45, 51, E.GRASS_DARK); c.px(46, 50, E.FLOWER_YEL);

  c.savePNG('sprites/rumput_tile.png');
}

// ============================================================================
// 2. SUN-BAKED RURAL VILLAGE DIRT & RIVER-STONE ROADS (64x64 @ 2x = 128x128)
//    Authentic Indonesian "Jalan Desa Makadam / Tanah Berbatu"
// ============================================================================
function paintVillageRoadSurface(c, x, y, trackDistFromCenter, seed = 707) {
  const n1 = hash2(x >> 1, y >> 1, seed);
  const n2 = hash2(x, y, seed + 19);

  // Subtle worn sandy foot/cart tracks running softly along village lane
  const onTrack = Math.abs(trackDistFromCenter - 10) < 3.5;
  let col = onTrack ? E.ROAD_HI : E.ROAD_BASE;
  if (Math.abs(trackDistFromCenter) < 4 && n1 < 0.45) col = E.ROAD_MID; // slightly darker grassy/dusty center crown
  if (n1 < 0.22) col = E.ROAD_MID;
  else if (n1 > 0.85) col = E.ROAD_HI;

  // Scattered organic weathered river pebbles embedded in packed earth!
  const px = Math.floor(x / 6);
  const py = Math.floor(y / 6);
  const stSeed = hash2(px, py, seed + 88);
  if (stSeed > 0.74) {
    const lx = x % 6, ly = y % 6;
    if (lx >= 1 && lx <= 4 && ly >= 1 && ly <= 3) {
      if (ly === 1) col = E.STONE_HI;
      else if (ly === 3 || lx === 4) col = E.STONE_DARK;
      else col = E.STONE_BASE;
    } else if (lx === 0 && ly === 2 && stSeed > 0.86) {
      col = E.ROAD_DARK;
    }
  } else if (n2 < 0.04) {
    col = E.ROAD_DARK; // tiny soil grain
  }
  c.px(x, y, col);
}

function paintGrassBg(c, x, y) {
  c.px(x, y, E.GRASS_BASE);
}

function buildVillageRoads() {
  // 2A. Vertical Village Road (sprites/jalan_vertikal.png)
  {
    const c = new PixelCanvas(64, 64);
    for (let y = 0; y < 64; y++) {
      const wobbleL = Math.round(Math.sin((y / 64) * Math.PI * 2) * 1.8);
      const wobbleR = Math.round(Math.cos((y / 64) * Math.PI * 2) * 1.8);
      const xL = 9 + wobbleL;
      const xR = 54 + wobbleR;

      for (let x = 0; x < 64; x++) {
        const edgeJitter = hash2(x, y, 401);
        if (x < xL - 3 || x > xR + 3) {
          paintGrassBg(c, x, y);
        } else if (x < xL - 1 || x > xR + 1) {
          // Soft organic grassy verge merging into dirt shoulder!
          c.px(x, y, edgeJitter > 0.45 ? E.GRASS_DARK : E.GRASS_MID);
        } else if (x <= xL + 1 || x >= xR - 1) {
          // Dusty sandy-brown village road edge with occasional creeping grass tuft
          if (edgeJitter > 0.78) c.px(x, y, E.GRASS_DARK);
          else if (edgeJitter < 0.35) c.px(x, y, E.ROAD_DARK);
          else c.px(x, y, E.ROAD_SHAD);
        } else {
          paintVillageRoadSurface(c, x, y, Math.abs(x - 31.5), 707);
        }
      }
      // Subtle creeping meadow grass blades along road shoulders
      if (y % 9 === 3) {
        c.px(xL - 1, y, E.GRASS_HI); c.px(xL, y, E.GRASS_DARK);
        c.px(xR + 1, y, E.GRASS_HI); c.px(xR, y, E.GRASS_DARK);
      }
    }
    // 2 tiny dry weed tufts growing near road edge
    c.px(18, 17, E.GRASS_DARK); c.px(19, 16, E.GRASS_LIGHT);
    c.px(44, 46, E.GRASS_DARK); c.px(45, 45, E.DRY_GRASS);
    c.savePNG('sprites/jalan_vertikal.png');
  }

  // 2B. Horizontal Village Road (sprites/lingkungan/jalan_batu_h.png)
  {
    const c = new PixelCanvas(64, 64);
    for (let x = 0; x < 64; x++) {
      const wobbleT = Math.round(Math.sin((x / 64) * Math.PI * 2) * 1.8);
      const wobbleB = Math.round(Math.cos((x / 64) * Math.PI * 2) * 1.8);
      const yT = 9 + wobbleT;
      const yB = 54 + wobbleB;

      for (let y = 0; y < 64; y++) {
        const edgeJitter = hash2(x, y, 409);
        if (y < yT - 3 || y > yB + 3) {
          paintGrassBg(c, x, y);
        } else if (y < yT - 1 || y > yB + 1) {
          c.px(x, y, edgeJitter > 0.45 ? E.GRASS_DARK : E.GRASS_MID);
        } else if (y <= yT + 1 || y >= yB - 1) {
          if (edgeJitter > 0.78) c.px(x, y, E.GRASS_DARK);
          else if (edgeJitter < 0.35) c.px(x, y, E.ROAD_DARK);
          else c.px(x, y, E.ROAD_SHAD);
        } else {
          paintVillageRoadSurface(c, x, y, Math.abs(y - 31.5), 719);
        }
      }
      if (x % 9 === 4) {
        c.px(x, yT - 1, E.GRASS_HI); c.px(x, yT, E.GRASS_DARK);
        c.px(x, yB + 1, E.GRASS_HI); c.px(x, yB, E.GRASS_DARK);
      }
    }
    c.px(22, 18, E.GRASS_DARK); c.px(23, 17, E.GRASS_LIGHT);
    c.px(47, 45, E.GRASS_DARK); c.px(48, 44, E.DRY_GRASS);
    c.savePNG('sprites/lingkungan/jalan_batu_h.png');
  }

  // 2C. Village Crossroads (sprites/lingkungan/jalan_simpang.png)
  {
    const c = new PixelCanvas(64, 64);
    for (let y = 0; y < 64; y++) {
      for (let x = 0; x < 64; x++) {
        const distC = Math.hypot(x - 31.5, y - 31.5);
        paintVillageRoadSurface(c, x, y, Math.min(Math.abs(x - 31.5), Math.abs(y - 31.5)), 733);
        // Subtle dusty worn crossroad center
        if (distC < 10 && hash2(x >> 1, y >> 1, 741) > 0.55) {
          c.px(x, y, E.ROAD_HI);
        }
      }
    }
    // Rounded grassy village road corners
    const corners = [[0, 0, 1, 1], [63, 0, -1, 1], [0, 63, 1, -1], [63, 63, -1, -1]];
    for (const [cx, cy, sx, sy] of corners) {
      for (let dy = 0; dy < 12; dy++) {
        for (let dx = 0; dx < 12; dx++) {
          const d = Math.hypot(dx, dy);
          const px = cx + dx * sx;
          const py = cy + dy * sy;
          if (d < 7.5) paintGrassBg(c, px, py);
          else if (d < 9.2) c.px(px, py, E.GRASS_DARK);
          else if (d < 10.6) c.px(px, py, hash2(px, py, 755) > 0.6 ? E.ROAD_DARK : E.ROAD_SHAD);
        }
      }
    }
    c.savePNG('sprites/lingkungan/jalan_simpang.png');
  }
}

// ============================================================================
// 3. EARTHY TERRACE CLIFF & MOSSY VILLAGE STONE STEPS (64x32 @ 2x = 128x64)
// ============================================================================
function buildCliffAndStairs() {
  // 3A. Natural Earthen Terrace Cliff (sprites/lingkungan/tebing_tanah.png)
  {
    const c = new PixelCanvas(64, 32);
    for (let x = 0; x < 64; x++) {
      const lip = 5 + Math.round(Math.sin((x / 64) * Math.PI * 4) * 1.2 + hash2(x >> 1, 1, 31) * 1.2);
      for (let y = 0; y < 32; y++) {
        const n = hash2(x >> 1, y >> 1, 88);
        if (y < lip) {
          paintGrassBg(c, x, y);
        } else if (y === lip) {
          c.px(x, y, n > 0.4 ? E.GRASS_DARK : E.GRASS_DEEP);
        } else if (y === lip + 1) {
          c.px(x, y, n > 0.65 ? E.GRASS_DEEP : E.DIRT_DEEP);
        } else if (y < 14) {
          // Hanging earthy top ledge + occasional root fiber
          c.px(x, y, (x % 9 === 2 && y < lip + 5) ? E.DIRT_DEEP : (n > 0.65 ? E.DIRT_HI : E.DIRT_BASE));
        } else if (y < 23) {
          // Layered terracotta-brown Javanese clay strata + embedded river pebbles!
          const strata = Math.sin((x * 0.25) + y * 0.4);
          let col = strata > 0.35 ? E.DIRT_BASE : E.DIRT_MID;
          if (n > 0.88 && y > 16) col = E.STONE_BASE;
          else if (n < 0.15) col = E.DIRT_DARK;
          c.px(x, y, col);
        } else if (y < 28) {
          c.px(x, y, n > 0.6 ? E.DIRT_DARK : E.DIRT_DEEP);
        } else if (y === 28) {
          c.px(x, y, E.OUT);
        } else {
          // Soft ambient shadow cast onto lower grass terrace
          c.px(x, y, y === 29 ? E.GRASS_DEEP : E.GRASS_DARK);
        }
      }
    }
    c.savePNG('sprites/lingkungan/tebing_tanah.png');
  }

  // 3B. Mossy River-Stone Village Stairs (sprites/lingkungan/tangga_batu.png)
  {
    const c = new PixelCanvas(64, 32);
    // Solid mortar/earth backing so top & bottom edges never leave a transparent gap
    c.rect(8, 0, 48, 32, E.STONE_DEEP);
    // Flanking earthy terrace banks
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 64; x++) {
        if (x < 8 || x >= 56) {
          c.px(x, y, (x === 7 || x === 56) ? E.DIRT_DEEP : (hash2(x >> 1, y >> 1, 93) > 0.5 ? E.DIRT_MID : E.DIRT_DARK));
        }
      }
    }
    // 5 weathered hand-laid river-stone steps with moss tufts!
    for (let step = 0; step < 5; step++) {
      const sy = step * 6 + 1;
      c.rect(8, sy, 48, 6, E.STONE_BASE);
      c.hline(9, sy, 46, E.STONE_HI);
      c.hline(8, sy + 4, 48, E.STONE_DARK);
      c.hline(8, sy + 5, 48, E.STONE_DEEP);
      // Subtle weathered river-stone surface speckling
      for (let sx = 10; sx < 54; sx += 3) {
        if (hash2(sx, step, 307) > 0.72) c.px(sx, sy + 2, E.STONE_DARK);
        else if (hash2(sx, step, 313) < 0.20) c.px(sx, sy + 1, E.STONE_HI);
      }
      // Natural stone slab vertical joints
      for (let jx = 18 + (step % 2) * 5; jx < 52; jx += 12) {
        c.vline(jx, sy, 5, E.STONE_DEEP);
        c.vline(jx + 1, sy + 1, 3, E.STONE_HI);
      }
      // Subtle moss growing in shady step corners
      c.rect(9, sy + 3, 3, 2, E.GRASS_DARK);
      c.px(10, sy + 3, E.GRASS_LIGHT);
      c.rect(52, sy + 3, 3, 2, E.GRASS_DARK);
    }
    c.savePNG('sprites/lingkungan/tangga_batu.png');
  }
}

// ============================================================================
// 4. AUTHENTIC INDONESIAN FLOODED SAWAH (sprites/lingkungan/sawah_air.png) - 128x96 @ 2x = 256x192
//    Organic grassy pematang, calm muddy-olive reflective paddy water, bamboo pancuran, lush rice!
// ============================================================================
function buildSawahAir() {
  const c = new PixelCanvas(128, 96);

  // 1. Grassy Earthen Embankment (Pematang Sawah) with natural irregular contour!
  for (let y = 0; y < 96; y++) {
    for (let x = 0; x < 128; x++) {
      const wTop = 9 + Math.round(Math.sin(x * 0.14) * 1.2);
      const wBot = 86 + Math.round(Math.cos(x * 0.13) * 1.2);
      const wLeft = 9 + Math.round(Math.cos(y * 0.16) * 1.2);
      const wRight = 118 + Math.round(Math.sin(y * 0.15) * 1.2);
      const insideWater = (x > wLeft && x < wRight && y > wTop && y < wBot);

      if (!insideWater) {
        const distIn = Math.min(x, 127 - x, y, 95 - y);
        const n = hash2(x >> 1, y >> 1, 612);
        if (distIn <= 2) {
          paintGrassBg(c, x, y);
        } else if (distIn <= 5) {
          // Grass-covered raised bund top
          c.px(x, y, n > 0.55 ? E.GRASS_LIGHT : (n < 0.25 ? E.GRASS_DARK : E.GRASS_BASE));
        } else if (distIn <= 7) {
          // Moist muddy clay bund slope
          c.px(x, y, n > 0.5 ? E.DIRT_BASE : E.DIRT_MID);
        } else {
          // Wet dark mud bank right at water's edge
          c.px(x, y, E.DIRT_DEEP);
        }
      } else {
        // Calm Reflective Muddy-Olive Indonesian Paddy Water (NO swimming pool blue!)
        const distTop = y - wTop;
        const distLeft = x - wLeft;
        const n = hash2(x >> 2, y >> 1, 615);
        let col = E.SAWAH_MID;
        if (distTop <= 5 || distLeft <= 4) col = E.SAWAH_DEEP; // natural embankment reflection!
        else if (n > 0.72) col = E.SAWAH_LIGHT;
        else if (n < 0.16) col = E.SAWAH_DEEP;
        c.px(x, y, col);
      }
    }
  }

  // Gentle sunlit horizontal water ripples
  for (let y = 18; y < 82; y += 9) {
    for (let x = 16; x < 110; x += 20) {
      const rx = x + ((y * 3) % 9);
      c.hline(rx, y, 6, E.SAWAH_GLINT);
      c.hline(rx + 2, y + 1, 4, E.SAWAH_LIGHT);
    }
  }

  // Authentic Bamboo Irrigation Spout (Pancuran Bambu) on Top-Left Pematang!
  c.bevelBox(14, 4, 8, 12, E.BAMB_DEEP, E.BAMB_HI, E.BAMB_BASE, E.BAMB_DARK);
  c.hline(15, 9, 6, E.BAMB_DEEP); // bamboo node
  // Delicate clear water trickle + concentric ripples in water!
  c.vline(17, 16, 4, E.SAWAH_GLINT);
  c.vline(18, 16, 3, E.SAWAH_LIGHT);
  c.ellipse(18, 21, 5.5, 2.2, E.SAWAH_GLINT);
  c.ellipse(18, 21, 3.2, 1.2, E.SAWAH_MID);

  // Dense Organic Rows of Lush Swaying Indonesian Paddy Stalks (Rumpun Padi)!
  for (let row = 0; row < 5; row++) {
    const py = 23 + row * 14;
    for (let col = 0; col < 7; col++) {
      const px = 21 + col * 14 + (row % 2) * 5 + Math.round((hash2(col, row, 633) - 0.5) * 3);
      if (px < 18 || px > 110) continue;

      // Water reflection directly beneath rice clump
      c.ellipse(px, py + 3, 4.5, 1.4, E.SAWAH_DEEP);
      c.hline(px - 3, py + 4, 6, E.SAWAH_GLINT);

      // Base stalks emerging from paddy water
      c.rect(px - 2, py, 5, 3, E.LEAF_DEEP);
      c.hline(px - 1, py, 3, E.LEAF_DARK);

      // Arching slender rice blades (curving organically left & right!)
      c.line(px - 2, py + 1, px - 5, py - 4, E.LEAF_DARK);
      c.line(px - 1, py,     px - 4, py - 6, E.LEAF_BASE);
      c.px(px - 5, py - 5, E.LEAF_HI);
      c.line(px,     py,     px,     py - 8, E.LEAF_BASE);
      c.px(px,     py - 8, E.LEAF_SPEC);
      c.line(px + 1, py,     px + 4, py - 7, E.LEAF_BASE);
      c.line(px + 2, py + 1, px + 5, py - 4, E.LEAF_DARK);
      c.px(px + 5, py - 5, E.LEAF_HI);

      // Occasional maturing golden rice grain tips (bulir padi mulai menguning!)
      if ((row + col) % 3 === 0) {
        c.px(px - 4, py - 6, E.GOLD_HI);
        c.px(px + 4, py - 7, E.GOLD_BASE);
        c.px(px + 5, py - 6, E.GOLD_HI);
      }
    }
  }

  c.savePNG('sprites/lingkungan/sawah_air.png');
}

// ============================================================================
// 5. DECORATIVE RICE CLUSTER (sprites/lingkungan/padi_tumbuh.png) - 48x48 @ 2x = 96x96
// ============================================================================
function buildPadiDecor() {
  const c = new PixelCanvas(48, 48);
  const clumps = [[14, 34], [25, 38], [34, 33]];
  for (const [bx, by] of clumps) {
    c.ellipse(bx, by + 2, 7, 2.5, '#1c181428');
    c.ellipse(bx, by, 5, 2.5, E.LEAF_DEEP);
    const blades = [[-8, -11], [-5, -16], [-1, -19], [3, -17], [7, -13], [9, -9]];
    for (let i = 0; i < blades.length; i++) {
      const [dx, dy] = blades[i];
      c.line(bx, by, bx + dx, by + dy, i % 2 === 0 ? E.LEAF_DARK : E.LEAF_BASE);
      c.line(bx + 1, by - 1, bx + dx, by + dy + 1, E.LEAF_HI);
      if (i >= 1 && i <= 4) {
        // Drooping golden rice grain panicle!
        c.px(bx + dx, by + dy, E.GOLD_BASE);
        c.px(bx + dx + (dx >= 0 ? 1 : -1), by + dy + 1, E.GOLD_HI);
        c.px(bx + dx + (dx >= 0 ? 2 : -2), by + dy + 2, E.GOLD_DARK);
      }
    }
  }
  c.selectiveOutline(E.OUT);
  c.savePNG('sprites/lingkungan/padi_tumbuh.png');
}

// ============================================================================
// 6. VOLCANIC FARMABLE PLOT (area_ladang.png) & HOED SOIL TILES (dry & wet)
// ============================================================================
function buildFarmPlotAndSoil() {
  // 6A. Area Ladang (208x144 @ 2x = 416x288 px) — Warm Volcanic Soil Framed by Rustic Tied Bamboo!
  {
    const c = new PixelCanvas(208, 144);
    for (let y = 0; y < 144; y++) {
      for (let x = 0; x < 208; x++) {
        const inside = (x >= 8 && x < 200 && y >= 8 && y < 136);
        if (!inside) {
          const d = Math.min(x, 207 - x, y, 143 - y);
          if (d <= 2) paintGrassBg(c, x, y);
          else if (d <= 5) c.px(x, y, hash2(x >> 1, y >> 1, 501) > 0.5 ? E.GRASS_DARK : E.DIRT_DARK);
          else c.px(x, y, E.DIRT_MID);
        } else {
          // Smooth rich sun-baked Javanese cleared farmland loam (subtle organic mottling!)
          const n = hash2(x >> 2, y >> 2, 512);
          const fine = hash2(x, y, 523);
          let col = '#9a744e';
          if (n > 0.78) col = '#a67f58';
          else if (n < 0.20) col = '#8c6744';
          if (fine > 0.985) col = E.STONE_BASE; // rare tiny pebble
          else if (fine < 0.012) col = E.DIRT_DARK;
          // Subtle soft inner shadow directly under top/left bamboo border
          if (y < 12 || x < 11) col = '#7d5a3a';
          c.px(x, y, col);
        }
      }
    }

    // Rustic Horizontal & Vertical Tied Bamboo Border Rails marking the 6x4 farm zone!
    c.bevelBox(4, 4, 200, 5, E.BAMB_DEEP, E.BAMB_HI, E.BAMB_BASE, E.BAMB_DARK);
    c.bevelBox(4, 135, 200, 5, E.BAMB_DEEP, E.BAMB_HI, E.BAMB_BASE, E.BAMB_DARK);
    c.bevelBox(4, 4, 5, 136, E.BAMB_DEEP, E.BAMB_HI, E.BAMB_BASE, E.BAMB_DARK);
    c.bevelBox(199, 4, 5, 136, E.BAMB_DEEP, E.BAMB_HI, E.BAMB_BASE, E.BAMB_DARK);

    // Knotted bamboo node rings along rails
    for (let rx = 24; rx < 192; rx += 24) {
      c.vline(rx, 5, 3, E.BAMB_DEEP);
      c.vline(rx, 136, 3, E.BAMB_DEEP);
    }
    for (let ry = 24; ry < 130; ry += 24) {
      c.hline(5, ry, 3, E.BAMB_DEEP);
      c.hline(200, ry, 3, E.BAMB_DEEP);
    }
    // 4 Lashed Corner Bamboo Stakes with dark ijuk rope!
    for (const [sx, sy] of [[2, 2], [198, 2], [2, 134], [198, 134]]) {
      c.bevelBox(sx, sy, 8, 8, E.BAMB_DEEP, E.BAMB_HI, E.BAMB_BASE, E.BAMB_DARK);
      c.line(sx + 1, sy + 1, sx + 6, sy + 6, E.WOOD_DEEP);
      c.line(sx + 6, sy + 1, sx + 1, sy + 6, E.WOOD_DEEP);
    }
    // Subtle grass tufts hugging outside bamboo corners
    for (const [gx, gy] of [[12, 3], [190, 3], [14, 141], [192, 141]]) {
      c.px(gx, gy, E.GRASS_DARK); c.px(gx + 1, gy - 1, E.GRASS_HI); c.px(gx + 2, gy, E.GRASS_DARK);
    }
    c.savePNG('sprites/lingkungan/area_ladang.png');
  }

  // 6B. Hand-Hoed Earthy Furrowed Soil Tile (sprites/tanah_cangkul.png) - 32x32 @ 2x = 64x64
  {
    const c = new PixelCanvas(32, 32);
    // Soft rounded earthy loam bed
    for (let y = 1; y < 31; y++) {
      for (let x = 1; x < 31; x++) {
        if ((x <= 2 || x >= 29) && (y <= 2 || y >= 29)) continue;
        c.px(x, y, E.DIRT_MID);
      }
    }
    // 3 rich hand-tilled agricultural ridges with organic soil clods
    for (let row = 0; row < 3; row++) {
      const y0 = 4 + row * 9;
      for (let x = 4; x < 28; x++) {
        const bump = Math.round((hash2(x >> 1, row, 77) - 0.5) * 1.2);
        c.px(x, y0 + bump, E.DIRT_HI);
        c.rect(x, y0 + 1, 1, 3, E.DIRT_BASE);
        c.rect(x, y0 + 4, 1, 2, E.DIRT_MID);
        c.rect(x, y0 + 6, 1, 2, E.DIRT_DARK);
        if (hash2(x, row, 91) > 0.72) c.px(x, y0 + 2, E.DIRT_HI);
        if (hash2(x, row, 95) < 0.22) c.px(x, y0 + 3, E.DIRT_DARK);
      }
    }
    // Soft dark earth border (blends seamlessly into farm loam)
    c.hline(3, 1, 26, E.DIRT_DARK); c.hline(3, 30, 26, E.DIRT_DEEP);
    c.vline(1, 3, 26, E.DIRT_DARK); c.vline(30, 3, 26, E.DIRT_DEEP);
    c.savePNG('sprites/tanah_cangkul.png');
  }

  // 6C. Watered Dark Damp Volcanic Soil Tile (sprites/tanah_basah.png) - 32x32 @ 2x = 64x64
  {
    const c = new PixelCanvas(32, 32);
    for (let y = 1; y < 31; y++) {
      for (let x = 1; x < 31; x++) {
        if ((x <= 2 || x >= 29) && (y <= 2 || y >= 29)) continue;
        c.px(x, y, E.WET_BASE);
      }
    }
    for (let row = 0; row < 3; row++) {
      const y0 = 4 + row * 9;
      for (let x = 4; x < 28; x++) {
        const bump = Math.round((hash2(x >> 1, row, 77) - 0.5) * 1.2);
        c.px(x, y0 + bump, E.WET_HI);
        c.rect(x, y0 + 1, 1, 3, E.WET_BASE);
        c.rect(x, y0 + 4, 1, 4, E.WET_DARK);
        // Subtle natural wet damp sheen in furrow trough (NO bright neon cyan squares!)
        if (hash2(x >> 1, row, 123) > 0.80) {
          c.px(x, y0 + 5, E.WET_SHEEN);
        }
      }
    }
    c.hline(3, 1, 26, E.WET_DARK); c.hline(3, 30, 26, '#26170e');
    c.vline(1, 3, 26, E.WET_DARK); c.vline(30, 3, 26, '#26170e');
    c.savePNG('sprites/tanah_basah.png');
  }
}

// ============================================================================
// 7. HIGH-DETAIL EARTHY INDONESIAN VILLAGE PROPS (@ 2x!)
// ============================================================================
function buildVillageProps() {
  // 7A. Lush Indonesian Village Mango / Beringin Tree (sprites/properti/pohon_rindang.png) - 96x112 @ 2x = 192x224
  {
    const c = new PixelCanvas(96, 112);

    // Gnarled textured wooden trunk + organic flared roots!
    for (let y = 58; y < 103; y++) {
      const t = (y - 58) / 45;
      const halfW = 8 + Math.pow(t, 2.2) * 8;
      const sway = Math.round(Math.sin(t * 2.2) * 1.5);
      for (let x = Math.round(48 - halfW) + sway; x <= Math.round(48 + halfW) + sway; x++) {
        const u = (x - (48 - halfW + sway)) / (halfW * 2);
        const bark = (x + Math.floor(y / 3)) % 4 === 0;
        let col = E.WOOD_BASE;
        if (u < 0.28) col = bark ? E.WOOD_BASE : E.WOOD_HI;
        else if (u > 0.72) col = bark ? E.WOOD_DEEP : E.WOOD_DARK;
        else if (bark) col = E.WOOD_DARK;
        if (y < 66) col = E.WOOD_DEEP; // deep shadow cast by lush canopy!
        c.px(x, y, col);
      }
    }
    // Exposed creeping root fingers gripping ground
    c.ellipse(36, 102, 5, 2.2, E.WOOD_DARK);
    c.ellipse(60, 102, 5, 2.2, E.WOOD_DEEP);
    c.ellipse(48, 103, 7, 2.5, E.WOOD_BASE);
    // Tiny grass tufts hugging roots
    for (const [gx, gy] of [[34, 104], [43, 105], [57, 104]]) {
      c.px(gx, gy, E.GRASS_DARK); c.px(gx + 1, gy - 1, E.GRASS_HI);
    }

    // Multi-Tier Lush Organic Tropical Canopy (Warm Olive-Emerald, NOT neon lime!)
    const lobes = [
      [48, 48, 34, 24],
      [25, 53, 20, 16],
      [71, 53, 20, 16],
      [34, 32, 22, 17],
      [62, 34, 21, 16],
      [48, 24, 24, 16],
    ];
    // Pass 1: Deep leafy underside shadow
    for (const [lx, ly, rx, ry] of lobes) c.ellipse(lx, ly + 3, rx, ry, E.LEAF_DEEP);
    // Pass 2: Shaded rich foliage volume
    for (const [lx, ly, rx, ry] of lobes) c.ellipse(lx, ly, rx - 1, ry - 1, E.LEAF_DARK);
    // Pass 3: Mid olive-green leafy sub-clusters (handcrafted painterly puffs!)
    const midPuffs = [
      [26, 48, 14, 10], [48, 45, 18, 12], [69, 49, 13, 10],
      [34, 30, 15, 11], [59, 32, 14, 10], [47, 21, 16, 10],
    ];
    for (const [lx, ly, rx, ry] of midPuffs) c.ellipse(lx, ly, rx, ry, E.LEAF_BASE);

    // Pass 4: Sunlit warm olive-gold leaf clusters on top-left crown
    const hiPuffs = [
      [25, 44, 8, 5], [44, 39, 10, 6], [65, 44, 7, 5],
      [33, 25, 10, 6], [56, 26, 8, 5], [45, 16, 11, 6],
    ];
    for (const [lx, ly, rx, ry] of hiPuffs) c.ellipse(lx, ly, rx, ry, E.LEAF_HI);
    c.ellipse(43, 14, 6, 3.5, E.LEAF_SPEC);
    c.ellipse(30, 23, 5, 3.0, E.LEAF_SPEC);

    // Subtle Organic Leaf Notch Texture & 4 Hanging Ripe Javanese Mangoes!
    for (let i = 0; i < 42; i++) {
      const px = 16 + Math.floor(hash2(i, 1, 901) * 64);
      const py = 14 + Math.floor(hash2(i, 2, 901) * 48);
      if (c.getPx(px, py)[3] > 0 && hash2(i, 3, 901) > 0.45) {
        c.px(px, py, py > 46 ? E.LEAF_DEEP : E.LEAF_SPEC);
      }
    }
    for (const [mx, my] of [[31, 56], [62, 54], [43, 47], [55, 38]]) {
      c.ellipse(mx, my, 2.2, 2.8, E.MANGO);
      c.px(mx - 1, my - 1, E.GOLD_HI);
    }

    c.selectiveOutline(E.OUT);
    c.withGroundShadow(48, 103, 28, 7.5).savePNG('sprites/properti/pohon_rindang.png');
  }

  // 7B. Graceful Indonesian Coconut Palm Tree (sprites/properti/pohon_kelapa.png) - 88x120 @ 2x = 176x240
  {
    const c = new PixelCanvas(88, 120);

    // Organically Curved Ringed Coconut Trunk
    for (let y = 38; y < 112; y++) {
      const t = (y - 38) / 74;
      const cx = Math.round(44 + Math.sin(t * 2.6) * 5.0 - t * 2.0);
      const halfW = 3.2 + Math.pow(t, 1.8) * 3.0;
      const ring = (y % 6 === 0);
      for (let x = Math.round(cx - halfW); x <= Math.round(cx + halfW); x++) {
        const u = (x - (cx - halfW)) / (halfW * 2);
        let col = ring ? E.WOOD_DEEP : (u < 0.35 ? E.WOOD_HI : (u > 0.72 ? E.WOOD_DARK : E.WOOD_BASE));
        if (y < 46) col = E.WOOD_DEEP;
        c.px(x, y, col);
      }
    }

    // Cluster of Tropical Green & Brown Coconuts beneath crown!
    const topX = 44, topY = 39;
    c.ellipse(topX - 4, topY + 2, 3.8, 4.2, E.COCONUT_GRN);
    c.px(topX - 5, topY + 1, E.LEAF_HI);
    c.ellipse(topX + 4, topY + 2, 3.8, 4.2, E.COCONUT_BRN);
    c.px(topX + 3, topY + 1, E.WOOD_HI);
    c.ellipse(topX, topY + 5, 3.8, 4.0, E.COCONUT_GRN);
    c.px(topX - 1, topY + 4, E.LEAF_HI);

    // 8 Graceful Arching Feathery Serrated Palm Fronds!
    const fronds = [
      { dx: -1.0, dy: -0.25, len: 35, droop: 0.022 },
      { dx: 1.0,  dy: -0.25, len: 35, droop: 0.022 },
      { dx: -0.95, dy: 0.12, len: 32, droop: 0.024 },
      { dx: 0.95,  dy: 0.12, len: 32, droop: 0.024 },
      { dx: -0.68, dy: -0.72, len: 29, droop: 0.020 },
      { dx: 0.68,  dy: -0.72, len: 29, droop: 0.020 },
      { dx: -0.25, dy: -0.92, len: 22, droop: 0.016 },
      { dx: 0.25,  dy: -0.92, len: 22, droop: 0.016 },
    ];
    for (const f of fronds) {
      for (let step = 2; step <= f.len; step++) {
        const fx = Math.round(topX + f.dx * step);
        const fy = Math.round(topY - 4 + f.dy * step + step * step * f.droop);
        // Central sunlit frond rib
        c.px(fx, fy, step < 14 ? E.LEAF_SPEC : E.LEAF_HI);
        c.px(fx, fy + 1, E.LEAF_BASE);
        // Hanging feathered palm leaflets!
        if (step >= 5 && step <= f.len - 2 && step % 2 === 0) {
          const leafLen = Math.max(2, Math.round(6.5 * Math.sin((step / f.len) * Math.PI)));
          const drift = f.dx >= 0 ? 1 : -1;
          for (let l = 1; l <= leafLen; l++) {
            c.px(fx + Math.round(drift * l * 0.25), fy + l + 1, l > leafLen - 2 ? E.LEAF_DEEP : (l <= 2 ? E.LEAF_BASE : E.LEAF_DARK));
          }
        }
      }
    }
    c.ellipse(topX, topY - 4, 5, 3.5, E.LEAF_HI);

    c.selectiveOutline(E.OUT);
    c.withGroundShadow(42, 112, 18, 5.5).savePNG('sprites/properti/pohon_kelapa.png');
  }

  // 7C. Authentic Split-Bamboo Village Fences (pagar_h.png: 64x40 @ 2x, pagar_v.png: 24x64 @ 2x)
  {
    const ch = new PixelCanvas(64, 40);
    // Horizontal woven split-bamboo rails
    for (const ry of [12, 24]) {
      ch.bevelBox(0, ry, 64, 6, E.BAMB_DEEP, E.BAMB_HI, E.BAMB_BASE, E.BAMB_DARK);
      for (let nx = 10; nx < 60; nx += 16) ch.vline(nx, ry + 1, 4, E.BAMB_DEEP);
    }
    // Sturdy vertical knotted bamboo fence posts + dark ijuk lashings!
    for (const px of [9, 43]) {
      ch.bevelBox(px, 5, 11, 31, E.BAMB_DEEP, E.BAMB_HI, E.BAMB_BASE, E.BAMB_DARK);
      ch.hline(px + 1, 6, 9, E.GOLD_HI); // beveled bamboo cut top
      ch.hline(px + 1, 18, 9, E.BAMB_DEEP); // bamboo joint
      // Crossed dark palm-fiber rope lashings!
      ch.rect(px - 1, 13, 13, 3, E.WOOD_DEEP);
      ch.rect(px - 1, 25, 13, 3, E.WOOD_DEEP);
    }
    ch.savePNG('sprites/properti/pagar_h.png');

    const cv = new PixelCanvas(24, 64);
    cv.bevelBox(8, 0, 8, 64, E.BAMB_DEEP, E.BAMB_HI, E.BAMB_BASE, E.BAMB_DARK);
    for (const py of [5, 36]) {
      cv.bevelBox(6, py, 12, 19, E.BAMB_DEEP, E.BAMB_HI, E.BAMB_BASE, E.BAMB_DARK);
      cv.hline(7, py + 1, 10, E.GOLD_HI);
      cv.rect(5, py + 11, 14, 3, E.WOOD_DEEP);
    }
    cv.savePNG('sprites/properti/pagar_v.png');
  }

  // 7D. Rustic Village Wooden Lamp Post with Warm Amber Glow (lampu_jalan.png) - 48x88 @ 2x = 96x176
  {
    const c = new PixelCanvas(48, 88);
    // Stone base collar
    c.bevelBox(18, 73, 12, 10, E.STONE_DEEP, E.STONE_HI, E.STONE_BASE, E.STONE_DARK);
    // Weathered wooden post + diagonal brace + top cross-arm
    c.bevelBox(21, 12, 6, 62, E.WOOD_DEEP, E.WOOD_HI, E.WOOD_BASE, E.WOOD_DARK);
    c.bevelBox(9, 15, 31, 6, E.WOOD_DEEP, E.WOOD_HI, E.WOOD_BASE, E.WOOD_DARK);
    c.line(27, 27, 33, 21, E.WOOD_DARK);
    c.line(27, 26, 32, 21, E.WOOD_HI);
    // Hanging rustic tin-hooded village lantern (outlined cleanly WITHOUT outlining the glow!)
    c.vline(35, 21, 4, E.WOOD_DEEP);
    c.bevelBox(30, 25, 11, 4, E.STONE_DEEP, E.STONE_HI, E.STONE_DARK, E.WOOD_DEEP); // lantern hood
    c.bevelBox(31, 29, 9, 10, E.WOOD_DEEP, E.LAMP_CORE, E.LAMP_AMBER, E.GOLD_DARK);
    c.rect(34, 31, 3, 5, E.LAMP_CORE);
    c.selectiveOutline(E.OUT);

    // Composite ground shadow + borderless warm amber lantern glow AFTER selectiveOutline!
    const out = new PixelCanvas(48, 88);
    out.ellipse(24, 82, 10, 3.5, '#1c181426');
    out.ellipse(24, 82, 7.2, 2.5, '#1c181424');
    out.ellipse(35, 34, 12.5, 11.5, '#e8bd6124');
    out.ellipse(35, 34, 8.0, 7.5, '#fff2bf34');
    out.blit(c, 0, 0);
    out.ellipse(35, 34, 6.0, 5.5, '#fff2bf22');
    out.savePNG('sprites/properti/lampu_jalan.png');
  }

  // 7E. Authentic Indonesian Bamboo Lincak / Bale Bench (bangku_kayu.png) - 72x48 @ 2x = 144x96
  {
    const c = new PixelCanvas(72, 48);
    // Bamboo legs & cross stretcher
    for (const lx of [9, 55]) {
      c.bevelBox(lx, 26, 8, 16, E.BAMB_DEEP, E.BAMB_HI, E.BAMB_DARK, E.BAMB_DEEP);
      c.hline(lx + 1, 34, 6, E.BAMB_DEEP);
    }
    c.bevelBox(15, 33, 42, 4, E.BAMB_DEEP, E.BAMB_HI, E.BAMB_BASE, E.BAMB_DARK);
    // Slatted bamboo backrest
    c.bevelBox(6, 7, 60, 14, E.BAMB_DEEP, E.BAMB_HI, E.BAMB_BASE, E.BAMB_DARK);
    for (let sx = 12; sx < 62; sx += 6) c.vline(sx, 8, 12, E.BAMB_DARK);
    c.hline(7, 13, 58, E.BAMB_DEEP);
    // Wide split-bamboo seat deck
    c.bevelBox(4, 21, 64, 11, E.BAMB_DEEP, E.GOLD_HI, E.BAMB_HI, E.BAMB_DARK);
    for (let sx = 10; sx < 64; sx += 6) c.vline(sx, 22, 9, E.BAMB_DARK);
    c.hline(5, 29, 62, E.BAMB_DEEP);
    c.withGroundShadow(36, 42, 31, 4.5).savePNG('sprites/properti/bangku_kayu.png');
  }

  // 7F. Weathered Terracotta Gentong & Kendi Water Jars (gentong_tanah.png) - 40x40 @ 2x = 80x80
  {
    const c = new PixelCanvas(40, 40);
    // Large Javanese clay water gentong on left (with wooden lid!)
    c.ellipse(13, 25, 9.5, 9.5, E.CLAY_DARK);
    c.ellipse(12, 24, 8.2, 8.2, E.CLAY_BASE);
    c.ellipse(10, 21, 4.2, 4.2, E.CLAY_HI);
    c.bevelBox(7, 13, 12, 4, E.CLAY_DEEP, E.CLAY_HI, E.CLAY_BASE, E.CLAY_DARK);
    c.bevelBox(8, 11, 10, 3, E.WOOD_DEEP, E.WOOD_HI, E.WOOD_BASE, E.WOOD_DARK); // wooden lid!
    // Smaller weathered stoneware clay jug on right
    c.ellipse(29, 28, 7.5, 7.2, E.STONE_DEEP);
    c.ellipse(28, 27, 6.2, 6.0, E.STONE_DARK);
    c.ellipse(26, 25, 3.2, 3.0, E.STONE_BASE);
    c.bevelBox(25, 19, 8, 3, E.STONE_DEEP, E.STONE_HI, E.STONE_BASE, E.STONE_DARK);
    c.selectiveOutline(E.OUT);
    c.withGroundShadow(20, 34, 16, 4).savePNG('sprites/properti/gentong_tanah.png');
  }

  // 7G. Natural Tropical Village Bush & Wild Ferns (semak_bunga.png) - 48x40 @ 2x = 96x80
  {
    const c = new PixelCanvas(48, 40);
    c.ellipse(24, 26, 17, 10, E.LEAF_DEEP);
    c.ellipse(16, 24, 11, 9, E.LEAF_DARK);
    c.ellipse(32, 24, 11, 9, E.LEAF_DARK);
    c.ellipse(24, 20, 13, 9, E.LEAF_BASE);
    c.ellipse(17, 18, 7, 5, E.LEAF_HI);
    c.ellipse(28, 17, 6, 4.5, E.LEAF_HI);
    c.ellipse(21, 14, 5, 3.5, E.LEAF_SPEC);
    // Delicate earthy wild cream & marigold buds (no neon cyan!)
    for (const [fx, fy, col] of [
      [14, 21, E.FLOWER_CREAM], [27, 17, E.FLOWER_YEL], [32, 24, E.FLOWER_CREAM], [21, 25, E.FLOWER_SOFT_RED],
    ]) {
      c.px(fx, fy, col); c.px(fx + 1, fy, col); c.px(fx, fy - 1, E.FLOWER_CREAM);
    }
    c.selectiveOutline(E.OUT);
    c.withGroundShadow(24, 34, 16, 4).savePNG('sprites/properti/semak_bunga.png');
  }

  // 7H. Weathered Wooden Village Signpost "LADANG" (papan_ladang.png) - 56x44 @ 2x = 112x88
  {
    const c = new PixelCanvas(56, 44);
    c.bevelBox(25, 22, 6, 17, E.WOOD_DEEP, E.WOOD_HI, E.WOOD_BASE, E.WOOD_DARK);
    c.bevelBox(4, 5, 48, 19, E.WOOD_DEEP, E.WOOD_HI, E.WOOD_BASE, E.WOOD_DARK);
    // Subtle wood plank seams & rusty nail heads
    c.hline(6, 14, 44, E.WOOD_DARK);
    c.px(8, 8, E.STONE_DEEP); c.px(47, 8, E.STONE_DEEP);
    c.px(8, 20, E.STONE_DEEP); c.px(47, 20, E.STONE_DEEP);
    drawText5x7(c, 'LADANG', 28, 11, E.FLOWER_CREAM, E.WOOD_DEEP);
    // Small grass tufts at base of wooden stake
    c.line(23, 39, 21, 35, E.GRASS_DARK);
    c.line(32, 39, 34, 36, E.GRASS_HI);
    c.withGroundShadow(28, 39, 10, 3).savePNG('sprites/properti/papan_ladang.png');
  }
}

console.log('Generating Earthy Indonesian Rural Village Environment & Props (@ 2x)...');
buildGrassTile();
buildVillageRoads();
buildCliffAndStairs();
buildSawahAir();
buildPadiDecor();
buildFarmPlotAndSoil();
buildVillageProps();
console.log('Done! All earthy village ground tiles, sawah, soil, and props saved.');
