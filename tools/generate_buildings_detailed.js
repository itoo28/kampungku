/**
 * High-Detail Organic 16-bit/32-bit Pixel Art Indonesian Village Buildings Generator
 * Resolution: 2x finer logical pixels @ SCALE = 2 (4x more detail than v1, exact same output dimensions!)
 *
 * Anti-stiffness craft principles:
 *   - Concave curved overhanging eaves (atap limasan/joglo melengkung), scalloped clay genteng tiles,
 *     wooden rafters (kaso), weathered tile variation, and ornamental ridge caps (wuwungan)
 *   - Selective colored internal linework (zero harsh pure-black cages inside walls/windows!)
 *   - Cast eaves shadows, awning shadows, textured plaster, weathered wood planks, woven bamboo gedek
 *   - Draped scalloped cloth awnings, louvered windows (krepyak), boven vents, climbing vines & planters
 *   - Crisp 5x7 custom pixel typography for INDOMARET, ALFAMART, WARUNG, WARKOP, BAKSO, POS RONDA
 *   - Soft grounded ambient shadows underneath every building so nothing floats!
 *
 * Run: node tools/generate_buildings_detailed.js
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

// ============================================================================
// High-Craft Pixel Canvas
// ============================================================================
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

  ellipse(cx, cy, rx, ry, hex) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const nx = (x - cx) / rx;
        const ny = (y - cy) / ry;
        if (nx * nx + ny * ny <= 1.0) this.px(x, y, hex);
      }
    }
  }

  // Multiply-style soft shadow tint overlay (only affects existing opaque pixels or general canvas)
  shadeRect(x, y, w, h, rgbaHex) {
    this.rect(x, y, w, h, rgbaHex);
  }

  blit(other, ox, oy) {
    for (let y = 0; y < other.h; y++) {
      for (let x = 0; x < other.w; x++) {
        const rgba = other.getPx(x, y);
        if (rgba[3] > 0) this.px(ox + x, oy + y, rgba);
      }
    }
  }

  // Selective colored outer silhouette outline (keeps interior crisp & organic, zero boxy black cages!)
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
          const blend = (nD && !nU) ? 0.28 : 0.16; // warmer/lighter sel-out on sunlit top edges!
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

  // Ground ambient occlusion shadow beneath building footprint (soft rounded edges!)
  withGroundShadow(x0, y0, w, h, extendRight = 5) {
    const out = new PixelCanvas(this.w, this.h);
    const sw = w + extendRight;
    // Soft outer shadow spread with rounded corners
    out.rect(x0 + 3, y0 + 1, sw - 4, h, '#17111c20');
    out.rect(x0 + 1, y0 + 2, sw, h - 2, '#17111c22');
    // Deeper core contact shadow directly beneath building base
    out.rect(x0 + 3, y0 + 2, sw - 5, h - 3, '#17111c28');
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

// ============================================================================
// Crisp 5x7 Pixel Typography (Clean, Balanced, Legible Indonesian Signs!)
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
  Y: ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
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
// Sun-Warmed Earthy Indonesian Rural Village Palette ("Desa Nusantara Teduh")
// Naturally desaturated sun-baked clay, timber, kapur plaster & calm village tones!
// ============================================================================
const P = {
  OUT: '#261d1c',
  SHADOW_EAVE: '#1c151844',
  SHADOW_SOFT: '#1c151824',

  // Sun-Baked Javanese Terracotta Genteng Roof (warm clay, NOT bright orange!)
  TERR_SPEC: '#dea078',
  TERR_HI: '#c4744c',
  TERR_BASE: '#ab5635',
  TERR_MID: '#8c4127',
  TERR_DARK: '#6b2f1d',
  TERR_DEEP: '#4a1f15',

  // Weathered Charcoal-Slate Roof (Atap Sirap / Genteng Abu)
  SLATE_SPEC: '#9ba3a8',
  SLATE_HI: '#7b858c',
  SLATE_BASE: '#5d676e',
  SLATE_MID: '#495259',
  SLATE_DARK: '#363d42',
  SLATE_DEEP: '#24292e',

  // Sun-Faded Coastal Indigo/Blue-Slate Roof (for Rumah Biru — calm rural blue!)
  BLUE_SPEC: '#9db4c9',
  BLUE_HI: '#728fad',
  BLUE_BASE: '#526f8f',
  BLUE_MID: '#3e5773',
  BLUE_DARK: '#2d4159',
  BLUE_DEEP: '#1e2c3d',

  // Golden Weathered Rumbia / Ijuk Thatched Roof
  THATCH_SPEC: '#e8d79b',
  THATCH_HI: '#cfb672',
  THATCH_BASE: '#b39450',
  THATCH_MID: '#91743b',
  THATCH_DARK: '#6e5529',
  THATCH_DEEP: '#4a381b',

  // Warm Weathered Teakwood & Village Timber
  WOOD_SPEC: '#d4ae83',
  WOOD_HI: '#b5875a',
  WOOD_BASE: '#91633d',
  WOOD_MID: '#734b2c',
  WOOD_DARK: '#54351e',
  WOOD_DEEP: '#382213',

  // Natural Dried Bamboo (Bambu & Anyaman Gedek)
  BAMB_SPEC: '#e6d69c',
  BAMB_HI: '#cfb672',
  BAMB_BASE: '#b39552',
  BAMB_MID: '#8f743b',
  BAMB_DARK: '#6b5429',
  BAMB_DEEP: '#473619',

  // Warm Lime-Wash Village Plaster Walls (Tembok Kapur Desa)
  CREAM_SPEC: '#f2ead8',
  CREAM_HI: '#e8dcc4',
  CREAM_BASE: '#d9c9ac',
  CREAM_SHAD: '#bfa989',
  CREAM_DEEP: '#9c8669',

  WHITE_SPEC: '#f2f0e9',
  WHITE_BASE: '#e6e3da',
  WHITE_SHAD: '#cfc9be',
  WHITE_DEEP: '#a8a297',

  // Vintage Indonesian Pastel Sage Wall (Hijau Telor Asin / Kapur Teduh)
  SAGE_SPEC: '#c8d6be',
  SAGE_HI: '#acc2a3',
  SAGE_BASE: '#8fa888',
  SAGE_SHAD: '#718a6d',
  SAGE_DEEP: '#536951',

  // Weathered River-Stone Foundation & Porch Steps
  STONE_SPEC: '#e0d9ca',
  STONE_HI: '#ccc4b4',
  STONE_BASE: '#ada596',
  STONE_DARK: '#877f72',
  STONE_DEEP: '#5e584e',

  // Soft Village Windows, Glass & Cozy Interior
  GLASS_SPEC: '#d5e5e8',
  GLASS_HI: '#9dbbc7',
  GLASS_MID: '#638699',
  GLASS_DARK: '#3d5869',
  GLASS_DEEP: '#253742',
  WARM_GLOW: '#f0d88b',
  WARM_LAMP: '#e3be62',
  INTERIOR: '#302424',
  INTERIOR_DEEP: '#211818',

  // Calm Earthy Tropical Foliage & Soft Natural Flowers (harmonized with olive grass!)
  LEAF_SPEC: '#96a85a',
  LEAF_HI: '#798f45',
  LEAF_BASE: '#5d7534',
  LEAF_DARK: '#455c26',
  LEAF_DEEP: '#2f421b',
  FLOWER_RED: '#bd5c52',
  FLOWER_PINK: '#cf8282',
  FLOWER_YEL: '#d9b85b',
  FLOWER_WHT: '#ede5d1',

  // Sun-Softened Indonesian Retail / Warung Brand Accents (recognizable yet harmonious!)
  INDO_RED_HI: '#cf5a4c',
  INDO_RED: '#b53f35',
  INDO_RED_DK: '#822822',
  INDO_YEL_HI: '#ebd173',
  INDO_YEL: '#d9b548',
  INDO_YEL_DK: '#a68329',
  INDO_BLUE_HI: '#5582b5',
  INDO_BLUE: '#366194',
  INDO_BLUE_DK: '#224169',
  GAS_GREEN: '#669666',
  GAS_GREEN_DK: '#426b44',
  GALON_BLUE: '#7ba6bd',
  GALON_HI: '#bdd9e6',
};

const ROOF_RAMPS = {
  terracotta: { spec: P.TERR_SPEC, hi: P.TERR_HI, base: P.TERR_BASE, mid: P.TERR_MID, dark: P.TERR_DARK, deep: P.TERR_DEEP, ridge: P.TERR_SPEC },
  slate:      { spec: P.SLATE_SPEC, hi: P.SLATE_HI, base: P.SLATE_BASE, mid: P.SLATE_MID, dark: P.SLATE_DARK, deep: P.SLATE_DEEP, ridge: P.SLATE_SPEC },
  cobalt:     { spec: P.BLUE_SPEC, hi: P.BLUE_HI, base: P.BLUE_BASE, mid: P.BLUE_MID, dark: P.BLUE_DARK, deep: P.BLUE_DEEP, ridge: P.BLUE_SPEC },
  thatch:     { spec: P.THATCH_SPEC, hi: P.THATCH_HI, base: P.THATCH_BASE, mid: P.THATCH_MID, dark: P.THATCH_DARK, deep: P.THATCH_DEEP, ridge: P.BAMB_HI },
};

// ============================================================================
// Reusable Architectural Detail Builders (ZERO Stiff Rectangles!)
// ============================================================================

/**
 * Curved overhanging Limasan/Genteng roof with individual rounded overlapping clay tiles,
 * concave flaring eaves, ridge wuwungan, weathered tile variation, and underside rafters!
 */
function drawCurvedTileRoof(c, cx, topY, topW, botW, h, style = 'terracotta', opts = {}) {
  const r = ROOF_RAMPS[style] || ROOF_RAMPS.terracotta;
  const curve = opts.curve !== undefined ? opts.curve : 0.28; // concave flare!
  const seed = opts.seed || 101;
  const tileW = opts.tileW || 6;
  const tileH = opts.tileH || 6;
  const showRafters = opts.rafters !== false;
  const lisplangCol = opts.lisplang || null;

  // 1. Underside eaves shadow & exposed wooden rafters (ujung kaso)
  const eaveY = topY + h;
  if (showRafters) {
    const xL = Math.round(cx - botW / 2) + 2;
    const xR = Math.round(cx + botW / 2) - 2;
    c.rect(xL, eaveY - 1, xR - xL, 4, P.WOOD_DEEP);
    if (lisplangCol) {
      c.hline(xL - 1, eaveY, xR - xL + 2, lisplangCol);
      c.hline(xL - 1, eaveY + 1, xR - xL + 2, P.WOOD_DARK);
    } else {
      for (let rx = xL + 3; rx < xR - 3; rx += 8) {
        c.rect(rx, eaveY, 3, 3, P.WOOD_MID);
        c.px(rx, eaveY, P.WOOD_HI);
      }
    }
  }

  // 2. Main curved roof slope with staggered rounded clay shingles (genteng lengkung!)
  for (let dy = 0; dy < h; dy++) {
    const t = dy / Math.max(1, h - 1);
    // Concave curving slope (narrower near top, flares gently out near bottom eaves!)
    const shapedT = Math.pow(t, 1 + curve);
    const curW = topW + (botW - topW) * shapedT;
    const x0 = Math.round(cx - curW / 2);
    const x1 = Math.round(cx + curW / 2);
    const rowIdx = Math.floor((dy - 3) / tileH);
    const localY = (dy - 3) - rowIdx * tileH;
    const stagger = (rowIdx % 2) * Math.floor(tileW / 2);

    for (let x = x0; x <= x1; x++) {
      const u = (x - x0) / Math.max(1, x1 - x0);
      // Slight gentle roof sag/dip across long ridge for handcrafted warmth
      const isLeftEdge = (x <= x0 + 2);
      const isRightEdge = (x >= x1 - 2);

      // Ornate top ridge cap (wuwungan genteng)
      if (dy <= 3) {
        const ridgeSeg = (x % 5 === 0);
        if (dy === 0) c.px(x, topY + dy, ridgeSeg ? r.mid : r.spec);
        else if (dy === 1) c.px(x, topY + dy, u < 0.7 ? r.hi : r.base);
        else if (dy === 2) c.px(x, topY + dy, ridgeSeg ? r.dark : r.mid);
        else c.px(x, topY + dy, r.deep);
        continue;
      }

      // Scalloped bottom eave tiles (rounded arches along bottom edge!)
      const tx = ((x + stagger) % tileW + tileW) % tileW;
      if (dy >= h - 2) {
        const isScallopGap = (tx === 0 || tx === tileW - 1) && dy === h - 1;
        if (isScallopGap) continue; // breaks dead straight bottom horizontal line!
      }

      // Hip-roof beveled edge trim (karpusan miring)
      if (isLeftEdge) {
        c.px(x, topY + dy, (dy % 4 === 0) ? r.spec : r.hi);
        continue;
      }
      if (isRightEdge) {
        c.px(x, topY + dy, (dy % 4 === 0) ? r.mid : r.dark);
        continue;
      }

      // Individual curved clay tile shading + deterministic natural weathering!
      const tileIdX = Math.floor((x + stagger) / tileW);
      const jitter = hash2(tileIdX, rowIdx, seed);
      const shadeBias = u * 0.45 + t * 0.25 + (jitter - 0.5) * 0.38;

      let col = r.base;
      if (localY === tileH - 1) {
        // Horizontal overlap cast shadow under each tile course
        col = (tx === 0) ? r.deep : r.dark;
      } else if (tx === 0) {
        // Vertical flute groove between curved genteng tiles
        col = r.dark;
      } else if (tx === 1 && localY < tileH - 2) {
        // Left curved tile sunlit crest!
        col = shadeBias < 0.35 ? r.spec : (shadeBias < 0.65 ? r.hi : r.base);
      } else if (tx === tileW - 1) {
        col = shadeBias > 0.55 ? r.dark : r.mid;
      } else {
        if (shadeBias < 0.28) col = r.hi;
        else if (shadeBias < 0.58) col = r.base;
        else if (shadeBias < 0.80) col = r.mid;
        else col = r.dark;
      }

      // Subtle mossy/sun-bleached character accent on rare older clay tiles
      if (opts.moss && jitter > 0.93 && localY >= 2 && localY <= 4 && tx >= 2 && tx <= 4 && t > 0.45) {
        col = P.LEAF_DARK;
      }

      c.px(x, topY + dy, col);
    }
  }

  // Ornamental terracotta finials on roof ridge ends (kuncup wuwungan)
  if (opts.finials) {
    const fxL = Math.round(cx - topW / 2);
    const fxR = Math.round(cx + topW / 2);
    for (const fx of [fxL, fxR]) {
      c.rect(fx - 1, topY - 3, 3, 4, r.mid);
      c.px(fx, topY - 4, r.spec);
      c.px(fx - 1, topY - 2, r.hi);
    }
  }
}

/**
 * Shaggy Golden Thatched Roof (Atap Rumbia / Ijuk) for Saung Sawah
 */
function drawThatchRoof(c, cx, topY, topW, botW, h, seed = 303) {
  const r = ROOF_RAMPS.thatch;
  for (let dy = 0; dy < h; dy++) {
    const t = dy / Math.max(1, h - 1);
    const curW = topW + (botW - topW) * Math.pow(t, 1.24);
    const x0 = Math.round(cx - curW / 2);
    const x1 = Math.round(cx + curW / 2);

    for (let x = x0; x <= x1; x++) {
      const u = (x - x0) / Math.max(1, x1 - x0);
      if (dy <= 3) {
        // Knotted bamboo ridge pole + dark ijuk palm-fiber lashings
        const tie = (x % 9 < 2);
        c.px(x, topY + dy, tie ? P.WOOD_DEEP : (dy <= 1 ? P.BAMB_SPEC : P.BAMB_MID));
        continue;
      }
      // 3 overlapping shaggy palm-frond thatch tiers!
      const tier = Math.floor((dy - 4) / 11);
      const ty = (dy - 4) % 11;
      const tuftId = Math.floor((x + tier * 3) / 2);
      const strand = hash2(tuftId, tier, seed);
      const fine = hash2(x, dy, seed + 17);
      // Irregular feathery hanging straw tips at bottom eaves
      const fringeLen = Math.floor(strand * 3.2);
      if (dy >= h - 3 && (dy - (h - 3)) > fringeLen) continue;

      // Soft organic sunlight transition across the roof slope (zero sharp stripe!)
      const lightVal = u + (strand - 0.5) * 0.28 + (fine - 0.5) * 0.08 + t * 0.14;
      const isGroove = ((x + tier * 2) % 3 === 0) && strand < 0.65;

      let col = r.base;
      if (ty === 10 && strand > 0.22) col = r.dark;
      else if (ty === 9 && strand > 0.55) col = r.mid;
      else if (ty === 0 && dy > 8) col = r.deep; // crisp overlap shadow under previous tier!
      else if (lightVal < 0.26) col = isGroove ? r.base : (fine > 0.5 ? r.spec : r.hi);
      else if (lightVal < 0.52) col = isGroove ? r.mid : (strand > 0.55 ? r.hi : r.base);
      else if (lightVal < 0.78) col = isGroove ? r.dark : (strand > 0.55 ? r.base : r.mid);
      else col = isGroove ? r.deep : (strand > 0.6 ? r.mid : r.dark);
      c.px(x, topY + dy, col);
    }
  }
}

/**
 * Smooth Painterly Plaster Wall with Subtle Sunlit Gradient, Eaves Cast Shadow & Stone Plinth
 */
function drawPlasterWall(c, x, y, w, h, ramp, opts = {}) {
  const seed = opts.seed || 42;
  const plinthH = opts.plinthH !== undefined ? opts.plinthH : 11;
  const eaveShadowH = opts.eaveShadowH !== undefined ? opts.eaveShadowH : 6;

  // Clean sunlit plaster gradient with subtle horizontal trowel texture (no blocky camo noise!)
  for (let dy = 0; dy < h; dy++) {
    const v = dy / Math.max(1, h - 1);
    for (let dx = 0; dx < w; dx++) {
      const u = dx / Math.max(1, w - 1);
      // Soft directional light from top-left -> warm highlight left, gentle shade right
      let col = ramp.base;
      if (u < 0.14 && v < 0.78) col = ramp.hi;
      else if (u > 0.86) col = ramp.shad;
      else if (v > 0.74 && v < 0.85 && hash2(dx >> 2, dy, seed) < 0.25) col = ramp.shad;
      c.px(x + dx, y + dy, col);
    }
  }
  // Just 2-3 tiny tasteful plaster accents (warm horizontal trowel highlights)
  for (let i = 0; i < 4; i++) {
    const sx = x + 6 + Math.floor(hash2(i, 1, seed + 3) * Math.max(4, w - 16));
    const sy = y + eaveShadowH + 4 + Math.floor(hash2(i, 2, seed + 3) * Math.max(4, h - plinthH - eaveShadowH - 10));
    c.hline(sx, sy, 4, ramp.hi);
    c.hline(sx + 1, sy + 1, 3, ramp.shad);
  }

  // Subtle decorative horizontal trim or wainscot band if requested
  if (opts.wainscotH && opts.wainscotCol) {
    const wy = y + h - plinthH - opts.wainscotH;
    c.rect(x, wy, w, opts.wainscotH, opts.wainscotCol);
    c.hline(x, wy, w, opts.wainscotHi || P.CREAM_HI);
  }

  // Beveled cobblestone / concrete plinth along bottom
  if (plinthH > 0) {
    const py = y + h - plinthH;
    c.hline(x, py, w, P.STONE_SPEC);
    c.hline(x, py + 1, w, P.STONE_HI);
    for (let dy = 2; dy < plinthH; dy++) {
      for (let dx = 0; dx < w; dx++) {
        const brickRow = Math.floor((dy - 2) / 4);
        const bx = (dx + brickRow * 5) % 10;
        const by = (dy - 2) % 4;
        if (by === 3 || bx === 0) {
          c.px(x + dx, py + dy, P.STONE_DEEP);
        } else {
          const jitter = hash2(Math.floor((dx + brickRow * 5) / 10), brickRow, seed + 9);
          c.px(x + dx, py + dy, dy > plinthH - 3 ? P.STONE_DARK : (jitter > 0.5 ? P.STONE_BASE : P.STONE_HI));
        }
      }
    }
    // Tiny grass/moss specks grounding the stone foundation!
    for (let dx = 3; dx < w - 3; dx += 7) {
      if (hash2(dx, 1, seed + 55) > 0.55) {
        c.px(x + dx, y + h - 1, P.LEAF_DARK);
        c.px(x + dx + 1, y + h - 2, P.LEAF_BASE);
      }
    }
  }

  // Crisp soft wall edge shading (warm dark trim, NOT harsh pure-black)
  c.vline(x, y, h, ramp.deep);
  c.vline(x + w - 1, y, h, ramp.deep);
  c.hline(x, y + h - 1, w, P.STONE_DEEP);

  // Soft cast shadow falling directly from overhanging roof eaves!
  if (eaveShadowH > 0) {
    c.shadeRect(x, y, w, eaveShadowH, P.SHADOW_EAVE);
    c.shadeRect(x, y + eaveShadowH, w, 2, P.SHADOW_SOFT);
  }
}

/**
 * Woven Bamboo Gedek / Bilik Panel (Authentic Indonesian Warung & Pos Ronda Wall!)
 */
function drawBambooGedek(c, x, y, w, h) {
  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      const diag = ((dx + dy) >> 1) % 3;
      const cross = ((dx - dy + 256) >> 1) % 3;
      let col = P.BAMB_BASE;
      if (diag === 0) col = P.BAMB_HI;
      else if (cross === 0) col = P.BAMB_MID;
      if ((dx + dy) % 6 === 0) col = P.BAMB_DARK;
      c.px(x + dx, y + dy, col);
    }
  }
  // Horizontal bamboo structural battens with lashings
  c.hline(x, y, w, P.BAMB_DARK);
  c.hline(x, y + 1, w, P.BAMB_HI);
  c.hline(x, y + h - 2, w, P.BAMB_DARK);
  c.hline(x, y + h - 1, w, P.BAMB_DEEP);
}

/**
 * Draped Scalloped Fabric Awning (breaks straight horizontal lines!)
 */
function drawScallopedAwning(c, x, y, w, h, colA, shadA, colB, shadB, stripeW = 7) {
  // Cast drop shadow below awning
  c.shadeRect(x + 1, y + h, w - 2, 4, P.SHADOW_EAVE);

  for (let dx = 0; dx < w; dx++) {
    const stripe = Math.floor(dx / stripeW);
    const localX = dx % stripeW;
    const isA = (stripe % 2 === 0);
    const main = isA ? colA : colB;
    const shad = isA ? shadA : shadB;
    // Rounded scallop curve at bottom of each cloth stripe!
    const u = (localX + 0.5) / stripeW;
    const scallopDrop = Math.round(Math.sin(u * Math.PI) * 2.2);

    for (let dy = 0; dy < h + scallopDrop; dy++) {
      let col = main;
      if (dy === 0) col = shad;
      else if (localX === 0) col = shad; // soft vertical fabric pleat crease
      else if (dy >= h - 2) col = shad;
      else if (dy <= 2 && localX > 1 && localX < stripeW - 1) col = isA ? colA : P.WHITE_SPEC;
      c.px(x + dx, y + dy, col);
    }
    // Crisp dark fabric hem pixel at bottom of scallop
    c.px(x + dx, y + h + scallopDrop, P.WOOD_DEEP);
  }
}

/**
 * Detailed Indonesian Residential Window (Louvered Shutters / Curtains / Glass Glint / Flower Box!)
 */
function drawVillageWindow(c, x, y, w, h, opts = {}) {
  const frameCol = opts.frame || P.WOOD_MID;
  const frameHi = opts.frameHi || P.WOOD_HI;
  const frameDk = opts.frameDk || P.WOOD_DEEP;
  const warmInside = opts.warm || false;

  // Cast shadow beneath windowsill
  c.shadeRect(x - 1, y + h + 1, w + 2, 3, P.SHADOW_EAVE);

  // Outer carved wooden frame (warm dark wood, NOT pure black!)
  c.bevelBox(x, y, w, h, frameDk, frameHi, frameCol, P.WOOD_DARK);

  // Inner glass recess
  const gx = x + 2, gy = y + 2, gw = w - 4, gh = h - 4;
  c.rect(gx, gy, gw, gh, warmInside ? '#5c4b3c' : P.GLASS_DEEP);
  c.rect(gx + 1, gy + 1, gw - 2, gh - 2, warmInside ? '#b58d52' : P.GLASS_MID);

  // Warm curtain drapes peeking inside top corners
  if (opts.curtains) {
    c.rect(gx + 1, gy + 1, 3, gh - 4, P.CREAM_HI);
    c.rect(gx + gw - 4, gy + 1, 3, gh - 4, P.CREAM_HI);
    c.vline(gx + 3, gy + 1, gh - 4, P.CREAM_SHAD);
    c.vline(gx + gw - 4, gy + 1, gh - 4, P.CREAM_SHAD);
  }

  // Diagonal sunlight reflection across glass panes
  for (let i = 0; i < Math.min(gw, gh) - 2; i++) {
    c.px(gx + 1 + i, gy + gh - 3 - i, warmInside ? P.WARM_GLOW : P.GLASS_HI);
    if (i < 4) c.px(gx + 2 + i, gy + 1 + i, P.GLASS_SPEC);
  }

  // Mullion crossbars (vertical & horizontal wooden muntins)
  const midX = gx + Math.floor(gw / 2);
  const midY = gy + Math.floor(gh / 2);
  c.vline(midX, gy, gh, frameDk);
  c.vline(midX - 1, gy, gh, frameCol);
  c.hline(gx, midY, gw, frameDk);
  c.hline(gx, midY - 1, gw, frameCol);

  // Protruding wooden windowsill
  c.rect(x - 2, y + h - 1, w + 4, 3, frameDk);
  c.hline(x - 1, y + h - 1, w + 2, frameHi);
  c.hline(x - 1, y + h, w + 2, frameCol);

  // Optional open Indonesian wooden louvered shutters (jendela krepyak) on left & right!
  if (opts.shutters) {
    const shCol = opts.shutterCol || P.WOOD_BASE;
    const shHi = opts.shutterHi || P.WOOD_HI;
    const shDk = opts.shutterDk || P.WOOD_DEEP;
    const sw = 5;
    for (const sx of [x - sw, x + w]) {
      c.bevelBox(sx, y, sw, h, shDk, shHi, shCol, P.WOOD_DARK);
      for (let ly = y + 3; ly < y + h - 2; ly += 3) {
        c.hline(sx + 1, ly, sw - 2, shDk);
      }
    }
  }

  // Optional blooming flower planter box spilling organically below window!
  if (opts.flowerBox) {
    const bx = x - 2, by = y + h + 1, bw = w + 4;
    c.bevelBox(bx, by, bw, 6, P.TERR_DEEP, P.TERR_HI, P.TERR_MID, P.TERR_DARK);
    // Lush trailing green leaves + colorful blossoms
    for (let lx = bx + 1; lx < bx + bw - 1; lx += 3) {
      c.ellipse(lx + 1, by - 1, 2.5, 2.0, P.LEAF_DARK);
      c.ellipse(lx + 1, by - 2, 1.8, 1.5, P.LEAF_BASE);
      c.px(lx, by - 2, P.LEAF_HI);
    }
    const blooms = [P.FLOWER_RED, P.FLOWER_YEL, P.FLOWER_PINK, P.FLOWER_WHT];
    for (let i = 0; i < 4; i++) {
      const fx = bx + 3 + Math.round((i * (bw - 7)) / 3);
      c.px(fx, by - 3, blooms[i % blooms.length]);
      c.px(fx + 1, by - 2, blooms[i % blooms.length]);
    }
  }
}

/**
 * Detailed Carved Teakwood Indonesian Residential Door with Boven (Ventilation Transom) & Porch Step
 */
function drawVillageDoor(c, x, y, w, h, opts = {}) {
  const leafCol = opts.leaf || P.WOOD_BASE;
  const leafHi = opts.leafHi || P.WOOD_HI;
  const leafDk = opts.leafDk || P.WOOD_DARK;
  const frameCol = opts.frame || P.WOOD_DEEP;
  const frameHi = opts.frameHi || P.WOOD_MID;
  const hasBoven = opts.boven !== false;
  const isDouble = opts.double || false;

  // Outer carved door jamb
  c.bevelBox(x, y, w, h, frameCol, frameHi, frameCol, P.WOOD_DEEP);

  let doorY = y + 2;
  let doorH = h - 3;

  // Indonesian ventilation transom (angin-angin / boven) above door!
  if (hasBoven) {
    const bh = 6;
    c.rect(x + 2, y + 2, w - 4, bh, P.INTERIOR_DEEP);
    // Decorative wooden lattice bars inside boven
    for (let bx = x + 5; bx < x + w - 4; bx += 4) {
      c.vline(bx, y + 2, bh, frameHi);
    }
    c.hline(x + 2, y + 2 + bh, w - 4, frameCol);
    c.hline(x + 2, y + 3 + bh, w - 4, frameHi);
    doorY = y + 4 + bh;
    doorH = h - 5 - bh;
  }

  // Single or Double carved panel door leaves
  if (isDouble) {
    const halfW = Math.floor((w - 5) / 2);
    for (const dx of [x + 2, x + 3 + halfW]) {
      c.bevelBox(dx, doorY, halfW, doorH, P.WOOD_DEEP, leafHi, leafCol, leafDk);
      // Upper & lower inset carved panels
      c.bevelBox(dx + 2, doorY + 2, halfW - 4, Math.floor(doorH * 0.42), leafDk, leafDk, leafCol, leafHi);
      c.bevelBox(dx + 2, doorY + Math.floor(doorH * 0.52), halfW - 4, Math.floor(doorH * 0.36), leafDk, leafDk, leafCol, leafHi);
    }
    // Brass handles in center
    c.rect(x + 2 + halfW - 2, doorY + Math.floor(doorH * 0.52), 2, 3, P.INDO_YEL_HI);
    c.rect(x + 4 + halfW, doorY + Math.floor(doorH * 0.52), 2, 3, P.INDO_YEL_HI);
  } else {
    c.bevelBox(x + 2, doorY, w - 4, doorH, P.WOOD_DEEP, leafHi, leafCol, leafDk);
    c.bevelBox(x + 4, doorY + 3, w - 8, Math.floor(doorH * 0.38), leafDk, leafDk, leafCol, leafHi);
    c.bevelBox(x + 4, doorY + Math.floor(doorH * 0.50), w - 8, Math.floor(doorH * 0.38), leafDk, leafDk, leafCol, leafHi);
    // Brass doorknob
    const knobX = opts.knobLeft ? x + 4 : x + w - 6;
    c.rect(knobX, doorY + Math.floor(doorH * 0.52), 2, 2, P.INDO_YEL_HI);
    c.px(knobX, doorY + Math.floor(doorH * 0.52) + 2, P.INDO_YEL_DK);
  }

  // Stone entrance step + doormat
  if (opts.step !== false) {
    const sy = y + h;
    c.bevelBox(x - 4, sy, w + 8, 6, P.STONE_DEEP, P.STONE_SPEC, P.STONE_HI, P.STONE_DARK);
    if (opts.matCol) {
      c.rect(x + 1, sy + 1, w - 2, 3, opts.matCol);
      c.hline(x + 2, sy + 1, w - 4, P.CREAM_HI);
    }
  }
}

/**
 * Lush Potted Tropical Plant (Breaks Rectangular Building Corners!)
 */
function drawPottedPlant(c, cx, baseY, style = 'bush') {
  // Terracotta clay pot with rim
  c.rect(cx - 4, baseY - 6, 9, 6, P.TERR_MID);
  c.vline(cx - 4, baseY - 6, 6, P.TERR_HI);
  c.vline(cx + 4, baseY - 6, 6, P.TERR_DEEP);
  c.hline(cx - 5, baseY - 7, 11, P.TERR_HI);
  c.hline(cx - 5, baseY - 6, 11, P.TERR_DARK);
  c.hline(cx - 4, baseY, 9, P.TERR_DEEP);

  if (style === 'palm') {
    // Graceful arching tropical palm fronds
    const fronds = [[-6, -5], [-4, -9], [0, -11], [5, -9], [7, -5]];
    for (const [fx, fy] of fronds) {
      c.line(cx, baseY - 7, cx + fx, baseY - 7 + fy, P.LEAF_DARK);
      c.line(cx, baseY - 8, cx + fx, baseY - 8 + fy, P.LEAF_BASE);
      c.px(cx + Math.round(fx * 0.7), baseY - 8 + Math.round(fy * 0.7), P.LEAF_HI);
    }
  } else {
    // Organic rounded lush foliage + tiny flowers
    c.ellipse(cx, baseY - 10, 6.0, 4.5, P.LEAF_DEEP);
    c.ellipse(cx - 2, baseY - 11, 4.5, 3.8, P.LEAF_DARK);
    c.ellipse(cx + 2, baseY - 10.5, 4.2, 3.5, P.LEAF_BASE);
    c.ellipse(cx - 1, baseY - 12.5, 3.8, 2.8, P.LEAF_HI);
    c.px(cx - 2, baseY - 13, P.LEAF_SPEC);
    if (style === 'flower') {
      c.px(cx - 3, baseY - 10, P.FLOWER_PINK);
      c.px(cx + 2, baseY - 12, P.FLOWER_YEL);
      c.px(cx + 3, baseY - 9, P.FLOWER_RED);
    }
  }
}

/**
 * Organic Lush Hanging Bougainvillea & Ivy Cluster (Softens Wall Corners Naturally!)
 */
function drawClimbingVine(c, x, yTop, h, side = 1, flowers = true) {
  // Lush top foliage crown cascading organically from beneath the roof eaves
  const clusters = [
    { ox: 0,           oy: 2,  rx: 5.5, ry: 3.5 },
    { ox: side * 3.5,  oy: 4,  rx: 4.5, ry: 3.2 },
    { ox: side * 1.0,  oy: 9,  rx: 4.2, ry: 3.6 },
    { ox: -side * 1.2, oy: 15, rx: 3.4, ry: 3.2 },
    { ox: side * 0.8,  oy: 22, rx: 2.8, ry: 3.0 },
  ];
  if (h > 30) {
    clusters.push({ ox: -side * 0.5, oy: 29, rx: 2.3, ry: 2.6 });
    clusters.push({ ox: side * 0.5,  oy: 35, rx: 1.8, ry: 2.2 });
  }
  // Pass 1: deep shadow foliage mass
  for (const cl of clusters) {
    if (cl.oy > h) continue;
    c.ellipse(x + cl.ox, yTop + cl.oy + 1, cl.rx, cl.ry, P.LEAF_DEEP);
    c.ellipse(x + cl.ox, yTop + cl.oy, cl.rx - 0.6, cl.ry - 0.5, P.LEAF_DARK);
  }
  // Pass 2: sunlit upper-left leaf tufts
  for (const cl of clusters) {
    if (cl.oy > h) continue;
    c.ellipse(x + cl.ox - 0.6, yTop + cl.oy - 0.8, Math.max(1.2, cl.rx - 1.5), Math.max(1.0, cl.ry - 1.2), P.LEAF_BASE);
    c.px(x + cl.ox - 1, yTop + cl.oy - 1.2, P.LEAF_HI);
  }
  // Pass 3: delicate tropical bougainvillea blossoms nestled in leaves!
  if (flowers) {
    const blossoms = [
      [x + side * 2, yTop + 3, P.FLOWER_PINK],
      [x - side * 1, yTop + 8, P.FLOWER_RED],
      [x + side * 1, yTop + 14, P.FLOWER_PINK],
      [x,            yTop + 21, P.FLOWER_WHT],
    ];
    for (const [bx, by, bcol] of blossoms) {
      if (by - yTop > h - 3) continue;
      c.px(bx, by, bcol);
      c.px(bx + 1, by, bcol);
      c.px(bx, by - 1, P.FLOWER_WHT);
    }
  }
}

/**
 * Cozy Wooden Bench (Used Outside Warung, Warkop, Bakso)
 */
function drawFrontBench(c, x, y, w) {
  c.shadeRect(x + 1, y + 9, w - 1, 3, P.SHADOW_EAVE);
  // Legs
  c.bevelBox(x + 3, y + 5, 5, 7, P.WOOD_DEEP, P.WOOD_MID, P.WOOD_DARK, P.WOOD_DEEP);
  c.bevelBox(x + w - 8, y + 5, 5, 7, P.WOOD_DEEP, P.WOOD_MID, P.WOOD_DARK, P.WOOD_DEEP);
  // Plank seat with wood grain bevel
  c.bevelBox(x, y, w, 6, P.WOOD_DEEP, P.WOOD_SPEC, P.WOOD_HI, P.WOOD_MID);
  c.hline(x + 2, y + 3, w - 4, P.WOOD_BASE);
  c.hline(x + 1, y + 5, w - 2, P.WOOD_DARK);
}

/**
 * Warm Glowing Porch / Warung Hanging Lamp
 */
function drawHangingLamp(c, cx, topY, cordLen = 4) {
  c.vline(cx, topY, cordLen, P.WOOD_DEEP);
  const ly = topY + cordLen;
  // Soft warm ambient halo
  c.ellipse(cx, ly + 3, 6.5, 5.5, '#ffe89438');
  c.ellipse(cx, ly + 3, 4.0, 3.5, '#ffdf6e55');
  // Metal dome shade + glowing bulb
  c.hline(cx - 3, ly, 7, P.SLATE_DARK);
  c.hline(cx - 2, ly - 1, 5, P.SLATE_HI);
  c.rect(cx - 1, ly + 1, 3, 3, P.WARM_LAMP);
  c.px(cx, ly + 2, P.WHITE_SPEC);
}

// ============================================================================
// 1. INDOMARET DESA (160x128 @ 2x = 320x256 px)
// ============================================================================
function buildIndomaret() {
  const c = new PixelCanvas(160, 128);

  // Curved terracotta village roof peeking cleanly above modern Indomaret fascia
  drawCurvedTileRoof(c, 80, 5, 130, 148, 28, 'terracotta', { curve: 0.22, seed: 11, rafters: false, finials: false });

  // White/Light-Gray Modern Storefront Walls with Subtle Architectural Panel Lines & Plinth
  drawPlasterWall(c, 12, 56, 136, 61, {
    hi: P.WHITE_SPEC, base: P.WHITE_BASE, shad: P.WHITE_SHAD, deep: P.WHITE_DEEP,
  }, { plinthH: 10, eaveShadowH: 5, seed: 12 });
  // Vertical crisp architectural tile grooves on white facade
  for (let gx = 20; gx < 144; gx += 16) c.vline(gx, 60, 46, P.WHITE_SHAD);

  // Iconic Indomaret Illuminated Facade Canopy (Red -> Yellow -> Blue with bevel & subtle lighting)
  c.bevelBox(8, 31, 144, 28, P.INDO_BLUE_DK, P.INDO_RED_HI, P.WHITE_BASE, P.INDO_BLUE_DK);
  c.rect(9, 32, 142, 9, P.INDO_RED);
  c.hline(10, 32, 140, P.INDO_RED_HI);
  c.rect(9, 41, 142, 4, P.INDO_YEL);
  c.hline(10, 41, 140, P.INDO_YEL_HI);
  c.rect(9, 45, 142, 12, P.INDO_BLUE);
  c.hline(10, 56, 140, P.INDO_BLUE_DK);
  // Subtle downlight bulbs tucked under canopy lip!
  for (let lx = 22; lx <= 138; lx += 29) {
    c.rect(lx, 58, 3, 2, P.WARM_GLOW);
    c.ellipse(lx + 1, 61, 4, 2.5, '#fff5c230');
  }

  // Crisp Framed White Signboard Plaque ("INDOMARET")
  c.bevelBox(28, 34, 104, 18, P.INDO_BLUE_DK, P.WHITE_SPEC, P.WHITE_SPEC, P.WHITE_SHAD);
  c.rect(30, 36, 100, 2, P.INDO_RED);
  c.rect(30, 48, 100, 2, P.INDO_BLUE);
  drawText5x7(c, 'INDOMARET', 80, 39, P.INDO_BLUE_DK, '#c5d6f0', 2);

  // Left Wide Storefront Glass Window (Detailed Colorful Snack Aisles & Reflections!)
  c.bevelBox(20, 65, 42, 34, P.SLATE_DARK, P.SLATE_HI, P.GLASS_DARK, P.SLATE_DEEP);
  c.rect(22, 67, 38, 30, P.GLASS_MID);
  // Warm interior ceiling glow
  c.rect(22, 67, 38, 4, '#8ba9b8');
  // 3 Rows of stocked grocery shelves inside
  const shelfCols = [
    [P.INDO_RED, P.INDO_YEL, P.LEAF_HI, P.INDO_BLUE, P.TERR_HI],
    [P.INDO_BLUE_HI, P.WHITE_SPEC, P.INDO_RED, P.INDO_YEL, P.FLOWER_PINK],
    [P.LEAF_BASE, P.INDO_YEL_HI, P.INDO_RED, P.GALON_BLUE, P.CREAM_HI],
  ];
  for (let row = 0; row < 3; row++) {
    const sy = 75 + row * 8;
    c.rect(23, sy + 3, 36, 2, P.CREAM_SHAD);
    c.hline(23, sy + 3, 36, P.CREAM_SPEC);
    for (let item = 0; item < 5; item++) {
      const ix = 25 + item * 7;
      c.rect(ix, sy, 5, 3, shelfCols[row][item]);
      c.hline(ix, sy, 4, P.WHITE_SPEC);
    }
  }
  // Crisp diagonal window reflections
  for (let i = 0; i < 14; i++) {
    c.px(24 + i, 80 - i, P.GLASS_SPEC);
    c.px(25 + i, 80 - i, P.GLASS_HI);
  }
  // Small red-yellow promo sticker in corner
  c.rect(52, 69, 6, 6, P.INDO_YEL);
  c.rect(53, 70, 4, 2, P.INDO_RED);

  // Right Wide Storefront Glass Window (Drink Chiller Fridge + Ice Cream Freezer!)
  c.bevelBox(98, 65, 42, 34, P.SLATE_DARK, P.SLATE_HI, P.GLASS_DARK, P.SLATE_DEEP);
  c.rect(100, 67, 38, 30, P.GLASS_MID);
  c.rect(100, 67, 38, 4, '#8ba9b8');
  // Tall Cold Drink Chiller on left side
  c.bevelBox(102, 69, 17, 25, P.WHITE_DEEP, P.WHITE_SPEC, P.WHITE_BASE, P.WHITE_SHAD);
  c.rect(104, 71, 13, 3, P.GALON_BLUE);
  c.rect(104, 76, 13, 3, P.INDO_RED);
  c.rect(104, 81, 13, 3, P.LEAF_HI);
  c.rect(104, 86, 13, 3, P.INDO_YEL);
  // Ice Cream Chest & Snack Rack on right side
  c.rect(121, 74, 15, 2, P.CREAM_SPEC);
  c.rect(122, 71, 5, 3, P.INDO_YEL);
  c.rect(129, 71, 6, 3, P.INDO_RED);
  c.bevelBox(121, 82, 15, 13, P.WHITE_DEEP, P.WHITE_SPEC, P.WHITE_SPEC, P.WHITE_SHAD);
  c.rect(122, 84, 13, 3, P.INDO_RED);
  c.rect(122, 87, 13, 2, P.INDO_BLUE);
  // Window reflection
  for (let i = 0; i < 12; i++) {
    c.px(102 + i, 79 - i, P.GLASS_SPEC);
  }

  // Center Blue Automatic Sliding Glass Doors + Tiled Porch Step & Red Mat
  c.bevelBox(66, 63, 28, 53, P.INDO_BLUE_DK, P.INDO_BLUE_HI, P.INDO_BLUE, P.INDO_BLUE_DK);
  c.rect(69, 66, 10, 47, P.GLASS_MID);
  c.rect(81, 66, 10, 47, P.GLASS_MID);
  c.rect(79, 66, 2, 47, P.INDO_BLUE_DK);
  // Door push handles & "BUKA" blue-white decal
  c.rect(77, 86, 1, 7, P.WHITE_SPEC);
  c.rect(82, 86, 1, 7, P.WHITE_SPEC);
  c.rect(71, 76, 6, 3, P.WHITE_SPEC);
  c.rect(83, 76, 6, 3, P.INDO_RED);
  for (let i = 0; i < 9; i++) {
    c.px(70 + i, 74 - i, P.GLASS_SPEC);
    c.px(82 + i, 74 - i, P.GLASS_SPEC);
  }
  // Porch steps + classic Indomaret red welcome mat
  c.bevelBox(60, 115, 40, 8, P.STONE_DEEP, P.STONE_SPEC, P.STONE_HI, P.STONE_DARK);
  c.rect(67, 117, 26, 4, P.INDO_RED_DK);
  c.hline(68, 117, 24, P.INDO_RED);

  // Outdoor Blue Trash Bin + Potted Palm + Iconic Roadside Indomaret Pole Sign!
  c.bevelBox(142, 101, 9, 15, P.INDO_BLUE_DK, P.INDO_BLUE_HI, P.INDO_BLUE, P.INDO_BLUE_DK);
  c.rect(143, 103, 7, 3, P.SLATE_DARK); // bin opening
  drawPottedPlant(c, 58, 117, 'palm');
  drawPottedPlant(c, 102, 117, 'palm');

  // Roadside Indomaret Illuminated Pole Sign on Front Left
  c.rect(10, 88, 5, 34, P.SLATE_DEEP);
  c.vline(11, 89, 32, P.STONE_SPEC);
  c.vline(12, 89, 32, P.STONE_BASE);
  c.bevelBox(2, 68, 22, 22, P.INDO_BLUE_DK, P.WHITE_SPEC, P.WHITE_SPEC, P.WHITE_SHAD);
  c.rect(4, 70, 18, 6, P.INDO_RED);
  c.hline(4, 70, 18, P.INDO_RED_HI);
  c.rect(4, 76, 18, 4, P.INDO_YEL);
  c.rect(4, 80, 18, 8, P.INDO_BLUE);
  c.rect(6, 77, 14, 2, P.WHITE_SPEC);

  c.selectiveOutline(P.OUT);
  c.withGroundShadow(10, 115, 138, 9, 6).savePNG('sprites/bangunan/indomaret.png');
}

// ============================================================================
// 2. ALFAMART DESA (160x128 @ 2x = 320x256 px)
// ============================================================================
function buildAlfamart() {
  const c = new PixelCanvas(160, 128);

  // Sleek slate-charcoal overhanging tiled roof
  drawCurvedTileRoof(c, 80, 5, 130, 148, 28, 'slate', { curve: 0.20, seed: 21, rafters: false, finials: false });

  // Clean Warm-Cream Modern Storefront Wall + Concrete Plinth
  drawPlasterWall(c, 12, 56, 136, 61, {
    hi: P.WHITE_SPEC, base: '#f7f3eb', shad: '#ded7cb', deep: '#b8b0a3',
  }, { plinthH: 10, eaveShadowH: 5, seed: 22 });

  // Iconic Alfamart Bold Red Fascia Canopy with Yellow & Blue Bottom Ribbons!
  c.bevelBox(8, 31, 144, 28, P.INDO_RED_DK, P.INDO_RED_HI, P.INDO_RED, P.INDO_RED_DK);
  c.hline(10, 32, 140, P.INDO_RED_HI);
  c.rect(9, 49, 142, 4, P.INDO_YEL);
  c.hline(10, 49, 140, P.INDO_YEL_HI);
  c.rect(9, 53, 142, 5, P.INDO_BLUE);
  c.hline(10, 57, 140, P.INDO_BLUE_DK);
  // Subtle recessed LED awning spots
  for (let lx = 22; lx <= 138; lx += 29) {
    c.rect(lx, 59, 3, 2, P.WARM_GLOW);
    c.ellipse(lx + 1, 62, 4, 2.5, '#fff5c230');
  }

  // Crisp White Framed Sign Plaque ("ALFAMART" in bold Alfamart red!)
  c.bevelBox(30, 33, 100, 16, P.INDO_RED_DK, P.WHITE_SPEC, P.WHITE_SPEC, P.WHITE_SHAD);
  c.rect(32, 46, 96, 2, P.INDO_YEL);
  drawText5x7(c, 'ALFAMART', 80, 37, P.INDO_RED, '#f5c7c4', 2);

  // Left Storefront Glass Window (Colorful Snacks & Coffee Corner)
  c.bevelBox(20, 65, 42, 34, P.INDO_RED_DK, P.INDO_RED_HI, P.GLASS_DARK, P.SLATE_DEEP);
  c.rect(22, 67, 38, 30, P.GLASS_MID);
  c.rect(22, 67, 38, 4, '#8ba9b8');
  const rows = [
    [P.INDO_YEL, P.INDO_RED, P.INDO_BLUE, P.LEAF_HI, P.WHITE_SPEC],
    [P.FLOWER_PINK, P.INDO_YEL_HI, P.INDO_RED, P.GALON_BLUE, P.TERR_HI],
    [P.INDO_RED, P.CREAM_HI, P.LEAF_BASE, P.INDO_YEL, P.INDO_BLUE],
  ];
  for (let row = 0; row < 3; row++) {
    const sy = 75 + row * 8;
    c.rect(23, sy + 3, 36, 2, P.CREAM_SHAD);
    for (let item = 0; item < 5; item++) {
      c.rect(25 + item * 7, sy, 5, 3, rows[row][item]);
      c.hline(25 + item * 7, sy, 4, P.WHITE_SPEC);
    }
  }
  for (let i = 0; i < 13; i++) c.px(24 + i, 80 - i, P.GLASS_SPEC);

  // Right Storefront Window (Chiller + Red/Yellow Discount Promo Poster!)
  c.bevelBox(98, 65, 42, 34, P.INDO_RED_DK, P.INDO_RED_HI, P.GLASS_DARK, P.SLATE_DEEP);
  c.rect(100, 67, 38, 30, P.GLASS_MID);
  c.rect(100, 67, 38, 4, '#8ba9b8');
  c.bevelBox(102, 69, 18, 25, P.WHITE_DEEP, P.WHITE_SPEC, P.WHITE_BASE, P.WHITE_SHAD);
  c.rect(104, 71, 14, 4, P.GALON_HI);
  c.rect(104, 77, 14, 4, P.INDO_RED);
  c.rect(104, 83, 14, 4, P.LEAF_HI);
  // Promo poster taped to glass
  c.bevelBox(123, 71, 13, 20, P.INDO_RED_DK, P.INDO_YEL_HI, P.INDO_YEL, P.INDO_YEL_DK);
  c.rect(125, 73, 9, 5, P.INDO_RED);
  c.hline(126, 81, 7, P.INDO_BLUE_DK);
  c.hline(126, 84, 5, P.INDO_RED_DK);
  for (let i = 0; i < 11; i++) c.px(102 + i, 79 - i, P.GLASS_SPEC);

  // Center Red-Framed Sliding Automatic Doors + Blue Welcome Mat
  c.bevelBox(66, 63, 28, 53, P.INDO_RED_DK, P.INDO_RED_HI, P.INDO_RED, P.INDO_RED_DK);
  c.rect(69, 66, 10, 47, P.GLASS_MID);
  c.rect(81, 66, 10, 47, P.GLASS_MID);
  c.rect(79, 66, 2, 47, P.INDO_RED_DK);
  c.rect(77, 86, 1, 7, P.WHITE_SPEC);
  c.rect(82, 86, 1, 7, P.WHITE_SPEC);
  for (let i = 0; i < 9; i++) {
    c.px(70 + i, 74 - i, P.GLASS_SPEC);
    c.px(82 + i, 74 - i, P.GLASS_SPEC);
  }
  c.bevelBox(60, 115, 40, 8, P.STONE_DEEP, P.STONE_SPEC, P.STONE_HI, P.STONE_DARK);
  c.rect(67, 117, 26, 4, P.INDO_BLUE_DK);
  c.hline(68, 117, 24, P.INDO_BLUE);

  // Promo A-Frame Standee on Left + Potted Bush + Roadside Alfamart Sign on Right!
  c.bevelBox(10, 99, 13, 19, P.INDO_RED_DK, P.INDO_YEL_HI, P.INDO_YEL, P.INDO_YEL_DK);
  c.rect(12, 101, 9, 5, P.INDO_RED);
  c.hline(13, 109, 7, P.INDO_BLUE);
  c.hline(13, 112, 5, P.INDO_RED_DK);
  drawPottedPlant(c, 58, 117, 'flower');
  drawPottedPlant(c, 102, 117, 'flower');

  // Roadside Alfamart Illuminated Pole Sign on Front Right
  c.rect(145, 88, 5, 34, P.SLATE_DEEP);
  c.vline(146, 89, 32, P.STONE_SPEC);
  c.vline(147, 89, 32, P.STONE_BASE);
  c.bevelBox(136, 68, 22, 22, P.INDO_RED_DK, P.INDO_RED_HI, P.INDO_RED, P.INDO_RED_DK);
  c.rect(138, 70, 18, 10, P.INDO_RED);
  c.rect(140, 73, 14, 4, P.WHITE_SPEC);
  c.rect(138, 80, 18, 3, P.INDO_YEL);
  c.rect(138, 83, 18, 5, P.INDO_BLUE);

  c.selectiveOutline(P.OUT);
  c.withGroundShadow(10, 115, 138, 9, 6).savePNG('sprites/bangunan/alfamart.png');
}

// ============================================================================
// 3. WARUNG BU SITI / WARUNG KELONTONG DESA (144x128 @ 2x = 288x256 px)
// ============================================================================
function buildWarung() {
  const c = new PixelCanvas(144, 128);

  // Cream upper stucco + woven bamboo gedek lower wall + timber posts!
  drawPlasterWall(c, 12, 46, 120, 68, {
    hi: P.CREAM_SPEC, base: P.CREAM_BASE, shad: P.CREAM_SHAD, deep: P.CREAM_DEEP,
  }, { plinthH: 6, eaveShadowH: 7, seed: 31 });
  drawBambooGedek(c, 16, 84, 112, 24);

  // Sturdy Timber Framing Pillars
  for (const px of [12, 86, 126]) {
    c.bevelBox(px, 46, 6, 68, P.WOOD_DEEP, P.WOOD_HI, P.WOOD_BASE, P.WOOD_DARK);
  }

  // Open Serving Window Counter Interior (Cozy Dim Warm Interior + Shelves!)
  c.bevelBox(21, 61, 62, 30, P.WOOD_DEEP, P.WOOD_MID, P.INTERIOR, P.INTERIOR_DEEP);
  // Inner shelf with colorful goods
  c.hline(23, 73, 58, P.WOOD_DARK);
  c.rect(26, 69, 4, 4, P.INDO_RED);
  c.rect(32, 68, 5, 5, P.INDO_BLUE);
  c.rect(39, 69, 4, 4, P.INDO_YEL);
  c.rect(68, 68, 6, 5, P.LEAF_BASE);
  // Warm hanging bulb inside counter
  drawHangingLamp(c, 52, 62, 2);

  // Hanging Golden Banana Bunch (Pisang!) on left of counter
  c.ellipse(27, 74, 3.8, 5.2, P.INDO_YEL_DK);
  c.ellipse(26.5, 73.5, 3.0, 4.2, P.INDO_YEL);
  c.px(25, 72, P.INDO_YEL_HI);
  c.px(27, 71, P.LEAF_DARK);

  // Hanging Snack Sachets (Rentengan Jajanan)
  const snacks = [P.INDO_RED, P.INDO_YEL, P.LEAF_HI, P.INDO_BLUE_HI, P.FLOWER_PINK];
  for (let i = 0; i < 5; i++) {
    const sx = 35 + i * 8;
    c.rect(sx, 67, 5, 6, snacks[i]);
    c.hline(sx + 1, 68, 3, P.WHITE_SPEC);
    c.px(sx + 2, 72, P.WOOD_DEEP);
  }

  // Thick Wooden Countertop + Iconic Indonesian Toples Kerupuk Jars!
  c.bevelBox(19, 86, 66, 7, P.WOOD_DEEP, P.WOOD_SPEC, P.WOOD_HI, P.WOOD_MID);
  const jars = [
    [35, P.INDO_RED],
    [47, P.INDO_BLUE],
    [59, P.INDO_YEL],
    [71, P.LEAF_BASE],
  ];
  for (const [jx, lidCol] of jars) {
    c.bevelBox(jx, 78, 9, 9, P.STONE_DARK, P.WHITE_SPEC, '#f5efe0', P.STONE_BASE);
    // Kerupuk shapes visible inside glass jar!
    c.rect(jx + 2, 81, 5, 4, P.CREAM_HI);
    c.px(jx + 3, 82, P.CREAM_SHAD);
    c.px(jx + 5, 83, P.CREAM_SHAD);
    // Colorful round jar lid
    c.rect(jx + 1, 76, 7, 2, lidCol);
    c.hline(jx + 2, 76, 5, P.WHITE_SPEC);
  }

  // Draped Green-Cream Scalloped Cloth Awning over Counter!
  drawScallopedAwning(c, 18, 59, 68, 9, P.LEAF_BASE, P.LEAF_DARK, P.CREAM_SPEC, P.CREAM_SHAD, 7);

  // Right Rustic Wooden Door with Small Screen Window
  drawVillageDoor(c, 95, 67, 26, 46, {
    leaf: P.WOOD_BASE, leafHi: P.WOOD_HI, leafDk: P.WOOD_DARK,
    boven: true, step: true, matCol: P.BAMB_MID,
  });

  // Curved Overhanging Terracotta Genteng Roof (drawn AFTER upper walls for crisp overhang!)
  drawCurvedTileRoof(c, 72, 4, 114, 138, 44, 'terracotta', { curve: 0.28, seed: 33, moss: true, finials: true });

  // Charming Hanging Wooden Signboard "WARUNG" tucked cleanly under roof eaves!
  c.bevelBox(25, 41, 58, 17, P.WOOD_DEEP, P.LEAF_HI, '#355938', P.LEAF_DEEP);
  c.frame(27, 43, 54, 13, P.INDO_YEL_DK);
  drawText5x7(c, 'WARUNG', 54, 46, P.INDO_YEL_HI, '#203822', 1);

  // Authentic Indonesian Warung Roadside Details: Galon Air Biru + Tabung Gas Melon 3kg + Front Bench!
  // Blue Water Gallon (Galon Aqua) on far left
  c.bevelBox(4, 98, 10, 15, P.INDO_BLUE_DK, P.GALON_HI, P.GALON_BLUE, P.INDO_BLUE);
  c.rect(7, 95, 4, 3, P.INDO_BLUE_HI);
  c.hline(5, 104, 8, P.WHITE_SPEC);
  // Green LPG 3kg Gas Cylinder (Tabung Melon) with flat foot ring & top collar ring!
  c.rect(130, 112, 9, 2, P.GAS_GREEN_DK); // bottom foot ring
  c.ellipse(134.5, 106, 5.0, 6.2, P.GAS_GREEN_DK);
  c.ellipse(134.0, 105.5, 4.2, 5.4, P.GAS_GREEN);
  c.vline(132, 102, 7, P.LEAF_HI);
  c.hline(130, 106, 9, P.INDO_RED);
  c.bevelBox(131, 97, 7, 4, P.GAS_GREEN_DK, P.LEAF_HI, P.GAS_GREEN, P.GAS_GREEN_DK);
  c.rect(133, 98, 3, 2, P.SLATE_DARK); // handle cutout

  // Cozy Front Wooden Bench + Hanging Bougainvillea Corner Cluster!
  drawFrontBench(c, 22, 110, 56);
  drawClimbingVine(c, 129, 49, 28, -1, true);

  c.selectiveOutline(P.OUT);
  c.withGroundShadow(8, 113, 128, 10, 5).savePNG('sprites/bangunan/warung.png');
}

// ============================================================================
// 4. WARUNG KOPI / WARKOP (144x128 @ 2x = 288x256 px)
// ============================================================================
function buildWarkop() {
  const c = new PixelCanvas(144, 128);

  // Rustic Horizontal Timber Plank Walls (Rich Textured Wood!)
  c.rect(12, 46, 120, 68, P.WOOD_BASE);
  for (let py = 46; py < 114; py += 6) {
    const rowJitter = hash2(1, py, 44);
    const col = rowJitter > 0.6 ? P.WOOD_HI : (rowJitter < 0.3 ? P.WOOD_MID : P.WOOD_BASE);
    c.rect(13, py, 118, 5, col);
    c.hline(13, py, 118, P.WOOD_HI);
    c.hline(13, py + 5, 118, P.WOOD_DARK);
    // Subtle wood plank end joints
    const jointX = 24 + ((py * 7) % 90);
    c.vline(jointX, py, 5, P.WOOD_DARK);
  }
  c.shadeRect(12, 46, 120, 7, P.SHADOW_EAVE);
  for (const px of [12, 92, 126]) {
    c.bevelBox(px, 46, 6, 68, P.WOOD_DEEP, P.WOOD_MID, P.WOOD_DARK, P.WOOD_DEEP);
  }

  // Cozy Open Coffee Serving Window + Warm Hanging Lamp!
  c.bevelBox(21, 61, 68, 30, P.WOOD_DEEP, P.WOOD_MID, P.INTERIOR, P.INTERIOR_DEEP);
  drawHangingLamp(c, 55, 62, 2);

  // Vibrant Hanging Coffee Sachets (Rentengan Kopi Kapal Api / Indocafe!)
  const sachets = [P.INDO_RED, P.INDO_YEL, P.WOOD_HI, P.LEAF_HI, P.INDO_RED, P.INDO_BLUE_HI, P.CREAM_SPEC];
  for (let i = 0; i < 7; i++) {
    const sx = 24 + i * 9;
    c.rect(sx, 67, 6, 7, sachets[i]);
    c.rect(sx + 1, 68, 4, 2, P.WHITE_SPEC);
    c.px(sx + 2, 72, P.WOOD_DEEP);
  }

  // Countertop with Steaming Silver Thermos, Coffee Glasses & Glass Etalase Gorengan!
  c.bevelBox(19, 86, 72, 7, P.WOOD_DEEP, P.WOOD_SPEC, P.WOOD_HI, P.WOOD_MID);
  // Silver Hot Water Thermos + Steam Wisps
  c.bevelBox(25, 76, 8, 11, P.SLATE_DARK, P.WHITE_SPEC, P.STONE_HI, P.STONE_DARK);
  c.rect(26, 74, 6, 2, P.INDO_RED);
  c.px(28, 71, '#ffffffaa'); c.px(30, 69, '#ffffff88'); c.px(28, 67, '#ffffff55');
  // Coffee Mugs
  c.rect(39, 82, 5, 5, P.WHITE_SPEC); c.rect(40, 82, 3, 2, P.WOOD_DEEP);
  c.rect(48, 82, 5, 5, P.INDO_YEL_HI); c.rect(49, 82, 3, 2, P.WOOD_DEEP);
  // Glass Display Case of Crispy Gorengan (Bakwan / Pisang Goreng!)
  c.bevelBox(59, 75, 25, 12, P.SLATE_DARK, P.GLASS_SPEC, P.GLASS_MID, P.GLASS_DARK);
  c.ellipse(65, 83, 3.2, 2.2, P.THATCH_BASE);
  c.ellipse(71, 83, 3.2, 2.2, P.TERR_HI);
  c.ellipse(78, 83, 3.2, 2.2, P.THATCH_HI);
  c.hline(61, 77, 10, P.GLASS_SPEC);

  // Draped Blue-White Striped Tarpaulin Awning
  drawScallopedAwning(c, 18, 59, 74, 9, P.INDO_BLUE_HI, P.INDO_BLUE_DK, P.WHITE_SPEC, P.WHITE_SHAD, 7);

  // Right Rustic Bamboo-Panel Entrance Door
  drawVillageDoor(c, 99, 67, 24, 46, {
    leaf: P.BAMB_BASE, leafHi: P.BAMB_HI, leafDk: P.BAMB_MID,
    boven: false, step: true, matCol: P.WOOD_DARK,
  });

  // Curved Slate-Charcoal Shingled Roof
  drawCurvedTileRoof(c, 72, 4, 114, 138, 44, 'slate', { curve: 0.28, seed: 45, moss: true, finials: true });

  // Warm Blue & Yellow Signboard "WARKOP"
  c.bevelBox(25, 40, 62, 17, P.INDO_BLUE_DK, P.INDO_BLUE_HI, P.INDO_BLUE, P.INDO_BLUE_DK);
  c.frame(27, 42, 58, 13, P.INDO_YEL);
  drawText5x7(c, 'WARKOP', 56, 45, P.INDO_YEL_HI, P.INDO_BLUE_DK, 1);

  // Front Long Wooden Warkop Bench + Plastic Blue Stool + Chalkboard Menu on Left!
  drawFrontBench(c, 22, 110, 56);
  // Classic Indonesian Blue Plastic Stool (Bangku Bakso)
  c.bevelBox(83, 112, 10, 4, P.INDO_BLUE_DK, P.INDO_BLUE_HI, P.INDO_BLUE, P.INDO_BLUE_DK);
  c.vline(84, 116, 6, P.INDO_BLUE_DK);
  c.vline(91, 116, 6, P.INDO_BLUE_DK);
  // Small Wooden Menu Chalkboard
  c.bevelBox(4, 98, 12, 16, P.WOOD_DEEP, P.WOOD_HI, P.SLATE_DEEP, P.WOOD_DARK);
  c.hline(6, 101, 8, P.INDO_YEL_HI);
  c.hline(6, 105, 6, P.WHITE_SPEC);
  c.hline(6, 108, 7, P.WHITE_SHAD);
  drawPottedPlant(c, 135, 114, 'bush');

  c.selectiveOutline(P.OUT);
  c.withGroundShadow(8, 113, 128, 10, 5).savePNG('sprites/bangunan/warung_kopi.png');
}

// ============================================================================
// 5. WARUNG BAKSO / MIE AYAM (152x128 @ 2x = 304x256 px)
// ============================================================================
function buildWarungBakso() {
  const c = new PixelCanvas(152, 128);

  // Warm Cream Plaster Walls with Festive Terracotta Wainscoting!
  drawPlasterWall(c, 12, 46, 128, 68, {
    hi: P.CREAM_SPEC, base: P.CREAM_HI, shad: P.CREAM_SHAD, deep: P.CREAM_DEEP,
  }, { plinthH: 5, wainscotH: 14, wainscotCol: P.TERR_MID, wainscotHi: P.TERR_HI, eaveShadowH: 7, seed: 51 });
  for (const px of [12, 134]) {
    c.bevelBox(px, 46, 6, 68, P.WOOD_DEEP, P.WOOD_HI, P.WOOD_BASE, P.WOOD_DARK);
  }

  // Open Cozy Dining Hall on Right (Warm Glowing Interior + Table + Bowls + Tissue Box!)
  c.bevelBox(84, 65, 46, 47, P.WOOD_DEEP, P.WOOD_MID, P.INTERIOR, P.INTERIOR_DEEP);
  drawHangingLamp(c, 107, 66, 2);
  // Dining Table Inside
  c.bevelBox(89, 89, 36, 12, P.WOOD_DEEP, P.WOOD_SPEC, P.WOOD_HI, P.WOOD_DARK);
  // Two Steaming Bakso Bowls + Red Sauce Bottle + Tissue Box
  for (const bx of [94, 112]) {
    c.rect(bx, 85, 8, 4, P.WHITE_SPEC);
    c.hline(bx + 1, 87, 6, P.INDO_RED); // mangkok ayam jago stripe!
    c.px(bx + 3, 82, '#ffffff99');
  }
  c.rect(105, 84, 3, 5, P.INDO_RED); // botol saos
  c.rect(109, 85, 2, 4, P.WOOD_DEEP); // kecap manis

  // Iconic Indonesian Wooden & Blue-Panel Gerobak Bakso (Meatball Cart!) on Front Left!
  c.bevelBox(20, 69, 58, 46, P.WOOD_DEEP, P.WOOD_SPEC, P.WOOD_BASE, P.WOOD_DARK);
  // Glass Display Showcase (Etalase Bakso & Mie Kuning!)
  c.bevelBox(23, 74, 31, 21, P.WOOD_DEEP, P.GLASS_SPEC, P.GLASS_MID, P.GLASS_DARK);
  // Stacked bowls, bright yellow noodles, meatballs & sauce bottles inside glass
  c.rect(25, 89, 10, 4, P.WHITE_SPEC); c.hline(26, 91, 8, P.INDO_RED);
  c.rect(26, 85, 8, 4, P.WHITE_BASE);
  c.ellipse(42, 90, 5.5, 3.2, P.INDO_YEL_HI); // mie kuning
  c.ellipse(49, 91, 2.2, 2.2, P.STONE_BASE); c.ellipse(46, 92, 2.0, 2.0, P.STONE_HI); // bakso!
  c.rect(27, 79, 3, 5, P.INDO_RED); // saos sambal
  c.rect(31, 79, 3, 5, P.LEAF_HI);  // sambal ijo
  for (let i = 0; i < 8; i++) c.px(25 + i, 83 - i, P.GLASS_SPEC);

  // Gleaming Stainless Steel Soup Cauldron (Dandang Bakso) + Ladle
  c.bevelBox(57, 78, 17, 17, P.SLATE_DEEP, P.WHITE_SPEC, P.STONE_HI, P.STONE_DARK);
  c.hline(58, 80, 15, P.WHITE_SPEC);
  c.rect(69, 73, 2, 6, P.STONE_BASE); // gagang centong kuah

  // Classic Blue Painted Lower Gerobak Panel with "BAKSO" Stripe Accent
  c.bevelBox(23, 98, 52, 13, P.INDO_BLUE_DK, P.INDO_BLUE_HI, P.INDO_BLUE, P.INDO_BLUE_DK);
  c.hline(25, 102, 48, P.INDO_YEL_HI);
  c.hline(25, 106, 48, P.WHITE_SPEC);

  // Festive Red-Yellow Draped Scalloped Awning Across Storefront!
  drawScallopedAwning(c, 18, 58, 116, 9, P.INDO_RED, P.INDO_RED_DK, P.INDO_YEL_HI, P.INDO_YEL_DK, 8);

  // Soft Organic Steam Wisps Rising Gently From Hot Bakso Cauldron (drawn cleanly over awning edge!)
  for (const [sx, sy, rx, ry] of [[63, 74, 2.2, 1.4], [65, 70, 2.0, 1.4], [62, 66, 1.8, 1.3], [65, 62, 1.5, 1.1]]) {
    c.ellipse(sx, sy, rx, ry, '#ffffffb0');
  }

  // Curved Terracotta Genteng Roof
  drawCurvedTileRoof(c, 76, 4, 120, 146, 43, 'terracotta', { curve: 0.28, seed: 55, moss: false, finials: true });

  // Iconic Cheerful Yellow & Red Cloth Warung Banner "BAKSO"
  c.bevelBox(34, 38, 68, 18, P.INDO_RED_DK, P.INDO_YEL_HI, P.INDO_YEL, P.INDO_YEL_DK);
  c.frame(36, 40, 64, 14, P.INDO_RED);
  drawText5x7(c, 'BAKSO', 68, 43, P.INDO_RED, '#c99312', 2);

  // Front Dining Bench + Stool
  drawFrontBench(c, 84, 110, 44);
  drawPottedPlant(c, 10, 114, 'flower');

  c.selectiveOutline(P.OUT);
  c.withGroundShadow(10, 113, 132, 10, 6).savePNG('sprites/bangunan/warung_bakso.png');
}

// ============================================================================
// 6. POS RONDA / GARDU SISKAMLING (112x120 @ 2x = 224x240 px)
// ============================================================================
function buildPosRonda() {
  const c = new PixelCanvas(112, 120);

  // Concrete Footing Piers (Umpak) + Raised Timber Platform Deck + Wooden Entry Steps
  c.bevelBox(15, 101, 13, 13, P.STONE_DEEP, P.STONE_SPEC, P.STONE_BASE, P.STONE_DARK);
  c.bevelBox(84, 101, 13, 13, P.STONE_DEEP, P.STONE_SPEC, P.STONE_BASE, P.STONE_DARK);
  c.bevelBox(14, 88, 84, 15, P.WOOD_DEEP, P.WOOD_SPEC, P.WOOD_BASE, P.WOOD_DARK);
  c.hline(16, 94, 80, P.WOOD_DARK);
  c.hline(16, 98, 80, P.WOOD_MID);
  // Central Wooden Entry Steps
  c.bevelBox(43, 98, 26, 16, P.WOOD_DEEP, P.WOOD_SPEC, P.WOOD_HI, P.WOOD_DARK);
  c.hline(45, 103, 22, P.WOOD_DEEP);
  c.hline(45, 108, 22, P.WOOD_DEEP);

  // Cozy Shaded Interior Back Wall + Bamboo Bale-Bale Sitting Deck + Woven Tikar Mat!
  c.bevelBox(20, 48, 72, 41, P.WOOD_DEEP, P.WOOD_DARK, '#3d251a', P.INTERIOR_DEEP);
  // Bamboo slatted back wall accent
  for (let bx = 24; bx < 88; bx += 5) c.vline(bx, 50, 36, '#4f3122');

  // White "JADWAL RONDA" Board Pinned on Back Wall!
  c.bevelBox(39, 55, 32, 18, P.WOOD_DEEP, P.WHITE_SPEC, P.WHITE_BASE, P.WHITE_SHAD);
  c.rect(42, 58, 26, 3, P.INDO_RED);
  c.hline(42, 63, 20, P.SLATE_DARK);
  c.hline(42, 66, 24, P.SLATE_MID);
  c.hline(42, 69, 17, P.SLATE_MID);

  // Raised Bamboo Bale Bench + Green Woven Tikar + Thermos/Mug Inside!
  c.bevelBox(23, 78, 66, 11, P.BAMB_DEEP, P.BAMB_SPEC, P.BAMB_BASE, P.BAMB_DARK);
  c.rect(34, 79, 44, 5, P.LEAF_BASE); // tikar anyam hijau!
  c.hline(35, 81, 42, P.LEAF_HI);
  c.rect(71, 73, 5, 6, P.STONE_SPEC); c.rect(72, 72, 3, 1, P.INDO_RED); // termos ronda
  c.rect(65, 76, 4, 3, P.WHITE_SPEC); // gelas kopi ronda

  // Front Carved Timber Pillars & Woven Bamboo Railings on Left & Right
  for (const px of [15, 89]) {
    c.bevelBox(px, 44, 8, 48, P.WOOD_DEEP, P.WOOD_HI, P.WOOD_BASE, P.WOOD_DARK);
  }
  drawBambooGedek(c, 23, 77, 20, 13);
  drawBambooGedek(c, 69, 77, 20, 13);

  // Warm Glowing Hanging Lantern Inside Left Corner!
  drawHangingLamp(c, 29, 48, 5);

  // Iconic Bamboo Kentongan + Wooden Striker Hanging on Right Pillar!
  c.hline(95, 58, 7, P.WOOD_MID); // hanging bracket
  c.bevelBox(97, 59, 9, 20, P.BAMB_DEEP, P.BAMB_SPEC, P.BAMB_HI, P.BAMB_MID);
  c.rect(100, 64, 3, 10, P.WOOD_DEEP); // vertical resonant slit of kentongan!
  c.line(95, 75, 106, 81, P.WOOD_HI); // pemukul kentongan

  // Graceful Limasan Curved Terracotta Genteng Roof with Finials!
  drawCurvedTileRoof(c, 56, 6, 64, 106, 42, 'terracotta', { curve: 0.34, seed: 66, moss: true, finials: true });

  // Fluttering Mini Red-White Indonesian Flag (Bendera Merah Putih) proudly mounted at left corner!
  c.line(15, 76, 8, 49, P.BAMB_DARK);
  c.line(14, 76, 7, 49, P.BAMB_HI);
  for (let fx = 0; fx < 12; fx++) {
    const wave = Math.round(Math.sin(fx * 0.55) * 1.1);
    c.rect(8 + fx, 50 + wave, 1, 4, P.INDO_RED);
    c.rect(8 + fx, 54 + wave, 1, 4, P.WHITE_SPEC);
  }

  // Warm Carved Wooden Plaque "POS RONDA"
  c.bevelBox(18, 37, 76, 16, P.WOOD_DEEP, P.WOOD_HI, P.WOOD_DARK, P.WOOD_DEEP);
  c.frame(20, 39, 72, 12, P.BAMB_MID);
  drawText5x7(c, 'POS RONDA', 56, 42, P.INDO_YEL_HI, P.WOOD_DEEP, 1);

  c.selectiveOutline(P.OUT);
  c.withGroundShadow(13, 107, 86, 9, 5).savePNG('sprites/bangunan/pos_ronda.png');
}

// ============================================================================
// 7. SAUNG SAWAH / GAZEBO BAMBU (112x112 @ 2x = 224x224 px)
// ============================================================================
function buildSaungSawah() {
  const c = new PixelCanvas(112, 112);

  // Stilted Knotted Bamboo Legs (Tiang Panggung Bambu)
  for (const lx of [18, 86]) {
    c.bevelBox(lx, 86, 8, 19, P.BAMB_DEEP, P.BAMB_HI, P.BAMB_MID, P.BAMB_DARK);
    c.hline(lx + 1, 93, 6, P.BAMB_DEEP); // ruas bambu
    c.hline(lx + 1, 100, 6, P.BAMB_DEEP);
  }
  // Bamboo Step Ladder in center
  c.bevelBox(46, 90, 20, 15, P.BAMB_DEEP, P.BAMB_HI, P.BAMB_BASE, P.BAMB_DARK);
  c.hline(48, 95, 16, P.BAMB_DEEP);
  c.hline(48, 100, 16, P.BAMB_DEEP);

  // Shaded Cozy Open Interior + Back Bamboo Rail
  c.rect(20, 44, 72, 36, '#382216');
  // Bamboo lattice backrest visible inside
  for (let rx = 24; rx < 88; rx += 6) c.vline(rx, 62, 18, P.BAMB_DARK);
  c.hline(22, 62, 68, P.BAMB_MID);
  c.hline(22, 68, 68, P.BAMB_MID);

  // Cozy Rolled Bamboo Tikar Mat + Farmer's Clay Teko Jug Resting Inside Saung!
  c.rect(28, 71, 56, 7, P.BAMB_HI);
  c.hline(28, 73, 56, P.LEAF_BASE);
  c.hline(28, 75, 56, P.BAMB_BASE);
  // Clay Tea Jug (Kendi Tanah Liat) on mat
  c.ellipse(73, 68, 3.5, 4.0, P.TERR_MID);
  c.ellipse(72.5, 67, 2.0, 2.2, P.TERR_HI);
  c.rect(72, 63, 2, 2, P.TERR_DARK);

  // Raised Slatted Bamboo Floor Deck (Lantai Bambu)
  c.bevelBox(15, 76, 82, 13, P.BAMB_DEEP, P.BAMB_SPEC, P.BAMB_BASE, P.BAMB_DARK);
  for (let sx = 21; sx < 94; sx += 7) {
    c.vline(sx, 77, 11, P.BAMB_DARK);
    c.vline(sx + 1, 77, 11, P.BAMB_HI);
  }

  // Tall Knotted Bamboo Corner Pillars with Dark Ijuk Rope Lashings!
  for (const px of [19, 86]) {
    c.bevelBox(px, 40, 7, 42, P.BAMB_DEEP, P.BAMB_SPEC, P.BAMB_HI, P.BAMB_MID);
    for (let ny = 48; ny < 78; ny += 10) {
      c.hline(px + 1, ny, 5, P.BAMB_DARK);
      c.hline(px + 1, ny + 1, 5, P.BAMB_SPEC);
    }
    // Crossed black ijuk palm-fiber rope lashings at top & bottom joints!
    c.rect(px - 1, 43, 9, 3, P.WOOD_DEEP);
    c.rect(px - 1, 75, 9, 3, P.WOOD_DEEP);
  }

  // Shaggy Golden Thatched Rumbia Roof (Super Organic Feathered Eaves!)
  drawThatchRoof(c, 56, 4, 62, 106, 43, 77);

  // Lush Paddy Grass Tufts Around Stilts
  for (const [gx, gy] of [[15, 104], [93, 104]]) {
    c.line(gx, gy, gx - 3, gy - 5, P.LEAF_BASE);
    c.line(gx, gy, gx, gy - 6, P.LEAF_HI);
    c.line(gx, gy, gx + 3, gy - 4, P.LEAF_DARK);
  }

  c.selectiveOutline(P.OUT);
  c.withGroundShadow(14, 99, 84, 9, 5).savePNG('sprites/bangunan/saung_sawah.png');
}

// ============================================================================
// 8. RUMAH WARGA DESA KLASIK (144x136 @ 2x = 288x272 px)
//    Cozy Half-Timbered Plaster Village House Inspired by Reference + Nusantara Heritage!
// ============================================================================
function buildRumahDesa() {
  const c = new PixelCanvas(144, 136);

  // Warm Cream Plaster Walls + Cobblestone Foundation Plinth + Eaves Shadow
  drawPlasterWall(c, 14, 56, 116, 68, {
    hi: P.CREAM_SPEC, base: P.CREAM_BASE, shad: P.CREAM_SHAD, deep: P.CREAM_DEEP,
  }, { plinthH: 12, eaveShadowH: 8, seed: 81 });

  // Warm Half-Timber Beams (Kusen & Tiang Kayu)
  c.bevelBox(14, 56, 6, 68, P.WOOD_DEEP, P.WOOD_HI, P.WOOD_BASE, P.WOOD_DARK);
  c.bevelBox(124, 56, 6, 68, P.WOOD_DEEP, P.WOOD_HI, P.WOOD_BASE, P.WOOD_DARK);
  c.bevelBox(68, 56, 5, 24, P.WOOD_DEEP, P.WOOD_HI, P.WOOD_BASE, P.WOOD_DARK);
  c.hline(20, 79, 104, P.WOOD_DARK);
  c.hline(20, 80, 104, P.WOOD_HI);

  // Charming Red Teakwood Front Door with Boven Vent, Porch Lamp & Stone Steps!
  drawVillageDoor(c, 30, 76, 28, 48, {
    leaf: P.INDO_RED, leafHi: P.INDO_RED_HI, leafDk: P.INDO_RED_DK,
    boven: true, step: true, matCol: P.BAMB_MID,
  });
  drawHangingLamp(c, 44, 62, 3);

  // Twin Shuttered Indonesian Windows (Jendela Krepyak) with Warm Interior Glow & Flower Box!
  drawVillageWindow(c, 78, 76, 18, 22, { shutters: true, warm: true, curtains: true, flowerBox: true });
  drawVillageWindow(c, 104, 76, 16, 22, { shutters: false, warm: true, curtains: true, flowerBox: true });

  // Curved Overhanging Terracotta Genteng Roof + Rustic Stone Chimney with Gentle Smoke!
  drawCurvedTileRoof(c, 72, 8, 106, 138, 52, 'terracotta', { curve: 0.30, seed: 82, moss: true, finials: true });
  // Brick/Stone Chimney
  c.bevelBox(102, 4, 15, 21, P.STONE_DEEP, P.STONE_SPEC, P.STONE_BASE, P.STONE_DARK);
  c.bevelBox(100, 2, 19, 5, P.STONE_DEEP, P.STONE_SPEC, P.STONE_HI, P.STONE_DARK);
  // Subtle cozy chimney smoke puffs
  c.ellipse(110, 1, 3.0, 1.5, '#ffffff88');

  // Organic Potted Bougainvillea & Hanging Ivy Cluster Softening Edges!
  drawPottedPlant(c, 22, 124, 'flower');
  drawClimbingVine(c, 127, 58, 40, -1, true);

  c.selectiveOutline(P.OUT);
  c.withGroundShadow(11, 122, 122, 10, 6).savePNG('sprites/bangunan/rumah_desa.png');
}

// ============================================================================
// 9. RUMAH ATAP BIRU (144x136 @ 2x = 288x272 px)
//    Bright Vibrant Cobalt-Blue Shingled Roof House (Matching Reference Charm!)
// ============================================================================
function buildRumahBiru() {
  const c = new PixelCanvas(144, 136);

  // Bright Warm Ivory Stucco Walls + Stone Base
  drawPlasterWall(c, 14, 56, 116, 68, {
    hi: P.CREAM_SPEC, base: P.CREAM_HI, shad: P.CREAM_SHAD, deep: P.CREAM_DEEP,
  }, { plinthH: 12, eaveShadowH: 8, seed: 91 });

  // Timber Corner Pilasters
  c.bevelBox(14, 56, 6, 68, P.WOOD_DEEP, P.WOOD_SPEC, P.WOOD_HI, P.WOOD_MID);
  c.bevelBox(124, 56, 6, 68, P.WOOD_DEEP, P.WOOD_SPEC, P.WOOD_HI, P.WOOD_MID);

  // Centered Carved Teakwood Front Door + Boven + Warm Porch Lantern + Stone Steps
  drawVillageDoor(c, 58, 75, 28, 49, {
    leaf: P.WOOD_BASE, leafHi: P.WOOD_HI, leafDk: P.WOOD_DARK,
    boven: true, step: true, matCol: P.BLUE_MID,
  });
  drawHangingLamp(c, 72, 62, 3);

  // Symmetrical Windows with Blue Wooden Shutters & Blooming Overflowing Flower Planters!
  drawVillageWindow(c, 28, 76, 20, 22, {
    shutters: true, shutterCol: P.BLUE_BASE, shutterHi: P.BLUE_HI, shutterDk: P.BLUE_DEEP,
    curtains: true, flowerBox: true,
  });
  drawVillageWindow(c, 96, 76, 20, 22, {
    shutters: true, shutterCol: P.BLUE_BASE, shutterHi: P.BLUE_HI, shutterDk: P.BLUE_DEEP,
    curtains: true, flowerBox: true,
  });

  // Vibrant Curved Cobalt-Blue Shingled Roof + White Carved Wooden Lisplang!
  drawCurvedTileRoof(c, 72, 7, 108, 138, 53, 'cobalt', {
    curve: 0.30, seed: 92, finials: true, lisplang: P.WHITE_SPEC,
  });

  // Potted Plants Flanking Entrance Porch
  drawPottedPlant(c, 51, 124, 'flower');
  drawPottedPlant(c, 93, 124, 'bush');

  c.selectiveOutline(P.OUT);
  c.withGroundShadow(11, 122, 122, 10, 6).savePNG('sprites/bangunan/rumah_biru.png');
}

// ============================================================================
// 10. RUMAH JOGLO JAWA (160x136 @ 2x = 320x272 px)
//     Majestic Two-Tier Sweeping Curved Javanese Joglo + Pendopo + Carved Gebyok!
// ============================================================================
function buildRumahJoglo() {
  const c = new PixelCanvas(160, 136);

  // Warm Cream Javanese Walls + Carved Stone Pendopo Veranda Plinth!
  drawPlasterWall(c, 12, 64, 136, 58, {
    hi: P.CREAM_SPEC, base: P.CREAM_BASE, shad: P.CREAM_SHAD, deep: P.CREAM_DEEP,
  }, { plinthH: 11, eaveShadowH: 9, seed: 101 });

  // Carved Javanese Wooden Wall Trim & Pendopo Veranda Background Shade
  c.shadeRect(14, 65, 132, 8, P.SHADOW_SOFT);

  // Grand Double Carved Teakwood Gebyok Front Door + Ornate Header + Broad Stone Steps!
  c.bevelBox(60, 71, 40, 8, P.WOOD_DEEP, P.BAMB_HI, P.WOOD_MID, P.WOOD_DARK); // carved lintel!
  for (let gx = 64; gx < 96; gx += 4) c.px(gx, 74, P.INDO_YEL_HI);
  drawVillageDoor(c, 62, 78, 36, 44, {
    leaf: P.WOOD_BASE, leafHi: P.WOOD_HI, leafDk: P.WOOD_DARK,
    double: true, boven: false, step: false,
  });
  // Broad Javanese Stone Pendopo Steps
  c.bevelBox(52, 121, 56, 9, P.STONE_DEEP, P.STONE_SPEC, P.STONE_HI, P.STONE_DARK);
  c.hline(54, 125, 52, P.STONE_DEEP);
  c.hline(54, 126, 52, P.STONE_SPEC);

  // Traditional Wooden Kisi-Kisi Lattice Windows on Both Wings
  for (const wx of [28, 114]) {
    c.bevelBox(wx, 78, 18, 24, P.WOOD_DEEP, P.WOOD_HI, P.WOOD_MID, P.WOOD_DARK);
    c.rect(wx + 2, 80, 14, 20, P.INTERIOR_DEEP);
    // Warm candlelight glow peeking subtly through wooden lattice
    c.rect(wx + 4, 83, 10, 14, '#4f3524');
    for (let lx = wx + 5; lx < wx + 15; lx += 3) c.vline(lx, 80, 20, P.WOOD_HI);
    c.hline(wx + 2, 89, 14, P.WOOD_MID);
    c.hline(wx + 2, 90, 14, P.WOOD_DEEP);
  }

  // 4 Grand Carved Teakwood Soko Guru Pillars with Stone Umpak Pedestals!
  for (const px of [15, 50, 103, 138]) {
    c.bevelBox(px, 64, 7, 52, P.WOOD_DEEP, P.WOOD_SPEC, P.WOOD_BASE, P.WOOD_DARK);
    // Decorative carved capital brackets at top of pillar
    c.rect(px - 2, 66, 11, 3, P.WOOD_MID);
    c.hline(px - 1, 66, 9, P.BAMB_HI);
    // Carved stone umpak pedestal at foot of pillar
    c.bevelBox(px - 1, 114, 9, 8, P.STONE_DEEP, P.STONE_SPEC, P.STONE_BASE, P.STONE_DARK);
  }

  // Warm Glowing Javanese Pendopo Hanging Lantern in Center!
  drawHangingLamp(c, 80, 65, 3);

  // Two-Tier Sweeping Iconic Joglo Roof!
  // Lower Wide Curved Penanggap Eaves
  drawCurvedTileRoof(c, 80, 35, 118, 152, 33, 'terracotta', { curve: 0.36, seed: 103, moss: true, finials: true });
  // Steep Sweeping Upper Brunjung Crown!
  drawCurvedTileRoof(c, 80, 5, 50, 92, 34, 'terracotta', { curve: 0.42, seed: 104, rafters: false, finials: true });
  // Ornate Javanese Center Roof Crown Finial (Mahkota Joglo)
  c.rect(77, 1, 6, 5, P.TERR_DARK);
  c.rect(78, 0, 4, 4, P.BAMB_SPEC);
  c.px(79, 2, P.TERR_HI);

  // Lush Tropical Potted Palms Framing the Pendopo!
  drawPottedPlant(c, 42, 123, 'palm');
  drawPottedPlant(c, 118, 123, 'palm');

  c.selectiveOutline(P.OUT);
  c.withGroundShadow(11, 121, 138, 10, 6).savePNG('sprites/bangunan/rumah_joglo.png');
}

// ============================================================================
// 11. RUMAH HIJAU KAMPUNG (144x136 @ 2x = 288x272 px)
//     Iconic Pastel Sage-Green Indonesian Village House + Slate Roof + Cozy Porch!
// ============================================================================
function buildRumahHijau() {
  const c = new PixelCanvas(144, 136);

  // Iconic Pastel Sage/Mint Green Village Plaster Wall + Cobblestone Base
  drawPlasterWall(c, 14, 56, 116, 68, {
    hi: P.SAGE_HI, base: P.SAGE_BASE, shad: P.SAGE_SHAD, deep: P.SAGE_DEEP,
  }, { plinthH: 12, eaveShadowH: 8, seed: 111 });

  // Clean White Concrete Corner Pilasters with Molded Caps
  for (const px of [14, 124]) {
    c.bevelBox(px, 56, 6, 68, P.WHITE_DEEP, P.WHITE_SPEC, P.WHITE_BASE, P.WHITE_SHAD);
    c.rect(px - 1, 57, 8, 3, P.WHITE_SPEC);
  }

  // Right Carved Teakwood Entrance Door in Crisp White Frame + Boven Vent + Porch Lamp!
  drawVillageDoor(c, 88, 72, 28, 52, {
    leaf: P.WOOD_BASE, leafHi: P.WOOD_HI, leafDk: P.WOOD_DARK,
    frame: P.WHITE_DEEP, frameHi: P.WHITE_SPEC,
    boven: true, knobLeft: true, step: true, matCol: P.TERR_MID,
  });
  drawHangingLamp(c, 102, 62, 3);

  // Wide Indonesian Double Window on Left with Crisp White Trim, Curtains & Planter!
  c.bevelBox(28, 74, 46, 26, P.WHITE_DEEP, P.WHITE_SPEC, P.WHITE_BASE, P.WHITE_SHAD);
  drawVillageWindow(c, 31, 77, 19, 20, { frame: P.WHITE_BASE, frameHi: P.WHITE_SPEC, frameDk: P.SLATE_DARK, curtains: true });
  drawVillageWindow(c, 52, 77, 19, 20, { frame: P.WHITE_BASE, frameHi: P.WHITE_SPEC, frameDk: P.SLATE_DARK, curtains: true });
  // Small white porch sill awning over the double window (topi-topi beton khas rumah Indonesia!)
  c.bevelBox(25, 69, 52, 5, P.SLATE_DARK, P.WHITE_SPEC, P.WHITE_BASE, P.WHITE_SHAD);
  c.shadeRect(26, 74, 50, 3, P.SHADOW_EAVE);

  // Curved Rich Slate-Charcoal Shingled Roof (Matching Center Reference House!)
  drawCurvedTileRoof(c, 72, 7, 108, 138, 53, 'slate', {
    curve: 0.30, seed: 112, moss: true, finials: true, lisplang: P.WHITE_SPEC,
  });

  // Lush Potted Monstera/Palm & Flowering Shrub on Front Left Porch!
  drawPottedPlant(c, 36, 124, 'palm');
  drawPottedPlant(c, 54, 124, 'flower');
  drawClimbingVine(c, 17, 58, 34, 1, true);

  c.selectiveOutline(P.OUT);
  c.withGroundShadow(11, 122, 122, 10, 6).savePNG('sprites/bangunan/rumah_hijau.png');
}

// ============================================================================
// Execute Generation of All 11 High-Detail Village Buildings
// ============================================================================
console.log('Generating High-Detail Organic Indonesian Village Buildings (@ 2x)...');
buildIndomaret();
buildAlfamart();
buildWarung();
buildWarkop();
buildWarungBakso();
buildPosRonda();
buildSaungSawah();
buildRumahDesa();
buildRumahBiru();
buildRumahJoglo();
buildRumahHijau();
console.log('Done! All 11 high-detail building sprites saved to sprites/bangunan/.');
