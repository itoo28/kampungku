/**
 * Kampungku — Living Village Inhabitants Sprite Generator
 *   - 4 Chibi Indonesian Village Resident NPCs (FULL 4-DIRECTIONAL SPRITE SHEETS!)
 *     Each sheet: 5 cols (idle + 4-frame walk) x 4 rows (down, left, right, up)
 *     Frame size: 36x44 @ 3x = 108x132 px -> Sheet size: 540x528 px
 *     Exact 1:1 chibi style & 4-directional rig match with Petani!
 *   - 4 Rural Village Animals (SCALE = 2, 2 frames each: idle/stand & walk/peck)
 *     Ayam Kampung Coklat, Ayam Kampung Putih, Bebek Sawah Jawa, & Kucing Kampung!
 *
 * Run: node tools/generate_village_life_sprites.js
 */

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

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
      const sa = a / 255, da = this.data[idx + 3] / 255;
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

  hline(x, y, len, hex) { for (let dx = 0; dx < len; dx++) this.px(x + dx, y, hex); }
  vline(x, y, len, hex) { for (let dy = 0; dy < len; dy++) this.px(x, y + dy, hex); }

  ellipse(cx, cy, rx, ry, hex) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const nx = (x - cx) / rx, ny = (y - cy) / ry;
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

  blit(other, ox = 0, oy = 0, flipH = false) {
    for (let y = 0; y < other.h; y++) {
      for (let x = 0; x < other.w; x++) {
        const rgba = other.getPx(x, y);
        if (rgba[3] > 0) {
          const dx = flipH ? (other.w - 1 - x) : x;
          this.px(ox + dx, oy + y, rgba);
        }
      }
    }
  }

  savePNG(filePath, scale = 3) {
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

// Shared Warm Earthy Chibi Skin & Rural Clothes Palette
const CH = {
  OUT: '#241414',
  WHITE: '#ffffff',
  SKIN_HI: '#f9d4b2',
  SKIN_BASE: '#eeb98b',
  SKIN_SHAD: '#d49266',
  BLUSH: '#eb8d82',
  MOUTH: '#bf5a49',
  EYE: '#1d1014',

  HAIR_HI: '#47342c',
  HAIR_BASE: '#291e1a',
  HAIR_SHAD: '#1a1210',
  PECI_HI: '#3b373d',
  PECI_BASE: '#222026',
  PECI_SHAD: '#141317',

  BATIK_HI: '#b57b4e',
  BATIK_BASE: '#8c5835',
  BATIK_SHAD: '#633c23',
  BATIK_GOLD: '#dfc074',

  KEBAYA_HI: '#7d9460',
  KEBAYA_BASE: '#5d7545',
  KEBAYA_SHAD: '#425730',

  CREAM_HI: '#f5eedc',
  CREAM_BASE: '#e3d8be',
  CREAM_SHAD: '#c2b497',

  SARUNG_HI: '#68915c',
  SARUNG_BASE: '#496e43',
  SARUNG_SHAD: '#314d2e',

  VEST_HI: '#c96f53',
  VEST_BASE: '#a65038',
  VEST_SHAD: '#7a3725',

  PANTS_HI: '#5e554d',
  PANTS_BASE: '#423c37',
  PANTS_SHAD: '#2b2724',

  SHORTS_HI: '#5b7c99',
  SHORTS_BASE: '#425e78',
  SHORTS_SHAD: '#2c4154',

  KHAKI_HI: '#a68d68',
  KHAKI_BASE: '#856e4d',
  KHAKI_SHAD: '#614f36',

  SHOE_HI: '#594234',
  SHOE_BASE: '#38281f',
  SHOE_SHAD: '#241913',

  BAMB_HI: '#d9be7c',
  BAMB_BASE: '#b59859',
  BAMB_SHAD: '#876e3d',
};

const FW = 36;
const FH = 44;

function getSleeveCols(variant) {
  return {
    pak_rt: [CH.BATIK_HI, CH.BATIK_BASE, CH.BATIK_SHAD],
    ibu_desa: [CH.KEBAYA_HI, CH.KEBAYA_BASE, CH.KEBAYA_SHAD],
    pemuda: [CH.CREAM_HI, CH.CREAM_BASE, CH.CREAM_SHAD],
    bocah: [CH.CREAM_HI, CH.CREAM_BASE, CH.CREAM_SHAD],
  }[variant];
}

function getPantsCols(variant) {
  if (variant === 'pak_rt') return [CH.PANTS_HI, CH.PANTS_BASE, CH.PANTS_SHAD];
  if (variant === 'pemuda') return [CH.KHAKI_HI, CH.KHAKI_BASE, CH.KHAKI_SHAD];
  return [CH.SHORTS_HI, CH.SHORTS_BASE, CH.SHORTS_SHAD];
}

// ============================================================================
// PART A1: FRONT (down) & BACK (up) 4-DIRECTIONAL CHIBI VILLAGER RENDERER
// ============================================================================
function renderVillagerFrontBack(variant, isUp, p) {
  const c = new PixelCanvas(FW, FH);
  const cx = 18;
  const isKid = variant === 'bocah';
  const kidShift = isKid ? 2 : 0;
  const by = (p.bob || 0) + kidShift;
  const hby = (p.headBob !== undefined ? p.headBob : (p.bob || 0)) + kidShift;

  // 0. Back hair drape behind shoulders (Bu Dewi facing front)
  if (variant === 'ibu_desa' && !isUp) {
    c.layer((l) => {
      l.ellipse(cx + 9, 13 + hby, 4.0, 3.8, CH.HAIR_BASE);
      l.px(cx + 9, 11 + hby, CH.HAIR_HI);
      l.px(cx + 7, 13 + hby, CH.BATIK_GOLD);
      l.spanRows(16 + hby, [
        [cx - 10, cx + 9],
        [cx - 10, cx + 9],
        [cx - 9,  cx + 8],
        [cx - 9,  cx + 8],
        [cx - 8,  cx + 7],
      ], CH.HAIR_SHAD);
    }, CH.OUT);
  }

  // 1. Sturdy Short Chibi Legs & Sandals / Shoes (with genuine stride!)
  if (variant === 'ibu_desa') {
    const lFootY = 38 + (p.lLegY || 0);
    const rFootY = 38 + (p.rLegY || 0);
    const sway = (p.lLegY || 0) < 0 ? -1 : ((p.rLegY || 0) < 0 ? 1 : 0);
    c.layer((l) => {
      // Stepping feet peeking below batik skirt
      l.rect(cx - 5, lFootY, 4, p.lFootLift ? 1 : 2, p.lFootLift ? CH.SHOE_SHAD : CH.SHOE_BASE);
      l.rect(cx + 1, rFootY, 4, p.rFootLift ? 1 : 2, p.rFootLift ? CH.SHOE_SHAD : CH.SHOE_BASE);
      // Wrapped batik kain skirt
      const sy = 31 + by;
      l.rect(cx - 7 + sway, sy, 14, 7, CH.BATIK_BASE);
      l.vline(cx - 7 + sway, sy, 7, CH.BATIK_HI);
      l.vline(cx + 6 + sway, sy, 7, CH.BATIK_SHAD);
      for (let bx = cx - 5 + sway; bx <= cx + 4 + sway; bx += 3) {
        l.px(bx, sy + 2, CH.BATIK_GOLD);
        l.px(bx + 1, sy + 5, CH.BATIK_GOLD);
      }
    }, CH.OUT);
  } else {
    const [pHi, pBase, pShad] = getPantsCols(variant);
    const drawLeg = (side, footOffY, lifted) => {
      const lx = side < 0 ? (cx - 6) : (cx + 1);
      const legTop = (isKid ? 30 : 31) + by;
      const footY = 38 + footOffY;
      const legH = Math.max(4, footY - legTop);
      c.layer((l) => {
        l.rect(lx, legTop, 5, legH, pBase);
        l.vline(lx, legTop, legH, side < 0 ? pHi : pBase);
        l.vline(lx + 4, legTop, legH, pShad);
        if (variant === 'pemuda' || variant === 'bocah') {
          l.rect(lx + 1, footY - 2, 3, 2, lifted ? CH.SKIN_SHAD : CH.SKIN_BASE);
          l.rect(lx, footY, 5, 2, lifted ? CH.SHOE_SHAD : CH.SHOE_BASE);
          if (!lifted && !isUp) l.hline(lx + 1, footY, 3, CH.SHOE_HI);
        } else {
          l.rect(lx, footY - 1, 5, lifted ? 2 : 3, lifted ? CH.SHOE_SHAD : CH.SHOE_BASE);
          if (!lifted && !isUp) l.hline(lx + 1, footY - 1, 3, CH.SHOE_HI);
          l.hline(lx, footY + (lifted ? 0 : 1), 5, CH.SHOE_SHAD);
        }
      }, CH.OUT);
    };
    drawLeg(-1, p.lLegY || 0, Boolean(p.lFootLift));
    drawLeg(1, p.rLegY || 0, Boolean(p.rFootLift));
  }

  // 2. Sloped Swinging Chibi Arms
  const [slHi, slBase, slShad] = getSleeveCols(variant);
  for (const side of [-1, 1]) {
    const ax = side < 0 ? (cx - 10) : (cx + 7);
    const armY = side < 0 ? (p.lArmY || 0) : (p.rArmY || 0);
    const ay = 24 + by + armY;
    c.layer((l) => {
      if (side < 0) {
        l.hline(ax + 1, ay, 2, slHi);
        l.rect(ax, ay + 1, 3, 3, slBase);
        l.vline(ax, ay + 1, 3, slHi);
      } else {
        l.hline(ax, ay, 2, slBase);
        l.rect(ax, ay + 1, 3, 3, slBase);
        l.vline(ax + 2, ay + 1, 3, slShad);
      }
      l.rect(ax, ay + 4, 3, 3, CH.SKIN_BASE);
      l.px(ax + 1, ay + 4, CH.SKIN_HI);
      l.px(ax + (side < 0 ? 0 : 2), ay + 6, CH.SKIN_SHAD);
    }, CH.OUT);
  }

  // 3. Compact Chibi Torso (Distinct Front & Back Details!)
  c.layer((l) => {
    const ty = 23 + by;
    const rows = isKid ? [
      [cx - 5, cx + 4], [cx - 6, cx + 5], [cx - 6, cx + 5], [cx - 6, cx + 5],
      [cx - 6, cx + 5], [cx - 6, cx + 5], [cx - 6, cx + 5],
    ] : [
      [cx - 5, cx + 4], [cx - 6, cx + 5], [cx - 7, cx + 6], [cx - 7, cx + 6],
      [cx - 7, cx + 6], [cx - 7, cx + 6], [cx - 7, cx + 6], [cx - 7, cx + 6], [cx - 7, cx + 6],
    ];

    if (variant === 'pak_rt') {
      l.spanRows(ty, rows, (x, _y, r) => {
        if (r >= 7) return r === 7 ? CH.PANTS_BASE : CH.PANTS_SHAD;
        if (x >= cx + 5) return CH.BATIK_SHAD;
        if (x <= cx - 2) return CH.BATIK_HI;
        return CH.BATIK_BASE;
      });
      if (!isUp) {
        l.vline(cx - 1, ty, 7, CH.BATIK_SHAD);
        l.rect(cx - 1, ty + 7, 2, 1, CH.BATIK_GOLD);
      }
      for (const [bx, by2] of [[cx - 5, ty + 3], [cx - 3, ty + 5], [cx + 2, ty + 3], [cx + 4, ty + 5]]) {
        l.px(bx, by2, CH.BATIK_GOLD);
      }
    } else if (variant === 'ibu_desa') {
      l.spanRows(ty, rows, (x, _y, r) => {
        if (r >= 7) return CH.BATIK_SHAD;
        if (x >= cx + 5) return CH.KEBAYA_SHAD;
        if (x <= cx - 2) return CH.KEBAYA_HI;
        return CH.KEBAYA_BASE;
      });
      if (!isUp) {
        l.vline(cx - 1, ty + 1, 6, CH.CREAM_HI);
        l.vline(cx, ty + 1, 6, CH.CREAM_BASE);
      } else {
        l.hline(cx - 5, ty + 3, 10, CH.KEBAYA_SHAD);
      }
    } else if (variant === 'pemuda') {
      l.spanRows(ty, rows, (x, _y, r) => {
        if (r >= 7) return CH.KHAKI_SHAD;
        if (x >= cx + 5) return CH.CREAM_SHAD;
        if (x <= cx - 2) return CH.CREAM_HI;
        return CH.CREAM_BASE;
      });
      // Diagonal folded green village sarung (front left-to-right, back mirrored cleanly!)
      for (let r = 0; r < 7; r++) {
        const sx = isUp ? (cx + 2 - Math.floor(r * 0.7)) : (cx - 5 + Math.floor(r * 0.7));
        l.rect(sx, ty + r, 4, 1, r % 2 === 0 ? CH.SARUNG_HI : CH.SARUNG_BASE);
        l.px(sx + 3, ty + r, CH.SARUNG_SHAD);
      }
    } else {
      l.spanRows(ty, rows, (x, _y, _r) => {
        if (!isUp && x >= cx - 2 && x <= cx + 1) return CH.CREAM_HI;
        if (x >= cx + 4) return CH.VEST_SHAD;
        if (x <= cx - 3) return CH.VEST_HI;
        return CH.VEST_BASE;
      });
    }
  }, CH.OUT);

  // Bu Dewi's woven bamboo market bakul basket (visible neatly on right hip in front & back!)
  if (variant === 'ibu_desa') {
    const bx = isUp ? (cx - 11) : (cx + 4);
    const basketBob = (p.rArmY || 0);
    c.layer((l) => {
      l.rect(bx, 27 + by + basketBob, 8, 6, CH.BAMB_BASE);
      l.hline(bx, 27 + by + basketBob, 8, CH.BAMB_HI);
      l.hline(bx, 32 + by + basketBob, 8, CH.BAMB_SHAD);
      l.px(bx + 2, 26 + by + basketBob, CH.KEBAYA_HI);
      l.px(bx + 4, 26 + by + basketBob, CH.VEST_HI);
      l.px(bx + 6, 26 + by + basketBob, CH.BATIK_GOLD);
    }, CH.OUT);
  }

  // 4. Big Adorable Rounded Chibi Head (Front face vs Full Back of Head!)
  c.layer((l) => {
    const hy = 10 + hby;
    // Cute protruding ears
    l.spanRows(hy + 5, [
      [cx - 11, cx - 10], [cx - 11, cx - 10], [cx - 11, cx - 10], [cx - 10, cx - 10],
    ], (x, _y, r) => (r === 0 ? CH.SKIN_HI : (r >= 2 && x === cx - 10 ? CH.SKIN_SHAD : CH.SKIN_BASE)));
    l.spanRows(hy + 5, [
      [cx + 9, cx + 10], [cx + 9, cx + 10], [cx + 9, cx + 10], [cx + 9, cx + 9],
    ], (x, _y, r) => (r === 0 ? CH.SKIN_HI : (r >= 2 && x === cx + 9 ? CH.SKIN_SHAD : CH.SKIN_BASE)));

    l.spanRows(hy, [
      [cx - 8, cx + 7], [cx - 9, cx + 8], [cx - 9, cx + 8], [cx - 9, cx + 8],
      [cx - 9, cx + 8], [cx - 9, cx + 8], [cx - 9, cx + 8], [cx - 9, cx + 8],
      [cx - 9, cx + 8], [cx - 8, cx + 7], [cx - 7, cx + 6], [cx - 5, cx + 4], [cx - 3, cx + 2],
    ], (x, _y, r) => {
      if (isUp) {
        if (r === 12) return CH.SKIN_SHAD; // subtle nape of neck
        if (r >= 10) return CH.HAIR_SHAD;
        if (r === 2 && x >= cx - 5 && x <= cx + 4) return CH.HAIR_HI;
        if (r === 3 && x >= cx - 3 && x <= cx + 2) return CH.HAIR_HI;
        return CH.HAIR_BASE;
      }
      if (r >= 11) return CH.SKIN_SHAD;
      if (r >= 3 && r <= 8 && x >= cx - 7 && x <= cx + 5) return CH.SKIN_HI;
      return CH.SKIN_BASE;
    });

    if (!isUp) {
      l.rect(cx - 9, hy + 1, 2, 5, CH.HAIR_BASE);
      l.rect(cx + 7, hy + 1, 2, 5, CH.HAIR_BASE);
      l.rect(cx - 8, hy, 16, 2, CH.HAIR_BASE);
      l.hline(cx - 5, hy + 1, 8, CH.HAIR_HI);

      l.hline(cx - 7, hy + 3, 3, CH.HAIR_BASE);
      l.hline(cx + 4, hy + 3, 3, CH.HAIR_BASE);
      l.rect(cx - 7, hy + 5, 3, 3, CH.EYE);
      l.px(cx - 7, hy + 5, CH.WHITE);
      l.rect(cx + 4, hy + 5, 3, 3, CH.EYE);
      l.px(cx + 4, hy + 5, CH.WHITE);

      l.hline(cx - 8, hy + 8, 2, CH.BLUSH);
      l.hline(cx + 6, hy + 8, 2, CH.BLUSH);

      if (variant === 'pak_rt') {
        l.hline(cx - 3, hy + 9, 6, CH.HAIR_BASE);
        l.hline(cx - 1, hy + 10, 2, CH.MOUTH);
      } else if (variant === 'bocah') {
        l.hline(cx - 2, hy + 10, 4, CH.MOUTH);
      } else {
        l.hline(cx - 1, hy + 10, 2, CH.MOUTH);
      }
    }

    // Seamless Hair Crown merged directly inside head layer (no cap-seam line on hair!)
    if (variant !== 'pak_rt') {
      const topY = 4 + hby;
      if (variant === 'ibu_desa') {
        l.spanRows(topY + 1, [
          [cx - 6, cx + 5], [cx - 8, cx + 7], [cx - 9, cx + 8],
          [cx - 10, cx + 9], [cx - 10, cx + 9], [cx - 9, cx + 8],
        ], (x, _y, r) => (r <= 2 && x >= cx - 5 && x <= cx + 2 ? CH.HAIR_HI : (x >= cx + 6 ? CH.HAIR_SHAD : CH.HAIR_BASE)));
      } else {
        l.spanRows(topY + 1, [
          [cx - 5, cx + 4], [cx - 8, cx + 7], [cx - 9, cx + 8],
          [cx - 10, cx + 9], [cx - 10, cx + 9], [cx - 9, cx + 8],
        ], (x, _y, r) => (r <= 2 && x <= cx + 1 ? CH.HAIR_HI : (x >= cx + 6 ? CH.HAIR_SHAD : CH.HAIR_BASE)));
        if (!isUp) {
          l.rect(cx - 5, topY + 7, 3, 2, CH.HAIR_BASE);
          l.rect(cx + 1, topY + 7, 3, 2, CH.HAIR_BASE);
        }
        if (variant === 'bocah') l.px(cx - 1, topY, CH.HAIR_HI);
      }
    }
  }, CH.OUT);

  // 5. Velvet Black Indonesian Peci (separate hat layer with crisp hat rim for Pak RT!)
  if (variant === 'pak_rt') {
    c.layer((l) => {
      const topY = 4 + hby;
      l.spanRows(topY, [
        [cx - 8, cx + 7], [cx - 9, cx + 8], [cx - 9, cx + 8],
        [cx - 9, cx + 8], [cx - 9, cx + 8], [cx - 9, cx + 8], [cx - 8, cx + 7],
      ], (x, _y, r) => {
        if (r === 0 || (r === 1 && x <= cx - 1)) return CH.PECI_HI;
        if (x >= cx + 5 || r === 6) return CH.PECI_SHAD;
        return CH.PECI_BASE;
      });
    }, CH.OUT);
  }

  // Centered traditional Javanese Sanggul hair bun on BACK of head when Bu Dewi walks UP!
  if (variant === 'ibu_desa' && isUp) {
    c.layer((l) => {
      l.ellipse(cx, 15 + hby, 4.8, 3.8, CH.HAIR_BASE);
      l.ellipse(cx - 1, 14 + hby, 2.5, 1.8, CH.HAIR_HI);
      l.hline(cx - 4, 14 + hby, 9, CH.BATIK_GOLD); // gold tusuk konde pin across bun!
    }, CH.OUT);
  }

  const out = new PixelCanvas(FW, FH);
  out.ellipse(cx, 41, 8.5, 2.3, '#231c2924');
  out.ellipse(cx, 41, 6.2, 1.5, '#231c2920');
  out.blit(c, 0, 0);
  return out;
}

// ============================================================================
// PART A2: SIDE (right / left) 4-DIRECTIONAL CHIBI VILLAGER RENDERER
//          Exact side-profile geometry & stride rhythm matching Petani!
// ============================================================================
function renderVillagerSide(variant, isLeft, p) {
  const sc = new PixelCanvas(FW, FH);
  const cx = 18;
  const isKid = variant === 'bocah';
  const kidShift = isKid ? 2 : 0;
  const by = (p.bob || 0) + kidShift;
  const hby = (p.headBob !== undefined ? p.headBob : (p.bob || 0)) + kidShift;
  const lean = p.leanX || 0;
  const [slHi, slBase, slShad] = getSleeveCols(variant);

  // 1. Far/Back Swinging Arm
  sc.layer((l) => {
    const bax = cx + 1 + lean + (p.backArmX || 0);
    const bay = 24 + by + (p.backArmY || 0);
    l.rect(bax, bay, 3, 4, slShad);
    l.rect(bax, bay + 4, 3, 3, CH.SKIN_SHAD);
  }, CH.OUT);

  // 2. Back & Front Striding Side Legs
  if (variant === 'ibu_desa') {
    const drawSkirtFoot = (legX, footLift, isBack) => {
      const fy = 38 - (footLift ? 2 : 0);
      sc.layer((l) => {
        l.rect(legX, fy, 5, 2, isBack ? CH.SHOE_SHAD : CH.SHOE_BASE);
        if (!isBack) l.hline(legX + 1, fy, 3, CH.SHOE_HI);
      }, CH.OUT);
    };
    drawSkirtFoot(cx - 2 + (p.backLegX || 0), Boolean(p.backFootLift), true);
    drawSkirtFoot(cx - 2 + (p.frontLegX || 0), Boolean(p.frontFootLift), false);

    // Side wrapped batik skirt swaying slightly with stride
    sc.layer((l) => {
      const sx = cx - 5 + lean;
      const sy = 31 + by;
      l.rect(sx, sy, 11, 7, CH.BATIK_BASE);
      l.vline(sx, sy, 7, CH.BATIK_SHAD);
      l.vline(sx + 9, sy, 7, CH.BATIK_HI);
      l.px(sx + 3, sy + 2, CH.BATIK_GOLD);
      l.px(sx + 7, sy + 4, CH.BATIK_GOLD);
      l.px(sx + 4, sy + 5, CH.BATIK_GOLD);
    }, CH.OUT);
  } else {
    const [pHi, pBase, pShad] = getPantsCols(variant);
    const drawSideLeg = (legX, footLift, isBack) => {
      const pCol = isBack ? pShad : pBase;
      const hiCol = isBack ? pBase : pHi;
      const fy = 38 - (footLift ? 2 : 0);
      const legTop = (isKid ? 30 : 31) + by;
      const legH = Math.max(4, fy - legTop);
      sc.layer((l) => {
        l.rect(legX, legTop, 5, legH, pCol);
        l.vline(legX + 3, legTop, legH, hiCol);
        l.hline(legX, legTop + legH - 1, 5, pShad);
        if (variant === 'pemuda' || variant === 'bocah') {
          l.rect(legX + 1, fy - 1, 4, 2, isBack ? CH.SKIN_SHAD : CH.SKIN_BASE);
          l.rect(legX, fy + 1, 6, 2, isBack ? CH.SHOE_SHAD : CH.SHOE_BASE);
        } else {
          l.rect(legX, fy, 6, 2, isBack ? CH.SHOE_SHAD : CH.SHOE_BASE);
          if (!isBack) l.hline(legX + 1, fy, 4, CH.SHOE_HI);
        }
      }, CH.OUT);
    };
    drawSideLeg(cx - 2 + (p.backLegX || 0), Boolean(p.backFootLift), true);
    drawSideLeg(cx - 2 + (p.frontLegX || 0), Boolean(p.frontFootLift), false);
  }

  // 3. Compact Side Chibi Torso
  sc.layer((l) => {
    const tx = cx - 5 + lean;
    const ty = 23 + by;
    const rows = isKid ? [
      [tx + 1, tx + 9], [tx, tx + 10], [tx, tx + 10], [tx, tx + 10],
      [tx, tx + 10], [tx, tx + 10], [tx, tx + 10],
    ] : [
      [tx + 1, tx + 9], [tx, tx + 10], [tx, tx + 10], [tx, tx + 10],
      [tx, tx + 10], [tx, tx + 10], [tx, tx + 10], [tx, tx + 10], [tx, tx + 10],
    ];

    if (variant === 'pak_rt') {
      l.spanRows(ty, rows, (x, _y, r) => {
        if (r >= 7) return r === 7 ? CH.PANTS_BASE : CH.PANTS_SHAD;
        if (x === tx) return CH.BATIK_SHAD;
        if (x >= tx + 4) return CH.BATIK_HI;
        return CH.BATIK_BASE;
      });
      l.px(tx + 3, ty + 3, CH.BATIK_GOLD);
      l.px(tx + 7, ty + 5, CH.BATIK_GOLD);
      l.px(tx + 9, ty + 7, CH.BATIK_GOLD);
    } else if (variant === 'ibu_desa') {
      l.spanRows(ty, rows, (x, _y, r) => {
        if (r >= 7) return CH.BATIK_SHAD;
        if (x === tx) return CH.KEBAYA_SHAD;
        if (x >= tx + 4) return CH.KEBAYA_HI;
        return CH.KEBAYA_BASE;
      });
      l.vline(tx + 9, ty + 1, 6, CH.CREAM_HI);
    } else if (variant === 'pemuda') {
      l.spanRows(ty, rows, (x, _y, r) => {
        if (r >= 7) return CH.KHAKI_SHAD;
        if (x === tx) return CH.CREAM_SHAD;
        if (x >= tx + 4) return CH.CREAM_HI;
        return CH.CREAM_BASE;
      });
      // Folded green sarung draped across shoulder in side view!
      l.rect(tx + 2, ty + 1, 5, 5, CH.SARUNG_BASE);
      l.vline(tx + 5, ty + 1, 5, CH.SARUNG_HI);
      l.hline(tx + 2, ty + 5, 5, CH.SARUNG_SHAD);
    } else {
      l.spanRows(ty, rows, (x, _y, _r) => {
        if (x === tx + 10) return CH.CREAM_HI;
        if (x === tx) return CH.VEST_SHAD;
        if (x >= tx + 5) return CH.VEST_HI;
        return CH.VEST_BASE;
      });
    }
  }, CH.OUT);

  // 4. Bu Dewi's Side Sanggul Hair Bun (tucked neatly on BACK of side head!)
  if (variant === 'ibu_desa') {
    sc.layer((l) => {
      const bx = cx - 9 + lean;
      l.ellipse(bx, 15 + hby, 3.6, 3.4, CH.HAIR_BASE);
      l.px(bx - 1, 13 + hby, CH.HAIR_HI);
      l.px(bx + 1, 14 + hby, CH.BATIK_GOLD);
    }, CH.OUT);
  }

  // 5. Big Adorable Rounded Chibi Side Head (Exact Petani Side Profile!)
  sc.layer((l) => {
    const hx = cx - 8 + lean;
    const hy = 10 + hby;

    l.spanRows(hy, [
      [hx + 1, hx + 14], [hx, hx + 15], [hx, hx + 15], [hx, hx + 15],
      [hx, hx + 15], [hx, hx + 15], [hx, hx + 15], [hx, hx + 15],
      [hx, hx + 15], [hx + 1, hx + 14], [hx + 2, hx + 13], [hx + 4, hx + 12], [hx + 6, hx + 10],
    ], (x, _y, r) => {
      if (r >= 11) return CH.SKIN_SHAD;
      if (r >= 3 && r <= 8 && x >= hx + 6 && x <= hx + 14) return CH.SKIN_HI;
      return CH.SKIN_BASE;
    });

    // Smooth curved back-and-side dark hair framing ear!
    l.spanRows(hy, [
      [hx + 1, hx + 13], [hx, hx + 14], [hx, hx + 8], [hx, hx + 7], [hx, hx + 7],
      [hx, hx + 5], [hx, hx + 5], [hx, hx + 5], [hx, hx + 6], [hx + 1, hx + 6], [hx + 2, hx + 5],
    ], (x, _y, r) => {
      if (r >= 9) return CH.HAIR_SHAD;
      if (r === 1 && x >= hx + 3 && x <= hx + 10) return CH.HAIR_HI;
      return CH.HAIR_BASE;
    });
    l.hline(hx + 11, hy + 1, 2, CH.HAIR_BASE);

    // Side ear nestled cleanly in hair
    l.rect(hx + 5, hy + 5, 3, 4, CH.SKIN_BASE);
    l.px(hx + 6, hy + 5, CH.SKIN_HI);
    l.px(hx + 6, hy + 7, CH.SKIN_SHAD);

    // Crisp 3x3 glossy chibi side eye + brow + blush + mouth
    l.hline(hx + 11, hy + 3, 3, CH.HAIR_BASE);
    l.rect(hx + 11, hy + 5, 3, 3, CH.EYE);
    l.px(hx + 11, hy + 5, CH.WHITE);
    l.hline(hx + 10, hy + 8, 2, CH.BLUSH);
    if (variant === 'pak_rt') {
      l.hline(hx + 12, hy + 9, 3, CH.HAIR_BASE); // neat side mustache!
    }
    l.hline(hx + 12, hy + 10, 2, CH.MOUTH);

    // Seamless Side Hair Crown merged inside head layer (zero beret seam!)
    if (variant !== 'pak_rt') {
      const topY = 4 + hby;
      l.spanRows(topY + 1, [
        [hx + 3, hx + 12], [hx + 1, hx + 14], [hx, hx + 15],
        [hx, hx + 15], [hx, hx + 15], [hx + 1, hx + 14],
      ], (x, _y, r) => (r <= 2 && x >= hx + 5 ? CH.HAIR_HI : (x <= hx + 2 ? CH.HAIR_SHAD : CH.HAIR_BASE)));
      if (variant === 'bocah') l.px(hx + 8, topY, CH.HAIR_HI);
    }
  }, CH.OUT);

  // 6. Front Swinging Side Arm (+ Bu Dewi's bakul basket!)
  sc.layer((l) => {
    const ax = cx - 2 + lean + (p.frontArmX || 0);
    const ay = 25 + by + (p.frontArmY || 0);
    const handShift = Math.round((p.frontArmX || 0) * 0.35);
    l.hline(ax + 1, ay, 2, slHi);
    l.rect(ax, ay + 1, 4, 3, slBase);
    l.vline(ax, ay + 1, 3, slShad);
    l.rect(ax + handShift, ay + 4, 3, 3, CH.SKIN_BASE);
    l.px(ax + handShift + 1, ay + 4, CH.SKIN_HI);
    l.px(ax + handShift, ay + 6, CH.SKIN_SHAD);
  }, CH.OUT);

  if (variant === 'ibu_desa') {
    const bx = cx + 2 + lean + Math.round((p.frontArmX || 0) * 0.5);
    const by2 = 27 + by + (p.frontArmY || 0);
    sc.layer((l) => {
      l.rect(bx, by2, 7, 6, CH.BAMB_BASE);
      l.hline(bx, by2, 7, CH.BAMB_HI);
      l.hline(bx, by2 + 5, 7, CH.BAMB_SHAD);
      l.px(bx + 2, by2 - 1, CH.KEBAYA_HI);
      l.px(bx + 4, by2 - 1, CH.VEST_HI);
    }, CH.OUT);
  }

  // 7. Side Black Velvet Peci (separate hat layer for Pak RT!)
  if (variant === 'pak_rt') {
    sc.layer((l) => {
      const hx = cx - 8 + lean;
      const topY = 4 + hby;
      l.spanRows(topY, [
        [hx + 1, hx + 14], [hx, hx + 15], [hx, hx + 15],
        [hx, hx + 15], [hx, hx + 15], [hx, hx + 15], [hx + 1, hx + 14],
      ], (x, _y, r) => {
        if (r === 0 || (r === 1 && x >= hx + 4)) return CH.PECI_HI;
        if (x <= hx + 2 || r === 6) return CH.PECI_SHAD;
        return CH.PECI_BASE;
      });
    }, CH.OUT);
  }

  const finalC = new PixelCanvas(FW, FH);
  finalC.ellipse(cx, 41, 8.2, 2.3, '#231c2924');
  finalC.ellipse(cx, 41, 6.0, 1.5, '#231c2920');
  finalC.blit(sc, 0, 0, isLeft);
  return finalC;
}

// ============================================================================
// Build Full 4-Directional Sprite Sheet (5 cols x 4 rows) per Villager Variant!
//   Rows: 0 = down, 1 = left, 2 = right, 3 = up
//   Cols: 0 = idle, 1..4 = smooth 4-frame walk cycle
// ============================================================================
function buildVillager4DirSheet(variant) {
  const dirs = ['down', 'left', 'right', 'up'];
  const fbPoses = [
    { bob: 0,  headBob: 0,  lLegY: 0,  rLegY: 0,  lFootLift: false, rFootLift: false, lArmY: 0,  rArmY: 0  }, // idle
    { bob: 0,  headBob: 0,  lLegY: 1,  rLegY: -1, lFootLift: false, rFootLift: true,  lArmY: -1, rArmY: 1  }, // walk 0
    { bob: -1, headBob: -1, lLegY: 0,  rLegY: -1, lFootLift: false, rFootLift: false, lArmY: 0,  rArmY: 0  }, // walk 1
    { bob: 0,  headBob: 0,  lLegY: -1, rLegY: 1,  lFootLift: true,  rFootLift: false, lArmY: 1,  rArmY: -1 }, // walk 2
    { bob: -1, headBob: -1, lLegY: -1, rLegY: 0,  lFootLift: false, rFootLift: false, lArmY: 0,  rArmY: 0  }, // walk 3
  ];
  const sidePoses = [
    { bob: 0,  headBob: 0,  leanX: 0, backLegX: 0,  frontLegX: 0,  backFootLift: false, frontFootLift: false, frontArmX: 0,  backArmX: 0  }, // idle
    { bob: 0,  headBob: 0,  leanX: 1, backLegX: -3, frontLegX: 3,  backFootLift: true,  frontFootLift: false, frontArmX: -3, backArmX: 3  }, // walk 0
    { bob: -1, headBob: -1, leanX: 0, backLegX: 0,  frontLegX: 0,  backFootLift: false, frontFootLift: false, frontArmX: 0,  backArmX: 0  }, // walk 1
    { bob: 0,  headBob: 0,  leanX: 1, backLegX: 3,  frontLegX: -3, backFootLift: false, frontFootLift: true,  frontArmX: 3,  backArmX: -3 }, // walk 2
    { bob: -1, headBob: -1, leanX: 0, backLegX: 0,  frontLegX: 0,  backFootLift: false, frontFootLift: false, frontArmX: 0,  backArmX: 0  }, // walk 3
  ];

  const sheet = new PixelCanvas(FW * 5, FH * 4);
  dirs.forEach((dir, rowIdx) => {
    const isSide = dir === 'left' || dir === 'right';
    const poses = isSide ? sidePoses : fbPoses;
    poses.forEach((pose, colIdx) => {
      const frame = isSide
        ? renderVillagerSide(variant, dir === 'left', pose)
        : renderVillagerFrontBack(variant, dir === 'up', pose);
      sheet.blit(frame, colIdx * FW, rowIdx * FH);
    });
  });

  sheet.savePNG(`sprites/npc/warga_${variant}_sheet.png`, 3); // 540x528 px
}

// ============================================================================
// PART B: RURAL INDONESIAN VILLAGE ANIMALS (SCALE = 2, 2 FRAMES EACH!)
// ============================================================================
function buildAyam(colorMode, frame) {
  const c = new PixelCanvas(24, 24);
  const pal = colorMode === 'putih'
    ? { hi: '#f5eedc', base: '#e0d5bc', shad: '#b5a68c', wing: '#c9ba9e', tail: '#9e8f75' }
    : { hi: '#cc7c49', base: '#a65c32', shad: '#753d1f', wing: '#8c4c27', tail: '#4d2b18' };
  const comb = '#b83932';
  const beak = '#e0ae4c';
  const dip = frame === 1 ? 1 : 0;

  c.layer((l) => {
    const f1x = frame === 1 ? 9 : 10;
    const f2x = frame === 1 ? 14 : 13;
    l.vline(f1x, 17, 4, beak); l.hline(f1x - 1, 20, 3, beak);
    l.vline(f2x, 17, 4, '#b88835'); l.hline(f2x - 1, 20, 3, '#b88835');
    l.ellipse(11, 14 + dip, 6.0, 4.2, pal.base);
    l.ellipse(10, 12 + dip, 4.0, 2.5, pal.hi);
    l.ellipse(12, 16 + dip, 4.8, 2.0, pal.shad);
    l.ellipse(10, 14 + dip, 3.2, 2.0, pal.wing);
    l.rect(4, 9 + dip, 3, 5, pal.tail);
    l.rect(3, 8 + dip, 2, 3, pal.base);
    const hx = 16 + (frame === 1 ? 1 : 0);
    const hy = 9 + dip * 2;
    l.ellipse(hx, hy, 3.2, 3.2, pal.base);
    l.ellipse(hx - 1, hy - 1, 1.8, 1.8, pal.hi);
    l.rect(hx - 1, hy - 5, 3, 2, comb);
    l.px(hx + 1, hy - 4, '#d9544c');
    l.rect(hx + 3, hy, 2, 2, beak);
    l.px(hx + 2, hy + 2, comb);
    l.px(hx + 1, hy - 1, CH.EYE);
  }, CH.OUT);

  const out = new PixelCanvas(24, 24);
  out.ellipse(12, 21, 6.5, 2.0, '#1c181426');
  out.blit(c, 0, 0);
  out.savePNG(`sprites/hewan/${colorMode === 'putih' ? `ayam_putih_${frame}` : `ayam_${frame}`}.png`, 2);
}

function buildBebek(frame) {
  const c = new PixelCanvas(26, 24);
  const dip = frame === 1 ? 1 : 0;
  const pal = { hi: '#b5936b', base: '#8c6b47', shad: '#5e452c', head: '#4d5e3a', headHi: '#6b7d51', bill: '#d6a442' };

  c.layer((l) => {
    const f1 = frame === 1 ? 9 : 11;
    const f2 = frame === 1 ? 15 : 14;
    l.vline(f1, 17, 4, pal.bill); l.hline(f1 - 1, 20, 4, pal.bill);
    l.vline(f2, 17, 4, '#b3832e'); l.hline(f2 - 1, 20, 4, '#b3832e');
    l.ellipse(11, 14 + dip, 6.8, 3.8, pal.base);
    l.ellipse(10, 12 + dip, 4.5, 2.2, pal.hi);
    l.ellipse(11, 16 + dip, 5.2, 1.8, pal.shad);
    l.rect(3, 11 + dip, 3, 3, pal.shad);
    const hx = 18;
    const hy = 8 + dip;
    l.rect(15, 9 + dip, 4, 5, pal.base);
    l.hline(15, 11 + dip, 4, '#e6dcc5');
    l.ellipse(hx, hy, 3.2, 2.8, pal.head);
    l.px(hx - 1, hy - 1, pal.headHi);
    l.px(hx + 1, hy - 1, CH.EYE);
    l.rect(hx + 3, hy, 4, 2, pal.bill);
    l.hline(hx + 3, hy, 3, '#edd07b');
  }, CH.OUT);

  const out = new PixelCanvas(26, 24);
  out.ellipse(13, 21, 7.2, 2.0, '#1c181426');
  out.blit(c, 0, 0);
  out.savePNG(`sprites/hewan/bebek_${frame}.png`, 2);
}

function buildKucing(frame) {
  const c = new PixelCanvas(28, 24);
  const pal = { hi: '#e3a15d', base: '#c77c3c', shad: '#965423', stripe: '#733b14', cream: '#f2e6cf' };
  const step = frame === 1 ? 1 : 0;

  c.layer((l) => {
    const ty = frame === 1 ? 6 : 8;
    l.rect(4, ty, 3, 8, pal.base);
    l.rect(3, ty - 1, 3, 3, pal.hi);
    l.px(5, ty + 2, pal.stripe);
    l.rect(7 + step, 17, 3, 4, pal.base); l.hline(7 + step, 20, 3, pal.cream);
    l.rect(11 - step, 17, 3, 4, pal.shad);
    l.rect(16 - step, 17, 3, 4, pal.base); l.hline(16 - step, 20, 3, pal.cream);
    l.rect(19 + step, 17, 3, 4, pal.shad);
    l.ellipse(13, 14, 7.2, 4.2, pal.base);
    l.ellipse(12, 12, 5.0, 2.4, pal.hi);
    l.ellipse(14, 16, 5.2, 2.0, pal.cream);
    l.vline(10, 10, 3, pal.stripe);
    l.vline(13, 10, 3, pal.stripe);
    const hx = 20, hy = 10 + (frame === 1 ? -1 : 0);
    l.ellipse(hx, hy, 4.2, 3.8, pal.base);
    l.ellipse(hx - 1, hy - 1, 2.5, 2.2, pal.hi);
    l.rect(hx - 3, hy - 5, 2, 3, pal.base);
    l.rect(hx + 1, hy - 5, 2, 3, pal.base);
    l.px(hx - 2, hy - 4, '#ebb1a4');
    l.px(hx + 2, hy - 4, '#ebb1a4');
    l.rect(hx + 1, hy + 1, 3, 2, pal.cream);
    l.px(hx + 2, hy, CH.EYE);
    l.px(hx - 1, hy, CH.EYE);
    l.px(hx + 3, hy + 1, '#d47f75');
  }, CH.OUT);

  const out = new PixelCanvas(28, 24);
  out.ellipse(14, 21, 8.0, 2.2, '#1c181426');
  out.blit(c, 0, 0);
  out.savePNG(`sprites/hewan/kucing_${frame}.png`, 2);
}

console.log('Generating Full 4-Directional Chibi NPC Sheets (5x4 @ 3x) & Rural Animals...');
for (const v of ['pak_rt', 'ibu_desa', 'pemuda', 'bocah']) {
  buildVillager4DirSheet(v);
}
for (const f of [0, 1]) {
  buildAyam('coklat', f);
  buildAyam('putih', f);
  buildBebek(f);
  buildKucing(f);
}
console.log('Done! All 4-directional NPC sheets & village animal sprites saved.');
