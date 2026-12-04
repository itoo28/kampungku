/**
 * Economy & Save Assets Generator for Kampungku (Tahap 1)
 * Pure Node.js (zero external dependencies) -> strict 4x4 pixel art PNGs & 16-bit PCM WAVs
 *
 * Run: node tools/generate_economy_assets.js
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

  rect(x, y, w, h, hex) {
    for (let dy = 0; dy < h; dy++) {
      for (let dx = 0; dx < w; dx++) {
        this.px(x + dx, y + dy, hex);
      }
    }
  }

  pattern(ox, oy, rows, palette) {
    for (let y = 0; y < rows.length; y++) {
      const row = rows[y];
      for (let x = 0; x < row.length; x++) {
        const ch = row[x];
        if (ch !== '.' && ch !== ' ' && palette[ch]) {
          this.px(ox + x, oy + y, palette[ch]);
        }
      }
    }
  }

  saveUpscaled(outPath, scale = SCALE) {
    const outW = this.w * scale;
    const outH = this.h * scale;
    const outBuf = Buffer.alloc(outW * outH * 4);
    for (let y = 0; y < this.h; y++) {
      for (let x = 0; x < this.w; x++) {
        const srcIdx = (y * this.w + x) * 4;
        const r = this.data[srcIdx];
        const g = this.data[srcIdx + 1];
        const b = this.data[srcIdx + 2];
        const a = this.data[srcIdx + 3];
        for (let sy = 0; sy < scale; sy++) {
          for (let sx = 0; sx < scale; sx++) {
            const dstIdx = ((y * scale + sy) * outW + (x * scale + sx)) * 4;
            outBuf[dstIdx] = r;
            outBuf[dstIdx + 1] = g;
            outBuf[dstIdx + 2] = b;
            outBuf[dstIdx + 3] = a;
          }
        }
      }
    }
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, encodePNG(outW, outH, outBuf));
    console.log(`Generated PNG: ${outPath} (${outW}x${outH})`);
  }
}

// ============================================================================
// Pure-JS 16-bit Mono WAV Encoder
// ============================================================================
function writeWav(outPath, samples, sampleRate = 22050) {
  const numSamples = samples.length;
  const dataSize = numSamples * 2;
  const buf = Buffer.alloc(44 + dataSize);

  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); // PCM
  buf.writeUInt16LE(1, 22); // Mono
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);

  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    buf.writeInt16LE(Math.round(clamped * 32767), 44 + i * 2);
  }
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, buf);
  console.log(`Generated WAV: ${outPath} (${(numSamples / sampleRate).toFixed(2)}s)`);
}

// ============================================================================
// 1. Icon Koin Emas Rupiah (16x16 -> 64x64)
// ============================================================================
function generateCoinIcon() {
  const c = new PixelCanvas(16, 16);
  c.pattern(0, 0, [
    '....OOOOOOOO....',
    '..OOYYYYYYYYOO..',
    '.OYLLYYYYYYGGOO.',
    '.OYLGGGGGGGGYGO.',
    'OYYGYYGGGGYYGYGO',
    'OYGGYLLLLLGGYGYO',
    'OYGGYLGGGLGGYGYO',
    'OYGGYLLLLGGGYYGO',
    'OYGGYLGGLGGGYGYO',
    'OYGGYLGGGLGGYGYO',
    'OYYGYYGGGGYYGYGO',
    '.OYGGGGGGGGGYGO.',
    '.OOGYYYYYYYYGGO.',
    '..OOOGGGGGGOOO..',
    '....OOOOOOOO....',
    '................',
  ], {
    O: '#3b210e',
    Y: '#f6c83b',
    L: '#fff3a1',
    G: '#c87e1b',
  });
  c.saveUpscaled(path.join('sprites', 'ui', 'icon_koin.png'));
}

// ============================================================================
// 2. Icon Pupuk Organik (16x16 -> 64x64) - Karung Pupuk Hijau dengan Daun
// ============================================================================
function generatePupukIcon() {
  const c = new PixelCanvas(16, 16);
  c.pattern(0, 0, [
    '.....OOOOOO.....',
    '....OTTTTTTO....',
    '....OOBBBBOO....',
    '...OOTTTTTTOO...',
    '..OOTGGGGGGTOO..',
    '.OOTGGLLLLGGTOO.',
    '.OOTGLGLLGLGTOO.',
    '.OOTGGLLLLGGTOO.',
    '.OOTGGGLLGGGTOO.',
    '.OOTGGLLLLGGTOO.',
    '.OOTGGGGGGGGTOO.',
    '..OOTDDDDDDTOO..',
    '..OOTDDDDDDTOO..',
    '...OOTTTTTTOO...',
    '....OOOOOOOO....',
    '................',
  ], {
    O: '#2d1c10',
    T: '#d8b47c',
    D: '#b58b52',
    B: '#8e4f28',
    G: '#3d8a34',
    L: '#88e05a',
  });
  c.saveUpscaled(path.join('sprites', 'item', 'icon_pupuk.png'));
}

// ============================================================================
// 3. SFX: coin_cash.wav (Cha-ching coin clink for shop buy/sell)
// ============================================================================
function generateCoinCashSfx() {
  const sr = 22050;
  const dur = 0.36;
  const n = Math.floor(sr * dur);
  const samples = new Float32Array(n);

  for (let i = 0; i < n; i++) {
    const t = i / sr;
    let s = 0;

    // First bright coin chime (B5 = 987.77 Hz)
    if (t < 0.14) {
      const env1 = Math.exp(-t * 24) * Math.min(1, t / 0.005);
      s += (Math.sin(2 * Math.PI * 987.77 * t) * 0.55 + Math.sin(2 * Math.PI * 1975.5 * t) * 0.25) * env1;
    }
    // Second higher sparkle chime (E6 = 1318.5 Hz) starting at 0.075s
    if (t >= 0.075) {
      const t2 = t - 0.075;
      const env2 = Math.exp(-t2 * 12) * Math.min(1, t2 / 0.004);
      s += (
        Math.sin(2 * Math.PI * 1318.5 * t2) * 0.62 +
        Math.sin(2 * Math.PI * 2637.0 * t2) * 0.28 +
        Math.sin(2 * Math.PI * 3955.5 * t2) * 0.10
      ) * env2;
    }

    samples[i] = s * 0.68;
  }
  writeWav(path.join('audio', 'sfx', 'coin_cash.wav'), samples, sr);
}

// ============================================================================
// 4. SFX: save_chime.wav (Gentle warm 3-note save chime)
// ============================================================================
function generateSaveChimeSfx() {
  const sr = 22050;
  const dur = 0.48;
  const n = Math.floor(sr * dur);
  const samples = new Float32Array(n);
  const notes = [
    { start: 0.0, freq: 523.25 },  // C5
    { start: 0.09, freq: 659.25 }, // E5
    { start: 0.18, freq: 783.99 }, // G5
  ];

  for (let i = 0; i < n; i++) {
    const t = i / sr;
    let s = 0;
    for (const note of notes) {
      if (t >= note.start) {
        const dt = t - note.start;
        const env = Math.exp(-dt * 11) * Math.min(1, dt / 0.008);
        s += (Math.sin(2 * Math.PI * note.freq * dt) * 0.65 + Math.sin(2 * Math.PI * note.freq * 2 * dt) * 0.18) * env;
      }
    }
    samples[i] = s * 0.55;
  }
  writeWav(path.join('audio', 'sfx', 'save_chime.wav'), samples, sr);
}

generateCoinIcon();
generatePupukIcon();
generateCoinCashSfx();
generateSaveChimeSfx();
console.log('Done generating economy & save assets!');
