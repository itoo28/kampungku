/**
 * Relaxing Indonesian Village BGM Synthesizer ("Pagi di Kampungku")
 * Pure Node.js (zero dependencies) -> 16-bit Stereo PCM WAV (22050 Hz)
 * Style: Serene Sundanese Kacapi-Suling meets cozy 16-bit Farming Sim (G Major Pentatonic, 84 BPM, 16 bars)
 * Features circularly-wrapped stereo hall reverb for a 100% click-free seamless loop!
 *
 * Run: node tools/generate_bgm.js
 */

const fs = require('fs');
const path = require('path');

const SAMPLE_RATE = 22050;
const BPM = 84;
const BEAT_SEC = 60.0 / BPM;
const TOTAL_BEATS = 64; // 16 bars of 4/4 (~45.71 seconds)
const TOTAL_SEC = TOTAL_BEATS * BEAT_SEC;
const TOTAL_SAMPLES = Math.round(TOTAL_SEC * SAMPLE_RATE);

// Musical note frequencies (Hz)
const NOTE = {
  G2: 98.00, A2: 110.00, B2: 123.47, C3: 130.81, D3: 146.83, E3: 164.81, Fs3: 185.00,
  G3: 196.00, A3: 220.00, B3: 246.94, C4: 261.63, D4: 293.66, E4: 329.63, Fs4: 369.99,
  G4: 392.00, A4: 440.00, B4: 493.88, C5: 523.25, D5: 587.33, E5: 659.25, Fs5: 739.99,
  G5: 783.99, A5: 880.00,
};

// Deterministic soft PRNG for subtle bamboo flute breath air
let rngState = 20261126;
function rand() {
  rngState = (rngState * 1664525 + 1013904223) >>> 0;
  return (rngState / 4294967296) * 2 - 1;
}

const left = new Float32Array(TOTAL_SAMPLES);
const right = new Float32Array(TOTAL_SAMPLES);

// Circular buffer add so notes/reverb tails wrap seamlessly into bar 1!
function addSample(idx, lVal, rVal) {
  const i = ((idx % TOTAL_SAMPLES) + TOTAL_SAMPLES) % TOTAL_SAMPLES;
  left[i] += lVal;
  right[i] += rVal;
}

// ============================================================================
// Instrument 1: Suling Bambu (Warm Breathy Indonesian Bamboo Flute)
// ============================================================================
function renderSulingNote(startBeat, durBeats, freq, amp = 0.22, pan = 0.04, slideFromFreq = null) {
  const startSample = Math.round(startBeat * BEAT_SEC * SAMPLE_RATE);
  const durSec = durBeats * BEAT_SEC;
  const relSec = 0.24;
  const len = Math.round((durSec + relSec) * SAMPLE_RATE);
  const panL = Math.cos((pan + 1) * Math.PI * 0.25);
  const panR = Math.sin((pan + 1) * Math.PI * 0.25);

  let phase = 0;
  let breathLP = 0;

  for (let i = 0; i < len; i++) {
    const t = i / SAMPLE_RATE;
    const u = t / durSec;

    // Gentle breathy attack, expressive sustain, soft release
    let env = 1.0;
    const attack = Math.min(0.11, durSec * 0.28);
    if (t < attack) {
      env = Math.sin((t / attack) * Math.PI * 0.5);
    } else if (t > durSec) {
      const rt = (t - durSec) / relSec;
      env = Math.max(0, Math.cos(rt * Math.PI * 0.5));
    } else {
      // Gentle natural breath swell
      env = 0.92 + 0.08 * Math.sin(u * Math.PI);
    }

    // Subtle Sundanese ornamental pitch slide (cengkok) at start + late warm vibrato
    let curFreq = freq;
    if (slideFromFreq && t < 0.09) {
      const st = t / 0.09;
      curFreq = slideFromFreq + (freq - slideFromFreq) * (1 - Math.pow(1 - st, 3));
    }
    const vibDepth = Math.min(1.0, Math.max(0.0, (t - 0.16) / 0.28)) * 0.0075;
    curFreq *= 1.0 + Math.sin(2 * Math.PI * 4.8 * t) * vibDepth;

    phase += (2 * Math.PI * curFreq) / SAMPLE_RATE;

    // Warm hollow bamboo tone (fundamental + gentle 2nd & 3rd overtones)
    const tone =
      Math.sin(phase) * 0.78 +
      Math.sin(phase * 2.0) * 0.16 +
      Math.sin(phase * 3.0) * 0.045;

    // Soft filtered flute breath puff (strongest on attack)
    breathLP = breathLP + 0.18 * (rand() - breathLP);
    const breathAmt = (t < 0.12 ? 0.09 : 0.025);
    const s = (tone + breathLP * breathAmt) * env * amp;

    addSample(startSample + i, s * panL, s * panR);
  }
}

// ============================================================================
// Instrument 2: Kacapi / Warm Acoustic Nylon Harp Pluck
// ============================================================================
function renderKacapiNote(startBeat, freq, amp = 0.14, pan = 0.0, decaySec = 2.1) {
  const startSample = Math.round(startBeat * BEAT_SEC * SAMPLE_RATE);
  const len = Math.round(decaySec * SAMPLE_RATE);
  const panL = Math.cos((pan + 1) * Math.PI * 0.25);
  const panR = Math.sin((pan + 1) * Math.PI * 0.25);

  for (let i = 0; i < len; i++) {
    const t = i / SAMPLE_RATE;
    const attack = t < 0.008 ? (t / 0.008) : 1.0;
    const d1 = Math.exp(-t * (2.6 / (decaySec / 1.8)));
    const d2 = Math.exp(-t * 5.2);
    const d3 = Math.exp(-t * 9.5);
    const w = 2 * Math.PI * freq * t;
    const val =
      (Math.sin(w) * 0.68 * d1 +
        Math.sin(w * 2.0) * 0.24 * d2 +
        Math.sin(w * 3.0) * 0.09 * d3 +
        Math.sin(w * 4.0) * 0.03 * Math.exp(-t * 15.0)) *
      attack *
      amp;
    addSample(startSample + i, val * panL, val * panR);
  }
}

// ============================================================================
// Instrument 3: Gambang / Warm Wooden Bamboo Marimba Accent
// ============================================================================
function renderBambooMarimba(startBeat, freq, amp = 0.09, pan = 0.0) {
  const startSample = Math.round(startBeat * BEAT_SEC * SAMPLE_RATE);
  const len = Math.round(0.45 * SAMPLE_RATE);
  const panL = Math.cos((pan + 1) * Math.PI * 0.25);
  const panR = Math.sin((pan + 1) * Math.PI * 0.25);

  for (let i = 0; i < len; i++) {
    const t = i / SAMPLE_RATE;
    const atk = t < 0.004 ? t / 0.004 : 1.0;
    const env = Math.exp(-t * 9.5);
    const w = 2 * Math.PI * freq * t;
    // Woody marimba resonance (1st + 4th harmonic quickly decaying)
    const val = (Math.sin(w) * 0.82 + Math.sin(w * 3.98) * 0.18 * Math.exp(-t * 24.0)) * atk * env * amp;
    addSample(startSample + i, val * panL, val * panR);
  }
}

// ============================================================================
// Instrument 4: Soft Warm Bass & Gentle Rural Pad
// ============================================================================
function renderWarmBass(startBeat, durBeats, freq, amp = 0.16) {
  const startSample = Math.round(startBeat * BEAT_SEC * SAMPLE_RATE);
  const durSec = durBeats * BEAT_SEC;
  const len = Math.round((durSec + 0.2) * SAMPLE_RATE);
  for (let i = 0; i < len; i++) {
    const t = i / SAMPLE_RATE;
    const atk = t < 0.04 ? t / 0.04 : 1.0;
    const rel = t > durSec ? Math.max(0, 1 - (t - durSec) / 0.2) : 1.0;
    const decay = Math.exp(-t * 0.75);
    const w = 2 * Math.PI * freq * t;
    const val = (Math.sin(w) * 0.85 + Math.sin(w * 2.0) * 0.15 * Math.exp(-t * 2.2)) * atk * rel * decay * amp;
    addSample(startSample + i, val * 0.72, val * 0.72);
  }
}

// ============================================================================
// Composition: 16 Bars Cozy Pastoral Indonesian Village Progression
// ============================================================================
const chords = [
  // Section A (Bars 1-8): Peaceful Sunny Morning
  { bass: NOTE.G2, arp: [NOTE.G3, NOTE.B3, NOTE.D4, NOTE.G4, NOTE.B4, NOTE.D4, NOTE.B3, NOTE.A3] }, // Bar 1: Gmaj
  { bass: NOTE.E3, arp: [NOTE.E3, NOTE.G3, NOTE.B3, NOTE.E4, NOTE.G4, NOTE.E4, NOTE.B3, NOTE.G3] }, // Bar 2: Em7
  { bass: NOTE.C3, arp: [NOTE.C4, NOTE.E4, NOTE.G4, NOTE.B4, NOTE.G4, NOTE.E4, NOTE.D4, NOTE.C4] }, // Bar 3: Cmaj7
  { bass: NOTE.D3, arp: [NOTE.D4, NOTE.A4, NOTE.B4, NOTE.D5, NOTE.A4, NOTE.Fs4, NOTE.D4, NOTE.A3] }, // Bar 4: D6
  { bass: NOTE.G2, arp: [NOTE.G3, NOTE.D4, NOTE.G4, NOTE.A4, NOTE.B4, NOTE.G4, NOTE.D4, NOTE.B3] }, // Bar 5: Gadd9
  { bass: NOTE.E3, arp: [NOTE.E3, NOTE.B3, NOTE.E4, NOTE.G4, NOTE.B4, NOTE.G4, NOTE.E4, NOTE.B3] }, // Bar 6: Em
  { bass: NOTE.A2, arp: [NOTE.A3, NOTE.C4, NOTE.E4, NOTE.G4, NOTE.E4, NOTE.C4, NOTE.E4, NOTE.G4] }, // Bar 7: Am7
  { bass: NOTE.D3, arp: [NOTE.D3, NOTE.A3, NOTE.D4, NOTE.G4, NOTE.Fs4, NOTE.D4, NOTE.A3, NOTE.D4] }, // Bar 8: D7sus4->D

  // Section B (Bars 9-16): Gentle Breeze over Sawah
  { bass: NOTE.C3, arp: [NOTE.C4, NOTE.G4, NOTE.B4, NOTE.E5, NOTE.B4, NOTE.G4, NOTE.E4, NOTE.G4] }, // Bar 9: Cmaj7
  { bass: NOTE.G2, arp: [NOTE.G3, NOTE.D4, NOTE.G4, NOTE.B4, NOTE.D5, NOTE.B4, NOTE.G4, NOTE.D4] }, // Bar 10: G
  { bass: NOTE.A2, arp: [NOTE.A3, NOTE.E4, NOTE.G4, NOTE.C5, NOTE.G4, NOTE.E4, NOTE.C4, NOTE.E4] }, // Bar 11: Am7
  { bass: NOTE.B2, arp: [NOTE.B3, NOTE.D4, NOTE.Fs4, NOTE.B4, NOTE.A4, NOTE.Fs4, NOTE.D4, NOTE.B3] }, // Bar 12: Bm7
  { bass: NOTE.C3, arp: [NOTE.C4, NOTE.E4, NOTE.G4, NOTE.D5, NOTE.G4, NOTE.E4, NOTE.C4, NOTE.G3] }, // Bar 13: Cadd9
  { bass: NOTE.E3, arp: [NOTE.E3, NOTE.B3, NOTE.G4, NOTE.B4, NOTE.E4, NOTE.G4, NOTE.B3, NOTE.E4] }, // Bar 14: Em7
  { bass: NOTE.A2, arp: [NOTE.A3, NOTE.C4, NOTE.E4, NOTE.A4, NOTE.G4, NOTE.E4, NOTE.D4, NOTE.C4] }, // Bar 15: Am7
  { bass: NOTE.D3, arp: [NOTE.D3, NOTE.A3, NOTE.D4, NOTE.Fs4, NOTE.A4, NOTE.D5, NOTE.A4, NOTE.Fs4] }, // Bar 16: D -> back to G!
];

// Render Kacapi Arpeggios, Warm Bass & Subtle Bamboo Marimba
chords.forEach((ch, barIdx) => {
  const barStart = barIdx * 4;
  // Warm gentle bass on beat 0 and soft re-anchor on beat 2
  renderWarmBass(barStart, 2.2, ch.bass, 0.17);
  renderWarmBass(barStart + 2.0, 1.8, ch.bass * 1.5, 0.08); // soft fifth

  // Flowing Kacapi 8th-note harp pattern with stereo spread
  ch.arp.forEach((freq, step) => {
    const pan = (step % 2 === 0 ? -0.38 : 0.38);
    const accent = (step === 0 || step === 4) ? 0.135 : 0.095;
    renderKacapiNote(barStart + step * 0.5, freq, accent, pan, 2.0);
  });

  // Gentle Gambang/Bamboo Marimba off-beat sparkle in bars 5..16
  if (barIdx >= 4) {
    renderBambooMarimba(barStart + 1.0, ch.arp[2] * 2.0, 0.052, -0.52);
    renderBambooMarimba(barStart + 2.5, ch.arp[3], 0.048, 0.52);
    if (barIdx % 2 === 1) {
      renderBambooMarimba(barStart + 3.5, ch.arp[4], 0.045, 0.25);
    }
  }
});

// Render Expressive Suling Bambu Melody (G Major Pentatonic with peaceful breathing spaces!)
// Format: [startBeat, durBeats, noteFreq, slideFromFreq]
const sulingMelody = [
  // Phrase 1 (Bars 1-4)
  [0.5,  1.5, NOTE.B4, NOTE.A4],
  [2.0,  1.0, NOTE.D5, null],
  [3.0,  1.0, NOTE.E5, NOTE.D5],
  [4.0,  2.0, NOTE.D5, null],
  [6.0,  1.0, NOTE.B4, null],
  [7.0,  1.0, NOTE.A4, null],
  [8.0,  2.5, NOTE.G4, NOTE.A4],
  [10.5, 0.5, NOTE.A4, null],
  [11.0, 1.0, NOTE.B4, null],
  [12.0, 3.0, NOTE.A4, NOTE.B4],

  // Phrase 2 (Bars 5-8)
  [16.5, 1.0, NOTE.B4, NOTE.A4],
  [17.5, 0.5, NOTE.D5, null],
  [18.0, 1.5, NOTE.E5, null],
  [19.5, 0.5, NOTE.G5, NOTE.E5],
  [20.0, 2.0, NOTE.E5, null],
  [22.0, 1.0, NOTE.D5, null],
  [23.0, 1.0, NOTE.B4, null],
  [24.0, 1.5, NOTE.C5, NOTE.B4],
  [25.5, 0.5, NOTE.B4, null],
  [26.0, 1.5, NOTE.A4, null],
  [28.0, 3.2, NOTE.G4, NOTE.A4],

  // Phrase 3 (Bars 9-12: Soaring warm sawah breeze!)
  [32.5, 1.5, NOTE.E5, NOTE.D5],
  [34.0, 1.0, NOTE.G5, null],
  [35.0, 1.0, NOTE.E5, null],
  [36.0, 2.5, NOTE.D5, NOTE.E5],
  [38.5, 1.5, NOTE.B4, null],
  [40.0, 1.5, NOTE.C5, NOTE.B4],
  [41.5, 0.5, NOTE.D5, null],
  [42.0, 1.5, NOTE.E5, null],
  [44.0, 3.0, NOTE.D5, NOTE.E5],

  // Phrase 4 (Bars 13-16: Gentle resolution back to bar 1)
  [48.5, 1.5, NOTE.E5, NOTE.D5],
  [50.0, 1.0, NOTE.D5, null],
  [51.0, 1.0, NOTE.B4, null],
  [52.0, 2.0, NOTE.G4, NOTE.A4],
  [54.0, 1.0, NOTE.A4, null],
  [55.0, 1.0, NOTE.B4, null],
  [56.0, 2.0, NOTE.A4, NOTE.B4],
  [58.0, 1.5, NOTE.G4, null],
  [60.0, 2.5, NOTE.A4, NOTE.G4],
];

for (const [sb, db, freq, slide] of sulingMelody) {
  renderSulingNote(sb, db, freq, 0.20, 0.05, slide);
}

// ============================================================================
// Circular Warm Stereo Hall Reverb (Zero seam click at loop boundary!)
// ============================================================================
const revL = new Float32Array(TOTAL_SAMPLES);
const revR = new Float32Array(TOTAL_SAMPLES);
const tapsL = [
  [Math.round(0.089 * SAMPLE_RATE), 0.22],
  [Math.round(0.173 * SAMPLE_RATE), 0.16],
  [Math.round(0.281 * SAMPLE_RATE), 0.11],
  [Math.round(0.419 * SAMPLE_RATE), 0.07],
];
const tapsR = [
  [Math.round(0.107 * SAMPLE_RATE), 0.22],
  [Math.round(0.197 * SAMPLE_RATE), 0.16],
  [Math.round(0.313 * SAMPLE_RATE), 0.11],
  [Math.round(0.461 * SAMPLE_RATE), 0.07],
];

for (let i = 0; i < TOTAL_SAMPLES; i++) {
  let wl = left[i];
  let wr = right[i];
  for (const [d, g] of tapsL) {
    const src = (i - d + TOTAL_SAMPLES) % TOTAL_SAMPLES;
    wl += right[src] * g;
  }
  for (const [d, g] of tapsR) {
    const src = (i - d + TOTAL_SAMPLES) % TOTAL_SAMPLES;
    wr += left[src] * g;
  }
  revL[i] = wl;
  revR[i] = wr;
}

// Gentle warm lowpass polish & peak normalization to -2 dB (0.78 peak)
let lpL = 0, lpR = 0, maxPeak = 0.001;
for (let i = 0; i < TOTAL_SAMPLES; i++) {
  lpL = lpL + 0.58 * (revL[i] - lpL);
  lpR = lpR + 0.58 * (revR[i] - lpR);
  revL[i] = lpL;
  revR[i] = lpR;
  maxPeak = Math.max(maxPeak, Math.abs(lpL), Math.abs(lpR));
}

const normGain = 0.78 / maxPeak;

// Write 16-bit Stereo PCM WAV
function writeStereoWav(filePath) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const dataSize = TOTAL_SAMPLES * 4; // 2 channels * 2 bytes
  const buf = Buffer.alloc(44 + dataSize);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);  // PCM
  buf.writeUInt16LE(2, 22);  // Stereo
  buf.writeUInt32LE(SAMPLE_RATE, 24);
  buf.writeUInt32LE(SAMPLE_RATE * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34); // 16-bit
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);

  for (let i = 0; i < TOTAL_SAMPLES; i++) {
    const sl = Math.max(-1, Math.min(1, revL[i] * normGain));
    const sr = Math.max(-1, Math.min(1, revR[i] * normGain));
    buf.writeInt16LE(Math.round(sl * 32767), 44 + i * 4);
    buf.writeInt16LE(Math.round(sr * 32767), 44 + i * 4 + 2);
  }
  fs.writeFileSync(filePath, buf);
}

const outPath = 'audio/bgm/kampung_santai.wav';
writeStereoWav(outPath);
console.log(`Generated ${outPath} (${TOTAL_SEC.toFixed(2)}s seamless stereo loop, ${(fs.statSync(outPath).size / 1024).toFixed(0)} KB).`);
