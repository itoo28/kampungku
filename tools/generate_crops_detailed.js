/**
 * Detailed Botanical 16-bit Pixel Art Crop Generator for Kampungku
 * Canvas: 32x36 logical pixels scaled 2x -> 64x72 PNG (4x more pixel detail, zero blur!)
 * Root grounded consistently at logical y = 31 (62px from top -> Sprite2D offset = Vector2(0, -26))
 * Generates:
 *   - sprites/tanaman/padi_0..3.png   (Padi -> Rumpun Padi Menguning)
 *   - sprites/tanaman/cabai_0..3.png  (Cabai -> Pohon Cabai Merah Keriting)
 *   - sprites/tanaman/jagung_0..3.png (Jagung -> Batang Jagung Manis Bertongkol)
 *   - Upgraded detailed harvest icons in sprites/item/icon_panen_*.png (24x24 @ 2x? -> 32x32 @ 2x = 64x64)
 *
 * Run: node tools/generate_crops_detailed.js
 */

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const SCALE = 2; // 32x36 * 2 = 64x72 px (high-detail 16-bit SNES/Stardew density!)
const W = 32;
const H = 36;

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

  getPx(x, y) {
    if (x < 0 || x >= this.w || y < 0 || y >= this.h) return [0, 0, 0, 0];
    const idx = (y * this.w + x) * 4;
    return [this.data[idx], this.data[idx + 1], this.data[idx + 2], this.data[idx + 3]];
  }

  rect(x, y, w, h, hex) {
    for (let dy = 0; dy < h; dy++) for (let dx = 0; dx < w; dx++) this.px(x + dx, y + dy, hex);
  }

  ellipse(cx, cy, rx, ry, hex) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const nx = (x - cx) / rx, ny = (y - cy) / ry;
        if (nx * nx + ny * ny <= 1.0) this.px(x, y, hex);
      }
    }
  }

  // Draw a smooth curved quadratic Bezier pixel blade/stem
  curve(x0, y0, cx, cy, x1, y1, colorFn, thick = 1) {
    const steps = 28;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const mt = 1 - t;
      const x = mt * mt * x0 + 2 * mt * t * cx + t * t * x1;
      const y = mt * mt * y0 + 2 * mt * t * cy + t * t * y1;
      const col = typeof colorFn === 'function' ? colorFn(t) : colorFn;
      this.px(x, y, col);
      if (thick >= 2) this.px(x + 1, y, col);
      if (thick >= 3) { this.px(x, y + 1, col); }
    }
  }

  blit(other, ox, oy) {
    for (let y = 0; y < other.h; y++) {
      for (let x = 0; x < other.w; x++) {
        const rgba = other.getPx(x, y);
        if (rgba[3] > 0) this.px(ox + x, oy + y, rgba);
      }
    }
  }

  // Selective botanical dark outline (subtle warm-green/plum dark edge, never heavy!)
  outline(hex = '#1c1518') {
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

  withShadow(cx, cy, rx, ry, hex = '#1a110a50') {
    const out = new PixelCanvas(this.w, this.h);
    out.ellipse(cx, cy, rx, ry, hex);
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

// Warm Earthy Botanical Nusantara Palette (natural lush crop greens & ripe tones!)
const B = {
  OUT_LEAF: '#232e1e',
  OUT_GOLD: '#402c16',
  OUT_DARK: '#241b1a',

  LEAF_DEEP: '#2e4520',
  LEAF_DARK: '#44632c',
  LEAF_MID: '#61823c',
  LEAF_LIGHT: '#80a14e',
  LEAF_HI: '#a3ba65',

  STALK_DARK: '#3b5726',
  STALK_MID: '#557534',
  STALK_LIGHT: '#789647',

  WOOD_DARK: '#523620',
  WOOD_MID: '#785031',
  WOOD_LIGHT: '#9e6e48',

  GOLD_DEEP: '#82551f',
  GOLD_DARK: '#ab782e',
  GOLD_MID: '#cfa048',
  GOLD_LIGHT: '#e6c36c',
  GOLD_HI: '#f5e2a6',

  CHILI_DEEP: '#6e1e1c',
  CHILI_DARK: '#9e2b26',
  CHILI_MID: '#c74238',
  CHILI_HI: '#e37768',
  CHILI_GLINT: '#f5cbc2',

  SILK_CREAM: '#ebe0be',
  SILK_SHAD: '#bfb084',
  WHITE: '#f5f2e6',
  PETAL_SHAD: '#cfcbb8',
  SOIL_MOUND: '#5c3c24',
  SOIL_TOP: '#855b3a',
};

// ============================================================================
// 1. PADI (Rumpun Padi — Graceful Arching Blades & Drooping Golden Panicles!)
// ============================================================================
function generatePadi() {
  // Stage 0: Scattered golden rice seeds on small soil dimples
  {
    const c = new PixelCanvas(W, H);
    const seeds = [[9, 29], [14, 31], [19, 28], [23, 30], [12, 26], [17, 30], [21, 27]];
    for (const [sx, sy] of seeds) {
      c.px(sx - 1, sy + 1, B.SOIL_MOUND);
      c.px(sx, sy, B.GOLD_MID);
      c.px(sx + 1, sy, B.GOLD_LIGHT);
      c.px(sx + 2, sy + 1, B.GOLD_DARK);
    }
    c.outline(B.OUT_DARK);
    c.withShadow(16, 30, 9, 3).savePNG('sprites/tanaman/padi_0.png');
  }

  // Stage 1: Delicate sprouting green rice shoots fanning in 2 mini tufts
  {
    const c = new PixelCanvas(W, H);
    const shoots = [
      [11, 30, 9, 25, 6, 22],
      [12, 30, 11, 24, 10, 19],
      [13, 30, 14, 25, 15, 22],
      [19, 31, 18, 26, 17, 22],
      [20, 31, 21, 25, 22, 19],
      [21, 31, 23, 26, 26, 23],
    ];
    for (const [x0, y0, cx, cy, x1, y1] of shoots) {
      c.curve(x0, y0, cx, cy, x1, y1, (t) => t < 0.35 ? B.LEAF_DEEP : (t < 0.75 ? B.LEAF_MID : B.LEAF_HI), 1);
    }
    c.outline(B.OUT_LEAF);
    c.withShadow(16, 31, 9, 3).savePNG('sprites/tanaman/padi_1.png');
  }

  // Stage 2: Full lush arching green rumpun padi (individual curved blades!)
  {
    const c = new PixelCanvas(W, H);
    // Back arching blades
    const backBlades = [
      [13, 30, 8, 20, 3, 16],
      [14, 30, 11, 16, 7, 10],
      [16, 30, 16, 15, 15, 8],
      [18, 30, 21, 16, 25, 10],
      [19, 30, 24, 20, 29, 16],
    ];
    for (const [x0, y0, cx, cy, x1, y1] of backBlades) {
      c.curve(x0, y0, cx, cy, x1, y1, (t) => t < 0.3 ? B.LEAF_DEEP : (t < 0.7 ? B.LEAF_DARK : B.LEAF_MID), 2);
    }
    // Front sunlit curved blades
    const frontBlades = [
      [12, 31, 8, 24, 4, 21],
      [14, 31, 12, 20, 9, 14],
      [16, 31, 17, 19, 19, 11],
      [18, 31, 21, 22, 26, 19],
      [20, 31, 24, 25, 28, 23],
    ];
    for (const [x0, y0, cx, cy, x1, y1] of frontBlades) {
      c.curve(x0, y0, cx, cy, x1, y1, (t) => t < 0.25 ? B.LEAF_DARK : (t < 0.7 ? B.LEAF_LIGHT : B.LEAF_HI), 1);
    }
    c.outline(B.OUT_LEAF);
    c.withShadow(16, 31, 10, 3).savePNG('sprites/tanaman/padi_2.png');
  }

  // Stage 3: Mature Golden Indonesian Rice (Padi Menguning — heavy drooping grain stalks!)
  {
    const c = new PixelCanvas(W, H);
    // Green base leaves fanning gracefully outward
    const baseLeaves = [
      [12, 31, 7, 24, 3, 22],
      [14, 31, 10, 21, 6, 17],
      [16, 31, 15, 20, 14, 14],
      [18, 31, 22, 21, 26, 17],
      [20, 31, 25, 24, 29, 22],
    ];
    for (const [x0, y0, cx, cy, x1, y1] of baseLeaves) {
      c.curve(x0, y0, cx, cy, x1, y1, (t) => t < 0.35 ? B.LEAF_DEEP : (t < 0.75 ? B.LEAF_MID : B.LEAF_LIGHT), 2);
    }

    // 5 Heavy Drooping Golden Grain Panicles (Bulir Padi Menguning!)
    const stalks = [
      [12, 29, 8, 12, 3, 15],   // far left droop
      [14, 29, 11, 8, 7, 11],   // upper left droop
      [16, 29, 16, 6, 19, 9],   // tall center-right droop
      [18, 29, 21, 8, 25, 11],  // upper right droop
      [20, 29, 24, 13, 29, 16], // far right droop
    ];
    for (const [x0, y0, cx, cy, x1, y1] of stalks) {
      // Lower stem (green transitioning to golden straw)
      c.curve(x0, y0, cx, cy, x1, y1, (t) => {
        if (t < 0.42) return B.STALK_MID;
        if (t < 0.56) return B.GOLD_DARK;
        return t < 0.8 ? B.GOLD_MID : B.GOLD_LIGHT;
      }, 1);

      // Beaded plump rice grains along the upper drooping ear (t = 0.52..1.0)
      for (let g = 0; g <= 5; g++) {
        const t = 0.52 + g * 0.095;
        const mt = 1 - t;
        const gx = Math.round(mt * mt * x0 + 2 * mt * t * cx + t * t * x1);
        const gy = Math.round(mt * mt * y0 + 2 * mt * t * cy + t * t * y1);
        c.px(gx, gy, B.GOLD_LIGHT);
        c.px(gx + (x1 < 16 ? -1 : 1), gy + 1, g % 2 === 0 ? B.GOLD_HI : B.GOLD_MID);
        c.px(gx, gy + 1, B.GOLD_DARK);
      }
    }

    c.outline(B.OUT_LEAF);
    // Tiny sunlight sparkle glints on ripe golden grains
    c.px(11, 7, B.WHITE);
    c.px(24, 9, B.GOLD_HI);
    c.withShadow(16, 31, 10, 3).savePNG('sprites/tanaman/padi_3.png');
  }
}

// ============================================================================
// 2. CABAI MERAH (Branching Leafy Chili Bush + Curved Glossy Red Chilies!)
// ============================================================================
function drawLeafCluster(c, cx, cy, rx, ry) {
  c.ellipse(cx, cy, rx, ry, B.LEAF_DEEP);
  c.ellipse(cx, cy - 0.6, rx * 0.82, ry * 0.78, B.LEAF_DARK);
  c.ellipse(cx - 0.5, cy - 1.2, rx * 0.6, ry * 0.55, B.LEAF_MID);
  c.px(cx - 1, cy - 2, B.LEAF_LIGHT);
  c.px(cx, cy - 2, B.LEAF_HI);
}

function drawCurvedChili(c, x, y, dir) {
  // dir: -1 curves left, +1 curves right
  // Green calyx cap
  c.px(x, y - 1, B.LEAF_DARK);
  c.px(x + dir, y - 1, B.LEAF_MID);
  // Glossy curved red chili pod (5px long tapered tip!)
  c.rect(x, y, 2, 2, B.CHILI_MID);
  c.px(x, y, B.CHILI_HI);
  c.px(x, y + 1, B.CHILI_GLINT);
  c.px(x + dir, y + 2, B.CHILI_MID);
  c.px(x, y + 2, B.CHILI_DARK);
  c.px(x + dir, y + 3, B.CHILI_DARK);
  c.px(x + dir * 2, y + 4, B.CHILI_DEEP); // sharp curved tip!
}

function generateCabai() {
  // Stage 0: Cream chili seeds nestled in soil
  {
    const c = new PixelCanvas(W, H);
    for (const [sx, sy] of [[11, 29], [16, 30], [20, 28], [14, 27], [18, 31]]) {
      c.px(sx, sy + 1, B.SOIL_MOUND);
      c.px(sx, sy, B.SILK_CREAM);
      c.px(sx + 1, sy, B.SILK_SHAD);
    }
    c.outline(B.OUT_DARK);
    c.withShadow(16, 30, 8, 2.5).savePNG('sprites/tanaman/cabai_0.png');
  }

  // Stage 1: Cute Y-stem young chili seedling with pointed leaves
  {
    const c = new PixelCanvas(W, H);
    c.curve(16, 31, 16, 26, 16, 22, B.STALK_DARK, 2);
    // Pointed left & right dicot leaves
    c.ellipse(12, 22, 3.5, 1.8, B.LEAF_DARK);
    c.ellipse(11.5, 21.5, 2.2, 1.1, B.LEAF_LIGHT);
    c.ellipse(20, 22, 3.5, 1.8, B.LEAF_MID);
    c.ellipse(20.5, 21.5, 2.2, 1.1, B.LEAF_HI);
    // Tiny top center shoot
    c.rect(15, 19, 2, 3, B.LEAF_LIGHT);
    c.px(16, 18, B.LEAF_HI);
    c.outline(B.OUT_LEAF);
    c.withShadow(16, 31, 7, 2.5).savePNG('sprites/tanaman/cabai_1.png');
  }

  // Stage 2: Branching chili bush with crisp white star flowers
  {
    const c = new PixelCanvas(W, H);
    // Woody branching stem
    c.curve(16, 31, 16, 26, 16, 20, B.WOOD_MID, 2);
    c.curve(16, 25, 12, 22, 10, 19, B.WOOD_DARK, 1);
    c.curve(16, 24, 20, 21, 22, 18, B.WOOD_DARK, 1);
    // Layered organic leaf clusters (NOT a single ball!)
    drawLeafCluster(c, 10, 19, 4.5, 3.5);
    drawLeafCluster(c, 22, 19, 4.5, 3.5);
    drawLeafCluster(c, 16, 14, 5.2, 4.0);
    drawLeafCluster(c, 14, 21, 3.8, 3.0);
    drawLeafCluster(c, 19, 21, 3.8, 3.0);
    // Cute delicate white chili blossoms with yellow centers
    for (const [fx, fy] of [[9, 18], [17, 13], [22, 19], [14, 21]]) {
      c.px(fx, fy, B.GOLD_LIGHT);
      c.px(fx - 1, fy, B.WHITE); c.px(fx + 1, fy, B.WHITE);
      c.px(fx, fy - 1, B.WHITE); c.px(fx, fy + 1, B.PETAL_SHAD);
    }
    c.outline(B.OUT_LEAF);
    c.withShadow(16, 31, 9, 3).savePNG('sprites/tanaman/cabai_2.png');
  }

  // Stage 3: Full Indonesian Chili Bush laden with glossy hanging Cabai Merah!
  {
    const c = new PixelCanvas(W, H);
    // Woody stem + forked branches
    c.curve(16, 31, 16, 26, 16, 19, B.WOOD_MID, 2);
    c.px(15, 29, B.WOOD_DARK); c.px(17, 28, B.WOOD_LIGHT);
    c.curve(16, 24, 11, 21, 8, 17, B.WOOD_DARK, 1);
    c.curve(16, 24, 21, 21, 24, 17, B.WOOD_DARK, 1);
    // Rich multi-lobed organic foliage canopy
    drawLeafCluster(c, 8, 18, 4.5, 3.8);
    drawLeafCluster(c, 24, 18, 4.5, 3.8);
    drawLeafCluster(c, 12, 12, 4.8, 4.0);
    drawLeafCluster(c, 20, 12, 4.8, 4.0);
    drawLeafCluster(c, 16, 10, 4.5, 3.8);
    drawLeafCluster(c, 16, 18, 5.0, 3.8);

    // 5 Glossy Curved Hanging Red Chilies!
    drawCurvedChili(c, 7, 19, -1);
    drawCurvedChili(c, 12, 15, -1);
    drawCurvedChili(c, 16, 20, 1);
    drawCurvedChili(c, 20, 14, 1);
    drawCurvedChili(c, 23, 19, 1);

    c.outline(B.OUT_LEAF);
    c.withShadow(16, 31, 10, 3).savePNG('sprites/tanaman/cabai_3.png');
  }
}

// ============================================================================
// 3. JAGUNG (Segmented Corn Stalk, Arching Ribbon Leaves, Detailed Kernels!)
// ============================================================================
function drawCornCob(c, cx, cy, tiltDir) {
  // tiltDir: -1 leans left, +1 leans right
  // Draw plump angled golden cob with checkered kernel pattern & green husk wrap!
  for (let dy = 0; dy < 8; dy++) {
    const shift = Math.round((7 - dy) * 0.25 * tiltDir);
    const w = (dy === 0 || dy === 7) ? 2 : 4;
    const x0 = cx + shift - Math.floor(w / 2);
    for (let dx = 0; dx < w; dx++) {
      let col = B.GOLD_MID;
      if ((dx + dy) % 2 === 0) col = B.GOLD_LIGHT;
      if (dx === 0 && dy < 4) col = B.GOLD_HI;
      if (dx === w - 1) col = B.GOLD_DARK;
      c.px(x0 + dx, cy + dy, col);
    }
  }
  // Wispy cream corn silk (rambut jagung) at top tip!
  const topX = cx + Math.round(1.8 * tiltDir);
  c.px(topX, cy - 1, B.SILK_CREAM);
  c.px(topX + tiltDir, cy - 2, B.SILK_SHAD);
  // Green cradling husk leaves wrapping base & sides of cob
  c.curve(cx, cy + 8, cx - 2, cy + 6, cx - 2 + tiltDir, cy + 3, B.LEAF_MID, 1);
  c.curve(cx, cy + 8, cx + 2, cy + 6, cx + 2 + tiltDir, cy + 3, B.LEAF_LIGHT, 1);
}

function generateJagung() {
  // Stage 0: Plump amber corn kernels
  {
    const c = new PixelCanvas(W, H);
    for (const [sx, sy] of [[11, 29], [16, 30], [20, 28], [14, 27]]) {
      c.rect(sx, sy, 2, 2, B.GOLD_MID);
      c.px(sx, sy, B.GOLD_HI);
      c.px(sx + 1, sy + 1, B.GOLD_DARK);
    }
    c.outline(B.OUT_DARK);
    c.withShadow(16, 30, 8, 2.5).savePNG('sprites/tanaman/jagung_0.png');
  }

  // Stage 1: Sturdy upright young corn shoot with arching ribbon leaves
  {
    const c = new PixelCanvas(W, H);
    c.curve(16, 31, 16, 25, 16, 18, B.STALK_MID, 2);
    c.curve(15, 25, 10, 22, 6, 25, (t) => t < 0.6 ? B.LEAF_MID : B.LEAF_LIGHT, 2);
    c.curve(17, 24, 22, 21, 26, 24, (t) => t < 0.6 ? B.LEAF_MID : B.LEAF_HI, 2);
    c.curve(16, 21, 13, 16, 11, 14, B.LEAF_LIGHT, 1);
    c.outline(B.OUT_LEAF);
    c.withShadow(16, 31, 8, 2.5).savePNG('sprites/tanaman/jagung_1.png');
  }

  // Stage 2: Tall segmented leafy corn stalk
  {
    const c = new PixelCanvas(W, H);
    // Segmented stalk with bamboo-like joints
    for (let y = 9; y <= 31; y++) {
      const isNode = (y % 6 === 0);
      c.px(15, y, isNode ? B.LEAF_DEEP : B.STALK_DARK);
      c.px(16, y, isNode ? B.STALK_LIGHT : B.STALK_MID);
      c.px(17, y, isNode ? B.LEAF_DEEP : B.STALK_LIGHT);
    }
    // Graceful arching ribbon leaves (5 leaves!)
    const leaves = [
      [15, 25, 8, 20, 3, 25],
      [17, 24, 24, 19, 29, 24],
      [15, 18, 9, 13, 4, 17],
      [17, 17, 23, 12, 28, 16],
      [16, 12, 13, 7, 11, 5],
    ];
    for (const [x0, y0, cx, cy, x1, y1] of leaves) {
      c.curve(x0, y0, cx, cy, x1, y1, (t) => t < 0.35 ? B.LEAF_DARK : (t < 0.75 ? B.LEAF_MID : B.LEAF_HI), 2);
    }
    c.outline(B.OUT_LEAF);
    c.withShadow(16, 31, 9, 3).savePNG('sprites/tanaman/jagung_2.png');
  }

  // Stage 3: Mature Tall Indonesian Corn Stalk with Golden Tassel & Plump Checkered Cobs!
  {
    const c = new PixelCanvas(W, H);
    // Branching golden tassel at crown (y = 2..8)
    c.curve(16, 9, 16, 5, 16, 2, (t) => t > 0.5 ? B.GOLD_LIGHT : B.GOLD_DARK, 1);
    c.curve(16, 8, 13, 5, 11, 4, B.GOLD_MID, 1);
    c.curve(16, 8, 19, 5, 21, 4, B.GOLD_LIGHT, 1);
    c.px(16, 2, B.GOLD_HI); c.px(11, 4, B.GOLD_HI); c.px(21, 4, B.GOLD_HI);

    // Tall segmented stalk (y = 9..31)
    for (let y = 9; y <= 31; y++) {
      const isNode = (y % 6 === 0);
      c.px(15, y, isNode ? B.LEAF_DEEP : B.STALK_DARK);
      c.px(16, y, isNode ? B.LEAF_LIGHT : B.STALK_MID);
      c.px(17, y, isNode ? B.LEAF_DEEP : B.STALK_LIGHT);
    }

    // Long draping ribbon leaves
    const leaves = [
      [15, 26, 8, 22, 3, 27],
      [17, 25, 24, 21, 29, 26],
      [15, 19, 8, 14, 3, 18],
      [17, 18, 24, 13, 29, 17],
      [15, 12, 11, 8, 7, 10],
      [17, 12, 21, 8, 25, 10],
    ];
    for (const [x0, y0, cx, cy, x1, y1] of leaves) {
      c.curve(x0, y0, cx, cy, x1, y1, (t) => t < 0.35 ? B.LEAF_DARK : (t < 0.72 ? B.LEAF_MID : B.LEAF_HI), 2);
    }

    // Two detailed plump golden cobs with checkered kernels & silk!
    drawCornCob(c, 12, 13, -1);
    drawCornCob(c, 20, 15, 1);

    c.outline(B.OUT_LEAF);
    c.withShadow(16, 31, 9, 3).savePNG('sprites/tanaman/jagung_3.png');
  }
}

// ============================================================================
// 4. MATCHING DETAILED HARVEST ICONS (32x32 @ 2x = 64x64)
// ============================================================================
function generateDetailedHarvestIcons() {
  // Seikat Padi Emas (Golden Rice Sheaf)
  {
    const c = new PixelCanvas(32, 32);
    const stalks = [
      [13, 27, 11, 14, 7, 7],
      [15, 27, 14, 13, 12, 5],
      [16, 27, 16, 12, 16, 4],
      [17, 27, 18, 13, 20, 5],
      [19, 27, 21, 14, 25, 7],
    ];
    for (const [x0, y0, cx, cy, x1, y1] of stalks) {
      c.curve(x0, y0, cx, cy, x1, y1, (t) => t < 0.45 ? B.GOLD_DARK : (t < 0.75 ? B.GOLD_MID : B.GOLD_LIGHT), 2);
      c.ellipse(x1, y1 + 1, 2, 2.5, B.GOLD_LIGHT);
      c.px(x1, y1, B.GOLD_HI);
    }
    // Red woven tie ribbon around waist
    c.rect(11, 18, 10, 4, B.CHILI_MID);
    c.rect(12, 19, 8, 1, B.CHILI_HI);
    c.rect(11, 21, 10, 1, B.CHILI_DARK);
    c.outline(B.OUT_DARK);
    c.savePNG('sprites/item/icon_panen_padi.png', 2);
  }

  // Cabai Merah Keriting (Curved Glossy Chili Pair)
  {
    const c = new PixelCanvas(32, 32);
    // Two large glossy curved chilies
    c.curve(13, 8, 9, 15, 11, 25, (t) => t < 0.4 ? B.CHILI_HI : (t < 0.8 ? B.CHILI_MID : B.CHILI_DARK), 3);
    c.curve(19, 9, 23, 16, 19, 26, (t) => t < 0.4 ? B.CHILI_HI : (t < 0.8 ? B.CHILI_MID : B.CHILI_DARK), 3);
    c.px(11, 12, B.CHILI_GLINT); c.px(10, 14, B.CHILI_GLINT);
    c.px(20, 13, B.CHILI_GLINT); c.px(21, 15, B.CHILI_GLINT);
    // Green calyxes & stems joined at top
    c.curve(13, 8, 14, 5, 16, 4, B.LEAF_MID, 2);
    c.curve(19, 9, 18, 6, 16, 4, B.LEAF_LIGHT, 2);
    c.rect(11, 7, 4, 2, B.LEAF_DARK);
    c.rect(17, 8, 4, 2, B.LEAF_DARK);
    c.outline(B.OUT_DARK);
    c.savePNG('sprites/item/icon_panen_cabai.png', 2);
  }

  // Jagung Manis (Detailed Corn Cob with Peeled Husks)
  {
    const c = new PixelCanvas(32, 32);
    // Golden checkered corn cob
    for (let y = 5; y <= 22; y++) {
      const w = y < 8 ? (y - 3) * 2 : (y > 20 ? 6 : 8);
      const x0 = 16 - Math.floor(w / 2);
      for (let dx = 0; dx < w; dx++) {
        let col = B.GOLD_MID;
        if ((dx + y) % 2 === 0) col = B.GOLD_LIGHT;
        if (dx < 2) col = B.GOLD_HI;
        if (dx >= w - 2) col = B.GOLD_DARK;
        c.px(x0 + dx, y, col);
      }
    }
    // Peeled green husks cradling bottom & sides
    c.curve(15, 26, 9, 22, 6, 13, (t) => t < 0.5 ? B.LEAF_DARK : B.LEAF_LIGHT, 3);
    c.curve(17, 26, 23, 22, 26, 13, (t) => t < 0.5 ? B.LEAF_DARK : B.LEAF_HI, 3);
    c.ellipse(16, 24, 5, 3, B.LEAF_MID);
    c.rect(14, 26, 4, 3, B.LEAF_DEEP);
    c.outline(B.OUT_DARK);
    c.savePNG('sprites/item/icon_panen_jagung.png', 2);
  }
}

console.log('Generating Detailed Botanical Pixel Crops (32x36 @ 2x = 64x72)...');
generatePadi();
generateCabai();
generateJagung();
generateDetailedHarvestIcons();
console.log('Done! Detailed crops and harvest icons saved.');
