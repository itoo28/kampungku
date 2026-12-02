/**
 * Farming Assets (Crops, Wet Soil, Icons, Loadout UI) & Synthesized Cozy SFX Generator
 * Pure Node.js (zero external dependencies) -> strict 4x4 pixel art PNGs & 16-bit PCM WAVs
 *
 * Run: node tools/generate_farming_and_sfx.js
 */

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const SCALE = 4;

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
      this.data[idx] = r; this.data[idx + 1] = g; this.data[idx + 2] = b; this.data[idx + 3] = 255;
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

  rect(x, y, w, h, hex) {
    for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) this.px(x + dx, y + dy, hex);
  }

  rectOutline(x, y, w, h, borderHex, fillHex = null) {
    if (fillHex) this.rect(x + 1, y + 1, w - 2, h - 2, fillHex);
    for (let dx = 0; dx < w; dx++) { this.px(x + dx, y, borderHex); this.px(x + dx, y + h - 1, borderHex); }
    for (let dy = 0; dy < h; dy++) { this.px(x, y + dy, borderHex); this.px(x + w - 1, y + dy, borderHex); }
  }

  ellipse(cx, cy, rx, ry, hex) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const nx = (x - cx) / rx, ny = (y - cy) / ry;
        if (nx * nx + ny * ny <= 1.0) this.px(x, y, hex);
      }
    }
  }

  outline(hex = '#1c141d') {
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

const P = {
  OUT: '#1c141d',
  GREEN_DEEP: '#1f6b24',
  GREEN_DARK: '#329124',
  GREEN_BASE: '#49b82a',
  GREEN_LIGHT: '#72db3d',
  GREEN_HI: '#9ef257',

  GOLD_DARK: '#b57b1b',
  GOLD_BASE: '#e6ae2e',
  GOLD_HI: '#fae06b',
  WHITE: '#ffffff',

  RED_DARK: '#9e1919',
  RED_BASE: '#e32b24',
  RED_HI: '#ff6e59',

  WOOD_DEEP: '#472512',
  WOOD_DARK: '#70401e',
  WOOD_BASE: '#9e6030',
  WOOD_HI: '#cc8a4e',
  CREAM_HI: '#faf0d7',
  CREAM_BASE: '#e8d0a3',
  CREAM_SHAD: '#bfa071',

  IRON_HI: '#e3ebf2',
  IRON_BASE: '#a8b7c7',
  IRON_DARK: '#6b7a8c',

  WATER_DEEP: '#236fa8',
  WATER_BASE: '#48a4e0',
  WATER_HI: '#9ee0ff',

  WET_DEEP: '#29140a',
  WET_DARK: '#3d1e0f',
  WET_MID: '#542c16',
  WET_TOP: '#6e3c20',
};

// ============================================================================
// 1. WET TILLED SOIL (sprites/tanah_basah.png - 16x16 @ 4x = 64x64)
// ============================================================================
function generateWetSoil() {
  const c = new PixelCanvas(16, 16);
  c.rect(1, 1, 14, 14, P.WET_DARK);
  for (let row = 0; row < 3; row++) {
    const y0 = 2 + row * 4;
    c.rect(2, y0, 12, 1, P.WET_TOP);
    c.rect(2, y0 + 1, 12, 2, P.WET_MID);
    c.rect(2, y0 + 3, 12, 1, P.WET_DEEP);
  }
  // Subtle damp glistening sheen
  c.px(4, 3, '#7e5c45'); c.px(11, 7, '#7e5c45'); c.px(6, 11, '#7e5c45');
  c.px(5, 3, '#548eb3'); c.px(10, 11, '#548eb3');
  c.rect(1, 0, 14, 1, P.WET_DEEP);
  c.rect(1, 15, 14, 1, P.WET_DEEP);
  c.rect(0, 1, 1, 14, P.WET_DEEP);
  c.rect(15, 1, 1, 14, P.WET_DEEP);
  c.px(1, 1, P.WET_DEEP); c.px(14, 1, P.WET_DEEP);
  c.px(1, 14, P.WET_DEEP); c.px(14, 14, P.WET_DEEP);
  c.savePNG('sprites/tanah_basah.png');
}

// ============================================================================
// 2. INDONESIAN CROPS (16x22 logical @ 4x = 64x88 px, 4 stages each!)
// ============================================================================
function generateCrops() {
  // --- 2A. PADI (padi_0..3.png) ---
  {
    // Stage 0: Fresh seeds
    const c0 = new PixelCanvas(16, 22);
    for (const [x, y] of [[4, 16], [7, 18], [10, 16], [6, 14], [11, 18]]) {
      c0.px(x, y, P.GOLD_BASE);
      c0.px(x + 1, y, P.GOLD_HI);
    }
    c0.outline(P.OUT);
    c0.savePNG('sprites/tanaman/padi_0.png');

    // Stage 1: Tender green sprouts
    const c1 = new PixelCanvas(16, 22);
    for (const [bx, by] of [[5, 17], [9, 18], [11, 15]]) {
      c1.rect(bx, by - 3, 2, 4, P.GREEN_DARK);
      c1.px(bx - 1, by - 4, P.GREEN_LIGHT);
      c1.px(bx + 1, by - 5, P.GREEN_HI);
    }
    c1.outline(P.OUT);
    c1.savePNG('sprites/tanaman/padi_1.png');

    // Stage 2: Lush tall green rice clump
    const c2 = new PixelCanvas(16, 22);
    c2.rect(4, 15, 8, 4, P.GREEN_DEEP);
    for (const [bx, h] of [[4, 8], [6, 11], [8, 12], [10, 10], [12, 8]]) {
      c2.rect(bx, 18 - h, 2, h, P.GREEN_BASE);
      c2.px(bx, 18 - h, P.GREEN_LIGHT);
      c2.px(bx + (bx < 8 ? -1 : 1), 17 - h, P.GREEN_HI);
    }
    c2.outline(P.OUT);
    c2.savePNG('sprites/tanaman/padi_2.png');

    // Stage 3: Golden mature rice ready to harvest!
    const c3 = new PixelCanvas(16, 22);
    c3.rect(4, 15, 8, 4, P.GREEN_DEEP);
    for (const [bx, h] of [[4, 9], [6, 12], [8, 13], [10, 12], [12, 9]]) {
      c3.rect(bx, 18 - h, 2, h, P.GREEN_DARK);
      c3.px(bx, 18 - h + 2, P.GREEN_BASE);
    }
    // Heavy drooping golden grain panicles
    for (const [gx, gy, dx] of [[3, 8, -1], [6, 5, -1], [8, 4, 0], [10, 5, 1], [12, 8, 1]]) {
      c3.rect(gx, gy, 2, 3, P.GOLD_BASE);
      c3.px(gx, gy, P.GOLD_HI);
      c3.px(gx + dx, gy + 2, P.GOLD_HI);
      c3.px(gx + dx, gy + 3, P.GOLD_DARK);
    }
    c3.outline(P.OUT);
    c3.px(13, 3, P.WHITE); // subtle ripe glint
    c3.savePNG('sprites/tanaman/padi_3.png');
  }

  // --- 2B. CABAI MERAH (cabai_0..3.png) ---
  {
    const c0 = new PixelCanvas(16, 22);
    for (const [x, y] of [[5, 16], [8, 18], [10, 15], [7, 15]]) {
      c0.px(x, y, P.CREAM_HI);
      c0.px(x + 1, y, P.CREAM_SHAD);
    }
    c0.outline(P.OUT);
    c0.savePNG('sprites/tanaman/cabai_0.png');

    const c1 = new PixelCanvas(16, 22);
    c1.rect(7, 15, 2, 4, P.GREEN_DEEP);
    c1.rect(5, 13, 3, 2, P.GREEN_BASE);
    c1.rect(8, 13, 3, 2, P.GREEN_LIGHT);
    c1.px(6, 12, P.GREEN_HI);
    c1.outline(P.OUT);
    c1.savePNG('sprites/tanaman/cabai_1.png');

    const c2 = new PixelCanvas(16, 22);
    c2.rect(7, 15, 2, 4, P.WOOD_BASE);
    c2.ellipse(8, 12, 5, 4, P.GREEN_DARK);
    c2.ellipse(8, 10, 4, 3, P.GREEN_BASE);
    c2.ellipse(7, 9, 2, 2, P.GREEN_LIGHT);
    // Tiny white chili blossoms
    c2.px(5, 11, P.WHITE); c2.px(10, 9, P.WHITE); c2.px(9, 13, P.WHITE);
    c2.outline(P.OUT);
    c2.savePNG('sprites/tanaman/cabai_2.png');

    const c3 = new PixelCanvas(16, 22);
    c3.rect(7, 16, 2, 3, P.WOOD_DARK);
    c3.ellipse(8, 11, 6, 5, P.GREEN_DEEP);
    c3.ellipse(8, 10, 5, 4, P.GREEN_BASE);
    c3.ellipse(7, 8, 3, 2, P.GREEN_LIGHT);
    // Bright hanging red Indonesian chilies!
    for (const [rx, ry] of [[4, 11], [7, 12], [11, 10], [9, 8]]) {
      c3.rect(rx, ry, 2, 3, P.RED_BASE);
      c3.px(rx, ry, P.RED_HI);
      c3.px(rx + 1, ry + 2, P.RED_DARK);
    }
    c3.outline(P.OUT);
    c3.px(4, 5, P.WHITE);
    c3.savePNG('sprites/tanaman/cabai_3.png');
  }

  // --- 2C. JAGUNG (jagung_0..3.png) ---
  {
    const c0 = new PixelCanvas(16, 22);
    for (const [x, y] of [[5, 17], [8, 16], [10, 18]]) {
      c0.rect(x, y, 2, 2, P.GOLD_BASE);
      c0.px(x, y, P.GOLD_HI);
    }
    c0.outline(P.OUT);
    c0.savePNG('sprites/tanaman/jagung_0.png');

    const c1 = new PixelCanvas(16, 22);
    c1.rect(7, 13, 2, 6, P.GREEN_DARK);
    c1.px(5, 14, P.GREEN_BASE); c1.px(6, 15, P.GREEN_BASE);
    c1.px(9, 14, P.GREEN_LIGHT); c1.px(10, 13, P.GREEN_HI);
    c1.outline(P.OUT);
    c1.savePNG('sprites/tanaman/jagung_1.png');

    const c2 = new PixelCanvas(16, 22);
    c2.rect(7, 7, 2, 12, P.GREEN_DARK);
    c2.rect(4, 11, 3, 2, P.GREEN_BASE); c2.px(3, 12, P.GREEN_LIGHT);
    c2.rect(9, 10, 3, 2, P.GREEN_BASE); c2.px(12, 11, P.GREEN_LIGHT);
    c2.rect(4, 7, 3, 2, P.GREEN_LIGHT);
    c2.rect(9, 6, 3, 2, P.GREEN_HI);
    c2.outline(P.OUT);
    c2.savePNG('sprites/tanaman/jagung_2.png');

    const c3 = new PixelCanvas(16, 22);
    c3.rect(7, 5, 2, 14, P.GREEN_DEEP);
    // Tassel at top
    c3.rect(6, 2, 4, 3, P.GOLD_DARK);
    c3.px(7, 2, P.GOLD_HI); c3.px(9, 3, P.GOLD_BASE);
    // Broad leaves
    c3.rect(3, 10, 4, 2, P.GREEN_BASE); c3.px(2, 11, P.GREEN_LIGHT);
    c3.rect(9, 11, 4, 2, P.GREEN_BASE); c3.px(13, 12, P.GREEN_LIGHT);
    // Plump golden corn cobs!
    c3.rect(4, 6, 3, 5, P.GOLD_BASE);
    c3.px(5, 6, P.GOLD_HI); c3.px(5, 8, P.GOLD_HI);
    c3.rect(9, 7, 3, 5, P.GOLD_BASE);
    c3.px(10, 7, P.GOLD_HI); c3.px(10, 9, P.GOLD_HI);
    c3.outline(P.OUT);
    c3.savePNG('sprites/tanaman/jagung_3.png');
  }
}

// ============================================================================
// 3. ITEM & TOOL ICONS (sprites/item/ - 16x16 @ 4x = 64x64)
// ============================================================================
function generateItemIcons() {
  // 3A. Cangkul
  {
    const c = new PixelCanvas(16, 16);
    for (let i = 3; i <= 11; i++) {
      c.px(i, 14 - i, P.WOOD_HI);
      c.px(i, 15 - i, P.WOOD_DARK);
    }
    c.rect(9, 2, 4, 2, P.IRON_HI);
    c.rect(11, 4, 3, 2, P.IRON_BASE);
    c.px(13, 6, P.IRON_DARK);
    c.outline(P.OUT);
    c.savePNG('sprites/item/icon_cangkul.png');
  }

  // 3B. Gembor Air (Watering Can)
  {
    const c = new PixelCanvas(16, 16);
    // Spout pointing right
    c.px(11, 9, P.GREEN_DARK); c.px(12, 8, P.GREEN_BASE); c.px(13, 7, P.GREEN_LIGHT);
    c.rect(13, 5, 2, 3, P.IRON_HI); // sprinkler rose
    // Handle on left/top
    c.rect(3, 6, 2, 5, P.GREEN_DEEP);
    c.rect(5, 4, 5, 2, P.GREEN_DARK);
    // Body tank
    c.rect(5, 7, 6, 6, P.GREEN_BASE);
    c.rect(6, 8, 3, 4, P.GREEN_LIGHT);
    c.rect(5, 11, 6, 2, P.GREEN_DEEP);
    c.px(7, 9, P.WATER_HI); // water drop emblem
    c.outline(P.OUT);
    c.savePNG('sprites/item/icon_gembor.png');
  }

  // Helper: Woven seed pouch with emblem
  function makeSeedPouch(emblemFn, outPath) {
    const c = new PixelCanvas(16, 16);
    c.rect(5, 3, 6, 2, P.CREAM_SHAD);
    c.rect(4, 5, 8, 8, P.CREAM_BASE);
    c.rect(5, 6, 6, 6, P.CREAM_HI);
    c.rect(4, 11, 8, 2, P.CREAM_SHAD);
    c.rect(5, 4, 6, 1, P.WOOD_BASE); // tie string
    emblemFn(c);
    c.outline(P.OUT);
    c.savePNG(outPath);
  }

  makeSeedPouch((c) => {
    c.rect(7, 7, 2, 4, P.GOLD_BASE);
    c.px(7, 7, P.GOLD_HI); c.px(6, 9, P.GREEN_BASE); c.px(9, 9, P.GREEN_BASE);
  }, 'sprites/item/icon_benih_padi.png');

  makeSeedPouch((c) => {
    c.rect(7, 8, 2, 3, P.RED_BASE);
    c.px(7, 8, P.RED_HI); c.px(8, 7, P.GREEN_BASE);
  }, 'sprites/item/icon_benih_cabai.png');

  makeSeedPouch((c) => {
    c.rect(6, 7, 4, 4, P.GOLD_BASE);
    c.px(7, 7, P.GOLD_HI); c.px(6, 10, P.GREEN_BASE); c.px(9, 10, P.GREEN_BASE);
  }, 'sprites/item/icon_benih_jagung.png');

  // 3C. Harvested Crops Icons
  // Seikat Padi (Golden rice bundle)
  {
    const c = new PixelCanvas(16, 16);
    c.rect(5, 9, 6, 5, P.GOLD_DARK);
    c.rect(6, 8, 4, 5, P.GOLD_BASE);
    c.rect(4, 3, 8, 6, P.GOLD_BASE);
    c.rect(5, 3, 6, 4, P.GOLD_HI);
    c.rect(5, 9, 6, 2, P.RED_BASE); // red tie ribbon!
    c.outline(P.OUT);
    c.savePNG('sprites/item/icon_panen_padi.png');
  }

  // Cabai Merah (Bright Red Chilies)
  {
    const c = new PixelCanvas(16, 16);
    c.rect(6, 3, 4, 2, P.GREEN_BASE);
    c.rect(4, 5, 3, 7, P.RED_BASE); c.px(5, 6, P.RED_HI); c.px(4, 12, P.RED_DARK);
    c.rect(8, 5, 3, 8, P.RED_BASE); c.px(9, 6, P.RED_HI); c.px(10, 12, P.RED_DARK);
    c.outline(P.OUT);
    c.savePNG('sprites/item/icon_panen_cabai.png');
  }

  // Jagung (Fresh Corn Cob)
  {
    const c = new PixelCanvas(16, 16);
    c.rect(6, 3, 4, 8, P.GOLD_BASE);
    c.px(7, 4, P.GOLD_HI); c.px(7, 6, P.GOLD_HI); c.px(7, 8, P.GOLD_HI);
    c.px(8, 5, P.GOLD_DARK); c.px(8, 7, P.GOLD_DARK);
    // Green husk wrapping base
    c.rect(4, 8, 3, 5, P.GREEN_BASE); c.px(4, 8, P.GREEN_LIGHT);
    c.rect(9, 8, 3, 5, P.GREEN_BASE); c.px(11, 8, P.GREEN_LIGHT);
    c.rect(6, 11, 4, 3, P.GREEN_DEEP);
    c.outline(P.OUT);
    c.savePNG('sprites/item/icon_panen_jagung.png');
  }

  // 3D. Water Drop & Harvest Sparkle FX
  {
    const w = new PixelCanvas(6, 6);
    w.px(3, 1, P.WATER_HI);
    w.rect(2, 2, 2, 3, P.WATER_BASE);
    w.px(2, 2, P.WATER_HI);
    w.px(3, 4, P.WATER_DEEP);
    w.outline(P.OUT);
    w.savePNG('sprites/efek/tetes_air.png');

    const sp = new PixelCanvas(8, 8);
    sp.rect(3, 1, 2, 6, P.GOLD_HI);
    sp.rect(1, 3, 6, 2, P.GOLD_HI);
    sp.rect(3, 3, 2, 2, P.WHITE);
    sp.savePNG('sprites/efek/kilau_panen.png');
  }
}

// ============================================================================
// 4. PIXEL ART LOADOUT UI FRAMES (sprites/ui/)
// ============================================================================
function generateUI() {
  // 4A. Slot Background (20x20 @ 4x = 80x80)
  {
    const c = new PixelCanvas(20, 20);
    c.rectOutline(0, 0, 20, 20, P.OUT, P.WOOD_BASE);
    c.rectOutline(1, 1, 18, 18, P.WOOD_HI, P.CREAM_BASE);
    c.rect(2, 2, 16, 1, P.CREAM_SHAD);
    c.rect(2, 2, 1, 16, P.CREAM_SHAD);
    c.rect(2, 17, 16, 1, P.CREAM_HI);
    c.rect(17, 2, 1, 16, P.CREAM_HI);
    c.savePNG('sprites/ui/slot_bg.png');
  }

  // 4B. Selected Golden Slot Border (20x20 @ 4x = 80x80)
  {
    const c = new PixelCanvas(20, 20);
    c.rectOutline(0, 0, 20, 20, P.OUT, P.GOLD_BASE);
    c.rectOutline(1, 1, 18, 18, P.GOLD_HI, P.CREAM_HI);
    c.rectOutline(2, 2, 16, 16, P.GOLD_DARK);
    c.px(1, 1, P.WHITE); c.px(18, 1, P.WHITE);
    c.px(1, 18, P.WHITE); c.px(18, 18, P.WHITE);
    c.savePNG('sprites/ui/slot_selected.png');
  }

  // 4C. Backpack / Tas Loadout Icon (16x16 @ 4x = 64x64)
  {
    const c = new PixelCanvas(16, 16);
    c.rect(5, 2, 6, 2, P.WOOD_DARK); // handle loop
    c.rect(3, 4, 10, 10, P.WOOD_BASE);
    c.rect(4, 5, 8, 4, P.WOOD_HI); // top flap
    c.rect(4, 9, 8, 4, P.WOOD_DARK);
    c.rect(7, 8, 2, 2, P.GOLD_HI); // golden buckle!
    c.outline(P.OUT);
    c.savePNG('sprites/ui/icon_tas.png');
  }

  // 4D. Wooden Panel NinePatch (24x24 @ 4x = 96x96)
  {
    const c = new PixelCanvas(24, 24);
    c.rectOutline(0, 0, 24, 24, P.OUT, P.WOOD_DARK);
    c.rectOutline(1, 1, 22, 22, P.WOOD_HI, P.WOOD_BASE);
    c.rectOutline(3, 3, 18, 18, P.WOOD_DEEP, P.CREAM_BASE);
    c.rect(4, 4, 16, 1, P.CREAM_SHAD);
    c.px(2, 2, P.GOLD_HI); c.px(21, 2, P.GOLD_HI);
    c.px(2, 21, P.GOLD_HI); c.px(21, 21, P.GOLD_HI);
    c.savePNG('sprites/ui/panel_tas.png');
  }
}

// ============================================================================
// 5. COZY 16-BIT PCM WAV SFX SYNTHESIZER (audio/sfx/*.wav)
// ============================================================================
const SAMPLE_RATE = 22050;

function writeWav(filePath, floatSamples) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const numSamples = floatSamples.length;
  const dataSize = numSamples * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16); // PCM fmt chunk size
  buf.writeUInt16LE(1, 20);  // PCM format
  buf.writeUInt16LE(1, 22);  // Mono
  buf.writeUInt32LE(SAMPLE_RATE, 24);
  buf.writeUInt32LE(SAMPLE_RATE * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34); // 16-bit
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);

  for (let i = 0; i < numSamples; i++) {
    const s = Math.max(-1, Math.min(1, floatSamples[i]));
    buf.writeInt16LE(Math.round(s * 32767), 44 + i * 2);
  }
  fs.writeFileSync(filePath, buf);
}

// Deterministic PRNG for reproducible warm noise
function createRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return (s / 4294967296) * 2 - 1;
  };
}

function synth(durationSec, fn) {
  const n = Math.floor(SAMPLE_RATE * durationSec);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    out[i] = fn(i / SAMPLE_RATE, i / n, i);
  }
  return out;
}

function lowpass(samples, alpha) {
  const out = new Float32Array(samples.length);
  let y = 0;
  for (let i = 0; i < samples.length; i++) {
    y = y + alpha * (samples[i] - y);
    out[i] = y;
  }
  return out;
}

function generateSFX() {
  // 1. Footstep on Grass (soft rustle)
  {
    const rng = createRng(101);
    const raw = synth(0.075, (t, u) => {
      const env = Math.sin(Math.PI * u) * Math.exp(-u * 3.5);
      return (rng() * 0.45 + Math.sin(2 * Math.PI * 140 * t) * 0.2) * env * 0.45;
    });
    writeWav('audio/sfx/footstep_grass.wav', lowpass(raw, 0.22));
  }

  // 2. Footstep on Cobblestone (crisp gentle tap)
  {
    const rng = createRng(202);
    const raw = synth(0.06, (t, u) => {
      const env = Math.exp(-u * 9.0);
      const click = Math.sin(2 * Math.PI * (520 - 260 * u) * t) * 0.45;
      return (click + rng() * 0.25) * env * 0.4;
    });
    writeWav('audio/sfx/footstep_stone.wav', lowpass(raw, 0.45));
  }

  // 3. Hoe Swing Whoosh
  {
    const rng = createRng(303);
    const raw = synth(0.11, (t, u) => {
      const env = Math.sin(Math.PI * u);
      const tone = Math.sin(2 * Math.PI * (340 - 180 * u) * t) * 0.22;
      return (rng() * 0.55 + tone) * env * 0.45;
    });
    writeWav('audio/sfx/hoe_swing.wav', lowpass(raw, 0.28));
  }

  // 4. Hoe Dig Impact (deep earthy thump + soil crunch)
  {
    const rng = createRng(404);
    const raw = synth(0.16, (t, u) => {
      const thump = Math.sin(2 * Math.PI * (135 * Math.exp(-u * 3.2)) * t) * Math.exp(-u * 6.5) * 0.85;
      const crunch = rng() * Math.exp(-u * 4.5) * 0.55;
      return (thump + crunch) * 0.72;
    });
    writeWav('audio/sfx/hoe_dig.wav', lowpass(raw, 0.36));
  }

  // 5. Plant Seed (cozy soft pat + cheerful woody plop)
  {
    const rng = createRng(505);
    const raw = synth(0.15, (t, u) => {
      const pat = rng() * Math.exp(-u * 10.0) * 0.25;
      const freq = 320 + 280 * Math.pow(u, 0.7);
      const plop = Math.sin(2 * Math.PI * freq * t) * Math.sin(Math.PI * Math.min(1, u * 1.4)) * Math.exp(-u * 4.0) * 0.65;
      return (pat + plop) * 0.75;
    });
    writeWav('audio/sfx/plant_seed.wav', raw);
  }

  // 6. Water Splash (watering can sprinkle + bubbly droplets)
  {
    const rng = createRng(606);
    const raw = synth(0.28, (t, u) => {
      const env = Math.sin(Math.PI * u) * (0.85 + 0.15 * Math.sin(2 * Math.PI * 18 * t));
      const bubble1 = Math.sin(2 * Math.PI * (650 + 250 * Math.sin(t * 42)) * t) * 0.16;
      const bubble2 = Math.sin(2 * Math.PI * (920 + 300 * Math.cos(t * 58)) * t) * 0.12;
      const spray = rng() * 0.52;
      return (spray + bubble1 + bubble2) * env * 0.58;
    });
    writeWav('audio/sfx/water_splash.wav', lowpass(raw, 0.42));
  }

  // 7. Harvest Pop & Cheerful 3-Note Chime (C5 -> E5 -> G5)
  {
    const notes = [523.25, 659.25, 783.99];
    const raw = synth(0.30, (t, u) => {
      const idx = Math.min(2, Math.floor(u * 3));
      const localU = (u * 3) - idx;
      const f = notes[idx];
      const env = Math.sin(Math.PI * Math.min(1, localU * 1.25)) * Math.exp(-localU * 2.5);
      const wave = Math.sin(2 * Math.PI * f * t) * 0.65 + Math.sin(4 * Math.PI * f * t) * 0.22;
      return wave * env * 0.68;
    });
    writeWav('audio/sfx/harvest_pop.wav', raw);
  }

  // 8. UI Slot Click (crisp warm wooden tick)
  {
    const raw = synth(0.045, (t, u) => {
      const env = Math.exp(-u * 11.0);
      return (Math.sin(2 * Math.PI * 740 * t) * 0.6 + Math.sin(2 * Math.PI * 1180 * t) * 0.25) * env * 0.55;
    });
    writeWav('audio/sfx/ui_click.wav', raw);
  }

  // 9. UI Bag Open (cozy 2-tone wooden chime)
  {
    const raw = synth(0.14, (t, u) => {
      const f = u < 0.45 ? 440 : 587.33;
      const lu = u < 0.45 ? u / 0.45 : (u - 0.45) / 0.55;
      const env = Math.exp(-lu * 4.5);
      return (Math.sin(2 * Math.PI * f * t) * 0.7 + Math.sin(4 * Math.PI * f * t) * 0.15) * env * 0.55;
    });
    writeWav('audio/sfx/ui_open.wav', raw);
  }

  // 10. Action Denied (soft low muted wooden bonk)
  {
    const raw = synth(0.12, (t, u) => {
      const env = Math.exp(-u * 6.5);
      const f = 185 - 55 * u;
      return (Math.sin(2 * Math.PI * f * t) * 0.7 + Math.sin(2 * Math.PI * f * 1.5 * t) * 0.2) * env * 0.6;
    });
    writeWav('audio/sfx/action_denied.wav', lowpass(raw, 0.35));
  }
}

console.log('Generating Farming Sprites (Wet Soil, Crops, Icons, UI) & Cozy SFX...');
generateWetSoil();
generateCrops();
generateItemIcons();
generateUI();
generateSFX();
console.log('Done! All farming assets and 10 SFX WAVs created.');
