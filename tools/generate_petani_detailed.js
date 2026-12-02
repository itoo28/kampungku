/**
 * Crisp Chibi 16-Bit Pixel Art Indonesian Village Youth ("Pemuda Desa") Generator
 * Matched directly to the clean super-deformed chibi RPG pixel-art reference style:
 *   - Canvas: 44x52 logical pixels @ 3x -> 132x156 PNG (zero blur, zero mixels)
 *   - Signature proportions: big cute rounded head with soft tapered chin & protruding ears,
 *     crisp 3x3 dark eyes with upper-left 1x1 white catchlight, neat floating eyebrows,
 *     warm rosy cheek blushes, sloped chibi shoulders, compact outfit & sturdy short legs
 *   - Authentic Indonesian Pemuda Desa identity: clean golden woven bamboo caping with
 *     red cloth band, dark bangs, cream baju koko, red shoulder cloth, emerald batik waist
 *     sash with swaying tail, rolled dark-brown pangsi trousers, and blue-strap sandal jepit!
 *   - 4-frame idle (breathing + blink + cloth sway), 6-frame bouncy walk, 3-frame hoe action
 *
 * Run: node tools/generate_petani_detailed.js
 */

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const SCALE = 3; // 44x52 * 3 = 132x156 px
const FW = 44;
const FH = 52;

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

// ============================================================================
// Crisp Cel-Shaded Chibi Pixel Canvas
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

  // Row-by-row symmetric/custom-taper shape helper (guarantees silky smooth chibi curves!)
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

  hline(x, y, len, hex) {
    for (let dx = 0; dx < len; dx++) this.px(x + dx, y, hex);
  }

  vline(x, y, len, hex) {
    for (let dy = 0; dy < len; dy++) this.px(x, y + dy, hex);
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

  blit(other, ox = 0, oy = 0, flipX = false) {
    for (let y = 0; y < other.h; y++) {
      for (let x = 0; x < other.w; x++) {
        const sx = flipX ? (other.w - 1 - x) : x;
        const rgba = other.getPx(sx, y);
        if (rgba[3] > 0) this.px(ox + x, oy + y, rgba);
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

  // Draw an isolated body part with its own crisp unbroken 1px dark outline!
  layer(drawFn, outlineHex = '#241414') {
    const tmp = new PixelCanvas(this.w, this.h);
    drawFn(tmp);
    if (outlineHex) tmp.outline(outlineHex);
    this.blit(tmp, 0, 0);
  }

  withGroundShadow(cx, cy, rx, ry) {
    const out = new PixelCanvas(this.w, this.h);
    out.ellipse(cx, cy, rx, ry, '#231c2924');
    out.ellipse(cx, cy, rx * 0.72, ry * 0.68, '#231c2920');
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
// Clean Flat Cel-Shaded Chibi Palette (Matched to Reference Image!)
// ============================================================================
const C = {
  OUT: '#261816',

  // Woven Bamboo Caping (Warm sun-dried bamboo straw + earthy batik-red ribbon!)
  HAT_HI: '#ebd494',
  HAT_BASE: '#d4ab63',
  HAT_SHAD: '#ad7f3d',
  HAT_UNDER: '#7d5324',
  BAND_HI: '#cf5a4c',
  BAND_BASE: '#ad3e34',
  BAND_SHAD: '#7d2620',

  // Smooth Warm Dark-Chestnut Hair
  HAIR_HI: '#5e4032',
  HAIR_BASE: '#3b261d',
  HAIR_SHAD: '#291914',

  // Warm Peachy-Tan Chibi Skin (Clean flat 2-tone + soft rosy cheeks!)
  SKIN_HI: '#fad7b8',
  SKIN_BASE: '#ebb98f',
  SKIN_SHAD: '#cf9369',
  BLUSH: '#de8b7e',
  MOUTH: '#ab6049',

  EYE: '#1f1315',
  WHITE: '#faf6ee',

  // Natural Unbleached Cream Linen Baju Koko
  SHIRT_HI: '#f5efe2',
  SHIRT_BASE: '#e6dbc5',
  SHIRT_SHAD: '#c4b499',
  COLLAR: '#8f6240',

  // Earthy Red Batik Village Shoulder Cloth (Handuk Kecil)
  SCARF_HI: '#cf5e4e',
  SCARF_BASE: '#ad4236',
  SCARF_SHAD: '#7d2922',

  // Earthy Forest-Sage Batik Waist Sarung Sash + Warm Gold Motifs
  SASH_HI: '#6e9e68',
  SASH_BASE: '#4c7d4d',
  SASH_SHAD: '#325937',
  SASH_GOLD: '#e3c674',

  // Rolled Dark-Umber Pangsi Village Trousers
  PANTS_HI: '#78553f',
  PANTS_BASE: '#593d2c',
  PANTS_SHAD: '#3b271c',

  // Classic Indonesian Village Blue-Strap Sandal Jepit (muted natural blue!)
  SANDAL_SOLE: '#e8ebe8',
  SANDAL_SHAD: '#b5bdb8',
  SANDAL_BLUE: '#4879a6',
  SANDAL_BLUE_DK: '#2d5278',
};

// ============================================================================
// Solid Zero-Pinhole Clean Chibi Bamboo Caping Renderer
// ============================================================================
function drawChibiCaping(c, cx, topY, tiltX = 0) {
  c.layer((l) => {
    // 1. Solid continuous wide curved hat brim (zero pinholes, crisp rounded outer tips!)
    const sxB = Math.round(tiltX * 0.35);
    const bx = cx + sxB;
    const brimSpans = [
      [bx - 12, bx + 12], // y = topY + 6 (crown base merge)
      [bx - 15, bx + 15], // y = topY + 7 (upper brim flare)
      [bx - 17, bx + 17], // y = topY + 8 (widest rounded brim tip)
      [bx - 16, bx + 16], // y = topY + 9 (brim body)
      [bx - 13, bx + 13], // y = topY + 10 (underside curve)
    ];
    l.spanRows(topY + 6, brimSpans, (x, _y, rowIdx) => {
      if (rowIdx === 4) return C.HAT_UNDER;
      if (rowIdx === 3) {
        if (Math.abs(x - bx) <= 10) return C.HAT_UNDER;
        return (x < bx) ? C.HAT_BASE : C.HAT_SHAD;
      }
      if (rowIdx === 2) {
        if (x < bx - 4) return C.HAT_HI;
        if (x > bx + 7) return C.HAT_SHAD;
        return C.HAT_BASE;
      }
      if (rowIdx === 1) {
        if (x < bx + 3) return C.HAT_HI;
        return C.HAT_BASE;
      }
      return C.HAT_BASE;
    });

    // 2. Smooth Conical-Rounded Bamboo Caping Crown
    const crownWidths = [4, 8, 12, 16, 18, 20, 22];
    for (let ry = 0; ry < crownWidths.length; ry++) {
      const w = crownWidths[ry];
      const sx = Math.round(tiltX * (1.0 - ry / crownWidths.length));
      const x0 = Math.round(cx - w / 2) + sx;
      const y = topY + ry;
      for (let dx = 0; dx < w; dx++) {
        const u = dx / Math.max(1, w - 1);
        let col = C.HAT_BASE;
        if (ry === 0) col = C.HAT_HI;
        else if (u < 0.36) col = C.HAT_HI;
        else if (u > 0.72) col = C.HAT_SHAD;
        // Minimal crisp woven bamboo diagonal hint
        if (ry >= 2 && ry <= 4 && (dx === Math.floor(w * 0.30) || dx === Math.floor(w * 0.70))) {
          col = u < 0.45 ? C.HAT_BASE : C.HAT_SHAD;
        }
        l.px(x0 + dx, y, col);
      }
    }

    // 3. Clean Red Village Cloth Ribbon around crown base!
    const bandY = topY + 6;
    l.hline(bx - 11, bandY, 23, C.BAND_BASE);
    l.hline(bx - 10, bandY, 8, C.BAND_HI);
    l.hline(bx + 5, bandY, 6, C.BAND_SHAD);
    l.hline(bx - 11, bandY + 1, 23, C.BAND_SHAD);
    l.hline(bx - 9, bandY + 1, 14, C.BAND_BASE);
    // Clean sunlit rim stripe directly below red band
    l.hline(bx - 13, bandY + 2, 27, C.HAT_BASE);
    l.hline(bx - 12, bandY + 2, 16, C.HAT_HI);
  }, C.OUT);
}

// ============================================================================
// Front & Back Crisp Chibi Renderer (Rounded Tapered Chin + Sloped Shoulders!)
// ============================================================================
function renderFrontBack(isUp, p) {
  const c = new PixelCanvas(FW, FH);
  const cx = 22;
  const by = p.bob || 0;
  const hby = p.headBob !== undefined ? p.headBob : by;
  const wide = p.stanceWide || 0;

  // --- 1. STURDY SHORT CHIBI LEGS & SANDAL JEPIT (y = 37 .. 47) ---
  const drawLeg = (side, footY, lifted) => {
    const lx = side < 0 ? (cx - 6 - wide) : (cx + 1 + wide);
    const legTop = 37 + by;
    const legH = Math.max(4, footY - legTop);
    c.layer((l) => {
      // Rolled Pangsi trouser leg (tapered nicely, crisp center gap!)
      l.rect(lx, legTop, 5, legH, C.PANTS_BASE);
      l.vline(lx, legTop, legH, side < 0 ? C.PANTS_HI : C.PANTS_BASE);
      l.vline(lx + 4, legTop, legH, C.PANTS_SHAD);
      l.hline(lx, legTop + legH - 1, 5, C.PANTS_SHAD);

      if (!lifted) {
        // Warm ankle peek + cute chunky rounded blue-strap sandal jepit!
        l.hline(lx + 1, footY, 3, C.SKIN_BASE);
        l.rect(lx, footY + 1, 5, 2, C.SANDAL_SOLE);
        l.hline(lx, footY + 2, 5, C.SANDAL_SHAD);
        if (!isUp) {
          l.px(lx + 2, footY, C.SANDAL_BLUE);
          l.px(lx + 1, footY + 1, C.SANDAL_BLUE);
          l.px(lx + 3, footY + 1, C.SANDAL_BLUE);
        } else {
          l.hline(lx, footY + 2, 5, C.SANDAL_BLUE_DK);
        }
      } else {
        l.hline(lx + 1, footY - 1, 3, C.SKIN_SHAD);
        l.rect(lx, footY, 5, 2, C.SANDAL_BLUE);
        l.hline(lx + 1, footY + 1, 3, C.SANDAL_BLUE_DK);
      }
    }, C.OUT);
  };

  drawLeg(-1, 45 + (p.lLegY || 0), Boolean(p.lFootLift));
  drawLeg(1, 45 + (p.rLegY || 0), Boolean(p.rFootLift));

  // --- 2. CHIBI ARMS (Sloped Shoulders! Back-layer or Front-layer on Strike!) ---
  const drawFrontBackArm = (side, ay, mode) => {
    c.layer((l) => {
      if (mode === 'raise') {
        // Raised cleanly outward beside ears for dynamic hoe windup!
        const ax = side < 0 ? cx - 12 : cx + 9;
        const top = 26 + by;
        l.rect(ax, top + 4, 3, 5, C.SHIRT_BASE);
        l.px(side < 0 ? ax + 3 : ax - 1, top + 7, C.SHIRT_BASE);
        l.px(side < 0 ? ax + 3 : ax - 1, top + 8, C.SHIRT_SHAD);
        l.vline(side < 0 ? ax : ax + 2, top + 4, 5, side < 0 ? C.SHIRT_HI : C.SHIRT_SHAD);
        // Cute rounded raised hand
        l.rect(ax, top + 1, 3, 3, C.SKIN_BASE);
        l.px(ax + 1, top, C.SKIN_HI);
        l.px(ax + 1, top + 1, C.SKIN_HI);
        return;
      }
      if (mode === 'strike') {
        const ax = side < 0 ? cx - 9 : cx + 6;
        const top = 33 + by;
        l.rect(ax, top + 1, 3, 3, C.SHIRT_BASE);
        l.px(side < 0 ? ax + 1 : ax, top, C.SHIRT_HI);
        // Forearms & hands thrust cleanly together in front of waist!
        const hx = side < 0 ? cx - 5 : cx + 2;
        l.rect(hx, top + 3, 3, 3, C.SKIN_BASE);
        l.px(hx + 1, top + 3, C.SKIN_HI);
        return;
      }
      // Cute naturally sloped chibi sleeve + rounded 3x3 hand (like reference worker/policeman!)
      const ax = side < 0 ? cx - 10 : cx + 7;
      const top = 30 + by + ay;
      // Sloped outer shoulder corner (inner 2px higher than outer 1px!)
      if (side < 0) {
        l.hline(ax + 1, top, 2, C.SHIRT_HI);
        l.rect(ax, top + 1, 3, 3, C.SHIRT_BASE);
        l.vline(ax, top + 1, 3, C.SHIRT_HI);
      } else {
        l.hline(ax, top, 2, C.SHIRT_BASE);
        l.rect(ax, top + 1, 3, 3, C.SHIRT_BASE);
        l.vline(ax + 2, top + 1, 3, C.SHIRT_SHAD);
      }
      l.hline(ax, top + 3, 3, C.SHIRT_SHAD);
      // Cute rounded chibi hand
      l.rect(ax, top + 4, 3, 3, C.SKIN_BASE);
      l.px(ax + 1, top + 4, C.SKIN_HI);
      l.px(ax + (side < 0 ? 0 : 2), top + 6, C.SKIN_SHAD);
    }, C.OUT);
  };

  const armsInFront = (!isUp && p.armsMode === 'strike');
  if (!armsInFront) {
    drawFrontBackArm(-1, p.lArmY || 0, p.armsMode);
    drawFrontBackArm(1, p.rArmY || 0, p.armsMode);
  }

  // --- 3. COMPACT CHIBI TORSO (Cream Baju Koko + Red Cloth + Emerald Batik Sash!) ---
  c.layer((l) => {
    const ty = 29 + by;
    // Gently tapered chibi torso (sloped shoulders -> neat waist)
    l.spanRows(ty, [
      [cx - 5, cx + 4], // ty + 0 (collar/shoulder)
      [cx - 6, cx + 5], // ty + 1
      [cx - 7, cx + 6], // ty + 2
      [cx - 7, cx + 6], // ty + 3
      [cx - 7, cx + 6], // ty + 4
      [cx - 7, cx + 6], // ty + 5
      [cx - 7, cx + 6], // ty + 6 (sash top)
      [cx - 7, cx + 6], // ty + 7 (sash mid)
      [cx - 7, cx + 6], // ty + 8 (sash bot)
    ], (x, _y, r) => {
      if (r >= 6) {
        if (r === 6) return C.SASH_HI;
        if (r === 8) return C.SASH_SHAD;
        return C.SASH_BASE;
      }
      if (r === 5) return C.SHIRT_SHAD;
      if (x >= cx + 5) return C.SHIRT_SHAD;
      if (x <= cx + 1) return C.SHIRT_HI;
      return C.SHIRT_BASE;
    });

    if (!isUp) {
      // Crisp tiny V-neck collar & 2 baju koko buttons
      l.rect(cx - 2, ty, 4, 2, C.SKIN_BASE);
      l.px(cx - 1, ty, C.SKIN_HI);
      l.px(cx - 2, ty + 1, C.COLLAR);
      l.px(cx + 1, ty + 1, C.COLLAR);
      l.px(cx, ty + 2, C.COLLAR);
      l.px(cx, ty + 4, C.COLLAR);
      // Red village cloth draped neatly over left shoulder
      l.rect(cx - 6, ty + 1, 3, 5, C.SCARF_BASE);
      l.vline(cx - 6, ty + 1, 4, C.SCARF_HI);
      l.hline(cx - 6, ty + 5, 3, C.SCARF_SHAD);
    } else {
      l.rect(cx - 6, ty + 1, 3, 4, C.SCARF_SHAD);
      l.vline(cx - 5, ty + 1, 3, C.SCARF_BASE);
      l.hline(cx - 5, ty + 3, 10, C.SHIRT_SHAD);
    }

    // Gold batik dots along emerald waist sash
    l.px(cx - 4, ty + 7, C.SASH_GOLD);
    l.px(cx, ty + 7, C.SASH_GOLD);
    l.px(cx + 4, ty + 7, C.SASH_GOLD);
  }, C.OUT);

  // Cute swaying green batik sash tail on hip
  const sw = p.sashSway || 0;
  const tailX = isUp ? (cx - 6 + sw) : (cx + 3 + sw);
  c.layer((l) => {
    const sy = 37 + by;
    l.rect(tailX, sy, 3, 3, C.SASH_BASE);
    l.px(tailX, sy, C.SASH_HI);
    l.px(tailX + 1, sy + 1, C.SASH_GOLD);
    l.hline(tailX, sy + 2, 3, C.SASH_SHAD);
  }, C.OUT);

  if (armsInFront) {
    drawFrontBackArm(-1, 0, 'strike');
    drawFrontBackArm(1, 0, 'strike');
  }

  // --- 4. BIG ADORABLE ROUNDED CHIBI HEAD (Smooth Tapered Chin + Cute Protruding Ears!) ---
  c.layer((l) => {
    const hy = 16 + hby;

    // Cute protruding rounded ears on both sides (EXACT reference signature!)
    l.spanRows(hy + 5, [
      [cx - 11, cx - 10],
      [cx - 11, cx - 10],
      [cx - 11, cx - 10],
      [cx - 10, cx - 10],
    ], (x, _y, r) => (r === 0 ? C.SKIN_HI : (r >= 2 && x === cx - 10 ? C.SKIN_SHAD : C.SKIN_BASE)));
    l.spanRows(hy + 5, [
      [cx + 9, cx + 10],
      [cx + 9, cx + 10],
      [cx + 9, cx + 10],
      [cx + 9, cx + 9],
    ], (x, _y, r) => (r === 0 ? C.SKIN_HI : (r >= 2 && x === cx + 9 ? C.SKIN_SHAD : C.SKIN_BASE)));

    // Smooth Softly Rounded Chibi Head with Genuine Tapered Chin (ZERO square bottom corners!)
    const headSpans = [
      [cx - 8, cx + 7], // hy + 0 (under hat brim)
      [cx - 9, cx + 8], // hy + 1
      [cx - 9, cx + 8], // hy + 2
      [cx - 9, cx + 8], // hy + 3
      [cx - 9, cx + 8], // hy + 4
      [cx - 9, cx + 8], // hy + 5
      [cx - 9, cx + 8], // hy + 6
      [cx - 9, cx + 8], // hy + 7
      [cx - 9, cx + 8], // hy + 8 (full cute round cheeks)
      [cx - 8, cx + 7], // hy + 9 (gentle curve inward!)
      [cx - 7, cx + 6], // hy + 10 (soft jawline curve!)
      [cx - 5, cx + 4], // hy + 11 (adorable rounded chibi chin!)
      [cx - 3, cx + 2], // hy + 12 (chin tip)
    ];

    l.spanRows(hy, headSpans, (x, _y, r) => {
      if (isUp) {
        if (r === 12) return C.SKIN_SHAD;
        if (r >= 10) return C.HAIR_SHAD;
        if (r === 2 && x >= cx - 5 && x <= cx + 4) return C.HAIR_HI;
        if (r === 3 && x >= cx - 3 && x <= cx + 2) return C.HAIR_HI;
        return C.HAIR_BASE;
      }
      // Clean flat sunlit face with subtle bottom chin contour shade
      if (r >= 11) return C.SKIN_SHAD;
      if (r >= 3 && r <= 8 && x >= cx - 7 && x <= cx + 5) return C.SKIN_HI;
      return C.SKIN_BASE;
    });

    if (!isUp) {
      // Smooth dark Indonesian hair framing forehead & temples
      l.rect(cx - 8, hy, 16, 2, C.HAIR_BASE);
      l.hline(cx - 6, hy + 1, 10, C.HAIR_HI);
      l.rect(cx - 9, hy + 1, 2, 5, C.HAIR_BASE);
      l.rect(cx + 7, hy + 1, 2, 5, C.HAIR_BASE);
      // Cute center hair bang tuft curving neatly onto forehead!
      l.rect(cx - 2, hy + 2, 4, 1, C.HAIR_BASE);
      l.px(cx - 1, hy + 3, C.HAIR_BASE);
      l.px(cx, hy + 3, C.HAIR_SHAD);

      // Iconic Reference Chibi Eyebrows (clean 1px skin gap above eyes!) + Crisp 3x3 Eyes!
      if (p.blink) {
        l.hline(cx - 7, hy + 6, 3, C.EYE);
        l.hline(cx + 4, hy + 6, 3, C.EYE);
        l.hline(cx - 7, hy + 3, 3, C.HAIR_BASE);
        l.hline(cx + 4, hy + 3, 3, C.HAIR_BASE);
      } else {
        if (p.determined) {
          l.hline(cx - 7, hy + 3, 2, C.HAIR_SHAD); l.px(cx - 5, hy + 4, C.HAIR_SHAD);
          l.hline(cx + 5, hy + 3, 2, C.HAIR_SHAD); l.px(cx + 4, hy + 4, C.HAIR_SHAD);
        } else {
          l.hline(cx - 7, hy + 3, 3, C.HAIR_BASE);
          l.hline(cx + 4, hy + 3, 3, C.HAIR_BASE);
        }
        // Left & right crisp 3x3 eyes with bright upper-left white sparkle!
        l.rect(cx - 7, hy + 5, 3, 3, C.EYE);
        l.px(cx - 7, hy + 5, C.WHITE);
        l.rect(cx + 4, hy + 5, 3, 3, C.EYE);
        l.px(cx + 4, hy + 5, C.WHITE);
      }

      // Soft warm rosy cheek blushes directly beneath outer eye edges
      l.hline(cx - 8, hy + 8, 2, C.BLUSH);
      l.hline(cx + 6, hy + 8, 2, C.BLUSH);

      // Clean cute minimal warm chibi mouth (EXACT reference simplicity!)
      l.hline(cx - 1, hy + 10, 2, C.MOUTH);
    }
  }, C.OUT);

  // --- 5. WIDE CLEAN WOVEN BAMBOO CAPING ---
  drawChibiCaping(c, cx, 6 + hby, p.hatTilt || 0);

  return c.withGroundShadow(cx, 48, 9 + wide, 2.4);
}

// ============================================================================
// Side View Crisp Chibi Renderer (Soft Rounded Side Head + Tapered Chin!)
// ============================================================================
function renderSide(isLeft, p) {
  const sc = new PixelCanvas(FW, FH);
  const cx = 22;
  const by = p.bob || 0;
  const hby = p.headBob !== undefined ? p.headBob : by;
  const lean = p.leanX || 0;

  // --- 1. FAR/BACK CHIBI ARM ---
  if (!p.armsMode) {
    const bax = cx + 2 + lean + (p.backArmX || 0);
    const bay = 30 + by + (p.backArmY || 0);
    sc.layer((l) => {
      l.rect(bax, bay, 3, 4, C.SHIRT_SHAD);
      l.rect(bax, bay + 4, 3, 3, C.SKIN_SHAD);
    }, C.OUT);
  }

  // --- 2. BACK & FRONT CHIBI LEGS + SANDAL JEPIT ---
  const drawSideLeg = (legX, footLift, isBack) => {
    const pCol = isBack ? C.PANTS_SHAD : C.PANTS_BASE;
    const pHi = isBack ? C.PANTS_BASE : C.PANTS_HI;
    const kCol = isBack ? C.SKIN_SHAD : C.SKIN_BASE;
    const sole = isBack ? C.SANDAL_SHAD : C.SANDAL_SOLE;
    const strap = isBack ? C.SANDAL_BLUE_DK : C.SANDAL_BLUE;
    const fy = 45 - (footLift ? 2 : 0);
    const legTop = 37 + by;
    const legH = Math.max(4, fy - legTop);

    sc.layer((l) => {
      l.rect(legX, legTop, 5, legH, pCol);
      l.vline(legX + 3, legTop, legH, pHi);
      l.hline(legX, legTop + legH - 1, 5, C.PANTS_SHAD);
      l.rect(legX + 1, fy, 4, 1, kCol);
      l.rect(legX, fy + 1, 6, 2, sole);
      l.hline(legX, fy + 2, 6, C.SANDAL_BLUE_DK);
      l.px(legX + 3, fy, strap);
      l.px(legX + 4, fy + 1, strap);
    }, C.OUT);
  };

  drawSideLeg(cx - 2 + (p.backLegX || 0), Boolean(p.backFootLift), true);
  drawSideLeg(cx - 2 + (p.frontLegX || 0), Boolean(p.frontFootLift), false);

  // --- 3. TRAILING GREEN BATIK SASH TAIL ---
  const sw = p.sashSway || 0;
  sc.layer((l) => {
    const tx = cx - 7 + lean + sw;
    const sy = 36 + by;
    l.rect(tx, sy, 3, 4, C.SASH_BASE);
    l.vline(tx, sy, 3, C.SASH_SHAD);
    l.px(tx + 1, sy + 2, C.SASH_GOLD);
  }, C.OUT);

  // --- 4. COMPACT CHIBI SIDE TORSO (Sloped Shoulders + Red Cloth + Batik Belt!) ---
  sc.layer((l) => {
    const tx = cx - 5 + lean;
    const ty = 29 + by;
    l.spanRows(ty, [
      [tx + 1, tx + 9],  // ty + 0 (sloped collar)
      [tx,     tx + 10], // ty + 1
      [tx,     tx + 10], // ty + 2
      [tx,     tx + 10], // ty + 3
      [tx,     tx + 10], // ty + 4
      [tx,     tx + 10], // ty + 5
      [tx,     tx + 10], // ty + 6 (sash)
      [tx,     tx + 10], // ty + 7 (sash)
      [tx,     tx + 10], // ty + 8 (sash)
    ], (x, _y, r) => {
      if (r >= 6) return r === 6 ? C.SASH_HI : (r === 8 ? C.SASH_SHAD : C.SASH_BASE);
      if (r === 5 || x === tx) return C.SHIRT_SHAD;
      if (x >= tx + 3) return C.SHIRT_HI;
      return C.SHIRT_BASE;
    });
    // Button dots on front edge
    l.px(tx + 9, ty + 2, C.COLLAR);
    l.px(tx + 9, ty + 4, C.COLLAR);
    // Red village cloth draped cleanly across front upper collar/chest (no split!)
    l.rect(tx + 5, ty + 1, 4, 3, C.SCARF_BASE);
    l.hline(tx + 6, ty + 1, 3, C.SCARF_HI);
    l.hline(tx + 5, ty + 3, 4, C.SCARF_SHAD);
    // Gold batik dots
    l.px(tx + 3, ty + 7, C.SASH_GOLD);
    l.px(tx + 8, ty + 7, C.SASH_GOLD);
  }, C.OUT);

  // --- 5. BIG ADORABLE ROUNDED CHIBI SIDE HEAD (Tapered Chin + Curved Back Hair!) ---
  sc.layer((l) => {
    const hx = cx - 8 + lean;
    const hy = 16 + hby;

    const sideHeadSpans = [
      [hx + 1, hx + 14], // hy + 0 (under hat)
      [hx,     hx + 15], // hy + 1
      [hx,     hx + 15], // hy + 2
      [hx,     hx + 15], // hy + 3
      [hx,     hx + 15], // hy + 4
      [hx,     hx + 15], // hy + 5
      [hx,     hx + 15], // hy + 6
      [hx,     hx + 15], // hy + 7
      [hx,     hx + 15], // hy + 8 (soft cute cheek)
      [hx + 1, hx + 14], // hy + 9 (gentle chin & nape curve!)
      [hx + 2, hx + 13], // hy + 10 (rounded chibi jaw!)
      [hx + 4, hx + 12], // hy + 11 (soft chin!)
      [hx + 6, hx + 10], // hy + 12
    ];

    l.spanRows(hy, sideHeadSpans, (x, _y, r) => {
      if (r >= 11) return C.SKIN_SHAD;
      if (r >= 3 && r <= 8 && x >= hx + 6 && x <= hx + 14) return C.SKIN_HI;
      return C.SKIN_BASE;
    });

    // Smooth curved dark-brown hair (back dome + neat forehead fringe, respects tapered nape!)
    l.spanRows(hy, [
      [hx + 1, hx + 13], // hy + 0
      [hx,     hx + 14], // hy + 1
      [hx,     hx + 8],  // hy + 2
      [hx,     hx + 7],  // hy + 3
      [hx,     hx + 7],  // hy + 4
      [hx,     hx + 5],  // hy + 5 (carved cleanly around ear)
      [hx,     hx + 5],  // hy + 6
      [hx,     hx + 5],  // hy + 7
      [hx,     hx + 6],  // hy + 8
      [hx + 1, hx + 6],  // hy + 9
      [hx + 2, hx + 5],  // hy + 10
    ], (x, _y, r) => {
      if (r >= 9) return C.HAIR_SHAD;
      if (r === 1 && x >= hx + 3 && x <= hx + 10) return C.HAIR_HI;
      return C.HAIR_BASE;
    });
    // Cute tiny front bang lock
    l.hline(hx + 11, hy + 1, 2, C.HAIR_BASE);

    // Cute rounded ear nestled cleanly in hair side
    l.rect(hx + 5, hy + 5, 3, 4, C.SKIN_BASE);
    l.px(hx + 6, hy + 5, C.SKIN_HI);
    l.px(hx + 6, hy + 7, C.SKIN_SHAD);

    // Iconic Reference Chibi Side Eye (clean 1px brow gap!) + Blush + Smile
    if (p.blink) {
      l.hline(hx + 11, hy + 6, 3, C.EYE);
      l.hline(hx + 11, hy + 3, 3, C.HAIR_BASE);
    } else {
      if (p.determined) {
        l.px(hx + 11, hy + 3, C.HAIR_SHAD);
        l.hline(hx + 12, hy + 4, 2, C.HAIR_SHAD);
      } else {
        l.hline(hx + 11, hy + 3, 3, C.HAIR_BASE);
      }
      l.rect(hx + 11, hy + 5, 3, 3, C.EYE);
      l.px(hx + 11, hy + 5, C.WHITE);
    }
    l.hline(hx + 10, hy + 8, 2, C.BLUSH);
    l.hline(hx + 12, hy + 10, 2, C.MOUTH);
  }, C.OUT);

  // --- 6. FRONT CHIBI ARM (Sloped Sleeve + Rounded Hand, Cleanly Below Collar!) ---
  sc.layer((l) => {
    if (p.armsMode === 'raise') {
      const ax = cx - 4 + lean;
      const ay = 25 + by;
      l.rect(ax, ay + 4, 3, 5, C.SHIRT_HI);
      l.vline(ax, ay + 4, 5, C.SHIRT_SHAD);
      l.rect(ax, ay + 1, 3, 3, C.SKIN_BASE);
      l.px(ax + 1, ay, C.SKIN_HI);
    } else if (p.armsMode === 'strike') {
      const ax = cx + 1 + lean;
      const ay = 31 + by;
      l.rect(ax, ay, 5, 4, C.SHIRT_HI);
      l.hline(ax, ay + 3, 5, C.SHIRT_SHAD);
      l.rect(ax + 5, ay + 2, 3, 3, C.SKIN_BASE);
      l.px(ax + 6, ay + 2, C.SKIN_HI);
    } else {
      const ax = cx - 2 + lean + (p.frontArmX || 0);
      const ay = 31 + by + (p.frontArmY || 0);
      const handShift = Math.round((p.frontArmX || 0) * 0.35);
      l.hline(ax + 1, ay, 2, C.SHIRT_HI);
      l.rect(ax, ay + 1, 4, 3, C.SHIRT_HI);
      l.vline(ax, ay + 1, 3, C.SHIRT_SHAD);
      l.hline(ax, ay + 3, 4, C.SHIRT_SHAD);
      l.rect(ax + handShift, ay + 4, 3, 3, C.SKIN_BASE);
      l.px(ax + handShift + 1, ay + 4, C.SKIN_HI);
      l.px(ax + handShift, ay + 6, C.SKIN_SHAD);
    }
  }, C.OUT);

  // --- 7. WIDE CLEAN WOVEN BAMBOO CAPING ---
  drawChibiCaping(sc, cx + lean, 6 + hby, p.hatTilt || 0);

  const finalC = new PixelCanvas(FW, FH);
  finalC.blit(sc, 0, 0, isLeft);
  return finalC.withGroundShadow(cx, 48, 9, 2.4);
}

// ============================================================================
// Generate All 52 Frames: 4-Frame Idle, 6-Frame Walk, 3-Frame Hoe!
// ============================================================================
function generateAllPemudaSprites() {
  const dirs = ['down', 'left', 'right', 'up'];

  const idlePoses = [
    { bob: 0, headBob: 0, sashSway: 0, blink: false },
    { bob: 0, headBob: 1, lArmY: 1, rArmY: 1, frontArmY: 1, backArmY: 1, sashSway: 0, blink: false },
    { bob: 0, headBob: 0, sashSway: 1, blink: true },
    { bob: 0, headBob: 0, sashSway: 1, hatTilt: 0.5, blink: false },
  ];

  const walkFrontBackPoses = [
    { bob: 0,  headBob: 0,  lLegY: 1,  rLegY: -1, lFootLift: false, rFootLift: false, lArmY: -1, rArmY: 1,  sashSway: -1, hatTilt: -0.6 },
    { bob: -1, headBob: -1, lLegY: 1,  rLegY: -2, lFootLift: false, rFootLift: true,  lArmY: -2, rArmY: 1,  sashSway: -1, hatTilt: -0.8 },
    { bob: -1, headBob: 0,  lLegY: 0,  rLegY: -1, lFootLift: false, rFootLift: true,  lArmY: -1, rArmY: 0,  sashSway: 0,  hatTilt: 0    },
    { bob: 0,  headBob: 0,  lLegY: -1, rLegY: 1,  lFootLift: false, rFootLift: false, lArmY: 1,  rArmY: -1, sashSway: 1,  hatTilt: 0.6  },
    { bob: -1, headBob: -1, lLegY: -2, rLegY: 1,  lFootLift: true,  rFootLift: false, lArmY: 1,  rArmY: -2, sashSway: 1,  hatTilt: 0.8  },
    { bob: -1, headBob: 0,  lLegY: -1, rLegY: 0,  lFootLift: true,  rFootLift: false, lArmY: 0,  rArmY: -1, sashSway: 0,  hatTilt: 0    },
  ];

  const walkSidePoses = [
    { bob: 0,  headBob: 0,  leanX: 1, backLegX: -3, frontLegX: 3,  backFootLift: false, frontFootLift: false, frontArmX: -3, backArmX: 3,  sashSway: -1, hatTilt: 0.6 },
    { bob: -1, headBob: -1, leanX: 1, backLegX: -2, frontLegX: 2,  backFootLift: true,  frontFootLift: false, frontArmX: -2, backArmX: 2,  sashSway: -2, hatTilt: 0.8 },
    { bob: -1, headBob: 0,  leanX: 0, backLegX: 0,  frontLegX: 0,  backFootLift: true,  frontFootLift: false, frontArmX: 0,  backArmX: 0,  sashSway: -1, hatTilt: 0   },
    { bob: 0,  headBob: 0,  leanX: 1, backLegX: 3,  frontLegX: -3, backFootLift: false, frontFootLift: false, frontArmX: 3,  backArmX: -3, sashSway: -1, hatTilt: 0.6 },
    { bob: -1, headBob: -1, leanX: 1, backLegX: 2,  frontLegX: -2, backFootLift: false, frontFootLift: true,  frontArmX: 2,  backArmX: -2, sashSway: -2, hatTilt: 0.8 },
    { bob: -1, headBob: 0,  leanX: 0, backLegX: 0,  frontLegX: 0,  backFootLift: false, frontFootLift: true,  frontArmX: 0,  backArmX: 0,  sashSway: -1, hatTilt: 0   },
  ];

  const hoeFrontBackPoses = [
    { bob: -1, headBob: -1, armsMode: 'raise',  stanceWide: 1, sashSway: 1,  hatTilt: 0,    determined: true  },
    { bob: 1,  headBob: 2,  armsMode: 'strike', stanceWide: 1, sashSway: -2, hatTilt: 0,    determined: true  },
    { bob: 0,  headBob: 0,  lArmY: 1, rArmY: 1, stanceWide: 0, sashSway: -1, hatTilt: 0,    determined: false },
  ];

  const hoeSidePoses = [
    { bob: -1, headBob: -1, leanX: -1, armsMode: 'raise',  backLegX: -2, frontLegX: 2, sashSway: 1,  hatTilt: -1.5, determined: true  },
    { bob: 1,  headBob: 2,  leanX: 2,  armsMode: 'strike', backLegX: -3, frontLegX: 4, backFootLift: true, sashSway: -2, hatTilt: 1.5, determined: true },
    { bob: 0,  headBob: 1,  leanX: 1,  frontArmX: 2, backArmX: -1, backLegX: -1, frontLegX: 2, sashSway: -1, hatTilt: 0.5, determined: false },
  ];

  const walkSheet = new PixelCanvas(FW * 6, FH * 4);

  dirs.forEach((dir, rowIdx) => {
    const isSide = (dir === 'left' || dir === 'right');
    const isUp = (dir === 'up');
    const isLeft = (dir === 'left');

    idlePoses.forEach((p, i) => {
      const frame = isSide ? renderSide(isLeft, p) : renderFrontBack(isUp, p);
      frame.savePNG(`sprites/petani/idle_${dir}_${i}.png`);
    });

    const wPoses = isSide ? walkSidePoses : walkFrontBackPoses;
    wPoses.forEach((p, i) => {
      const frame = isSide ? renderSide(isLeft, p) : renderFrontBack(isUp, p);
      frame.savePNG(`sprites/petani/walk_${dir}_${i}.png`);
      walkSheet.blit(frame, i * FW, rowIdx * FH);
    });

    const hPoses = isSide ? hoeSidePoses : hoeFrontBackPoses;
    hPoses.forEach((p, i) => {
      const frame = isSide ? renderSide(isLeft, p) : renderFrontBack(isUp, p);
      frame.savePNG(`sprites/petani/hoe_${dir}_${i}.png`);
    });
  });

  walkSheet.savePNG('sprites/petani/petani_sheet_clean.png');
}

console.log('Generating Polished Cute Chibi Pemuda Desa Sprites (44x52 @ 3x = 132x156)...');
generateAllPemudaSprites();
console.log('Done! Polished Cute Chibi Pemuda Desa sprites generated.');
