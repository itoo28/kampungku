/**
 * Generator SFX Spesifik Kampungku (16-bit Mono PCM WAV, 22050 Hz, zero dependencies)
 * Membuat efek suara khas & mudah dibedakan untuk setiap kondisi permainan:
 * - coin_cash.wav         : Suara kasir "Ka-Ching!" + koin logam saat menjual / dapat uang
 * - coin_spend.wav        : Suara denting koin bayar + kertas saat membeli item
 * - land_expand.wav       : Suara palu patok kayu + koin + fanfare perluas/beli lahan
 * - fertilize_sparkle.wav : Suara taburan butiran pupuk + kilau magis naik
 * - npc_greet.wav         : Suara sapaan chibi ramah dua suku kata saat NPC menyapa
 * - crop_ready.wav        : Lonceng lembut saat tanaman matang siap panen
 * - sleep_lullaby.wav     : Nada pengantar tidur hangat turun lembut saat tidur di kasur
 * - morning_chime.wav     : Melodi pagi cerah saat layar Rekap Harian / bangun pagi
 * - bag_rustle.wav        : Suara tas kain/kulit dibuka-tutup saat buka Kotak Loadout
 * - furniture_interact.wav: Suara ketukan/engsel kayu hangat saat interaksi perabot rumah
 * - weather_switch.wav    : Suara hembusan angin + chime halus saat ganti waktu/cuaca
 */
const fs = require('fs');
const path = require('path');

const SR = 22050;

function writeWav(outPath, samples, sampleRate = SR) {
  const dir = path.dirname(outPath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const numSamples = samples.length;
  const dataSize = numSamples * 2;
  const buf = Buffer.alloc(44 + dataSize);

  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);

  for (let i = 0; i < numSamples; i++) {
    const v = Math.max(-1, Math.min(1, samples[i]));
    buf.writeInt16LE(Math.round(v * 32767), 44 + i * 2);
  }
  fs.writeFileSync(outPath, buf);
  console.log(`Generated ${outPath} (${(numSamples / sampleRate).toFixed(2)}s)`);
}

// Deterministic PRNG for crisp repeatable noise
function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return (s / 0xffffffff) * 2 - 1;
  };
}

// Metallic coin tone with realistic inharmonic partials
function metallicBell(t, f0) {
  return (
    Math.sin(2 * Math.PI * f0 * t) * 0.50 +
    Math.sin(2 * Math.PI * f0 * 2.01 * t) * 0.24 +
    Math.sin(2 * Math.PI * f0 * 2.76 * t) * 0.16 +
    Math.sin(2 * Math.PI * f0 * 4.07 * t) * 0.10
  );
}

// 1. coin_cash.wav — Authentic cash-register "Ka-Ching!" + coin jingle (Jual Panen)
function genCoinCash() {
  const dur = 0.56;
  const n = Math.floor(SR * dur);
  const out = new Float32Array(n);
  const rng = makeRng(101);

  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let s = 0;

    // Mechanical drawer "Ka-" latch (0.00 - 0.055s)
    if (t < 0.055) {
      const env = Math.exp(-t * 65) * Math.min(1, t / 0.002);
      s += (rng() * 0.45 + Math.sin(2 * Math.PI * 320 * t) * 0.35 + Math.sin(2 * Math.PI * 840 * t) * 0.25) * env;
    }

    // Quick coin clink #1 at 0.05s
    if (t >= 0.05 && t < 0.24) {
      const dt = t - 0.05;
      const env = Math.exp(-dt * 26) * Math.min(1, dt / 0.002);
      s += metallicBell(dt, 2349.3) * 0.42 * env; // D7 metallic clink
    }

    // Iconic bright register bell "-CHING!" at 0.095s
    if (t >= 0.095) {
      const dt = t - 0.095;
      const env = Math.exp(-dt * 7.5) * Math.min(1, dt / 0.002);
      s += (metallicBell(dt, 1567.98) * 0.48 + metallicBell(dt, 2093.0) * 0.38) * env; // G6 + C7 shimmer
    }

    // Secondary trailing coin jingle at 0.19s
    if (t >= 0.19) {
      const dt = t - 0.19;
      const env = Math.exp(-dt * 18) * Math.min(1, dt / 0.002);
      s += metallicBell(dt, 2637.0) * 0.26 * env; // E7 sparkle
    }

    out[i] = Math.tanh(s * 1.15) * 0.78;
  }
  writeWav(path.join('audio', 'sfx', 'coin_cash.wav'), out);
}

// 2. coin_spend.wav — Crisp double coin drop + paper bill rustle (Beli di Toko)
function genCoinSpend() {
  const dur = 0.38;
  const n = Math.floor(SR * dur);
  const out = new Float32Array(n);
  const rng = makeRng(202);
  let lp = 0;

  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let s = 0;

    // Brief rupiah paper rustle (0.00 - 0.07s)
    if (t < 0.07) {
      const raw = rng();
      lp = lp * 0.65 + raw * 0.35;
      const hp = raw - lp;
      const env = Math.sin((t / 0.07) * Math.PI) * 0.32;
      s += hp * env;
    }

    // Coin clink 1 (0.03s) — higher pitch
    if (t >= 0.03) {
      const dt = t - 0.03;
      const env = Math.exp(-dt * 22) * Math.min(1, dt / 0.002);
      s += metallicBell(dt, 2217.5) * 0.46 * env;
    }

    // Coin clink 2 (0.115s) — slightly brighter harmonic
    if (t >= 0.115) {
      const dt = t - 0.115;
      const env = Math.exp(-dt * 15) * Math.min(1, dt / 0.002);
      s += metallicBell(dt, 2637.0) * 0.56 * env;
    }

    out[i] = Math.tanh(s * 1.1) * 0.75;
  }
  writeWav(path.join('audio', 'sfx', 'coin_spend.wav'), out);
}

// 3. land_expand.wav — Wooden stake hammer + coin clink + celebratory rustic fanfare
function genLandExpand() {
  const dur = 0.72;
  const n = Math.floor(SR * dur);
  const out = new Float32Array(n);
  const rng = makeRng(303);

  const fanfare = [
    { start: 0.18, freq: 523.25 }, // C5
    { start: 0.27, freq: 659.25 }, // E5
    { start: 0.36, freq: 783.99 }, // G5
    { start: 0.45, freq: 1046.5 }, // C6
  ];

  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let s = 0;

    // Two crisp wooden stake thumps (0.00s and 0.095s)
    for (const hit of [0.0, 0.095]) {
      if (t >= hit && t < hit + 0.08) {
        const dt = t - hit;
        const env = Math.exp(-dt * 45) * Math.min(1, dt / 0.002);
        const f = 190 - dt * 650;
        s += (Math.sin(2 * Math.PI * Math.max(80, f) * dt) * 0.55 + rng() * 0.22) * env;
      }
    }

    // Coin clink right at 0.16s
    if (t >= 0.16 && t < 0.36) {
      const dt = t - 0.16;
      const env = Math.exp(-dt * 20) * Math.min(1, dt / 0.002);
      s += metallicBell(dt, 2093.0) * 0.34 * env;
    }

    // Uplifting warm fanfare
    for (const note of fanfare) {
      if (t >= note.start) {
        const dt = t - note.start;
        const env = Math.exp(-dt * 9.0) * Math.min(1, dt / 0.006);
        s += (
          Math.sin(2 * Math.PI * note.freq * dt) * 0.52 +
          Math.sin(2 * Math.PI * note.freq * 2 * dt) * 0.18 +
          Math.sin(2 * Math.PI * note.freq * 3 * dt) * 0.06
        ) * env * 0.52;
      }
    }

    out[i] = Math.tanh(s * 1.1) * 0.78;
  }
  writeWav(path.join('audio', 'sfx', 'land_expand.wav'), out);
}

// 4. fertilize_sparkle.wav — Granular sprinkle + ascending magical shimmer
function genFertilizeSparkle() {
  const dur = 0.44;
  const n = Math.floor(SR * dur);
  const out = new Float32Array(n);
  const rng = makeRng(404);
  const notes = [880, 1108.73, 1318.51, 1760];

  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let s = 0;

    // Sprinkle rustle (0.00 - 0.16s)
    if (t < 0.16) {
      const env = Math.sin((t / 0.16) * Math.PI) * 0.24;
      const pulse = 0.6 + 0.4 * Math.sin(2 * Math.PI * 55 * t);
      s += rng() * env * pulse;
    }

    // Ascending sparkle chime
    for (let k = 0; k < notes.length; k++) {
      const start = 0.05 + k * 0.055;
      if (t >= start) {
        const dt = t - start;
        const env = Math.exp(-dt * 15) * Math.min(1, dt / 0.004);
        s += (Math.sin(2 * Math.PI * notes[k] * dt) * 0.6 + Math.sin(2 * Math.PI * notes[k] * 2 * dt) * 0.22) * env * 0.40;
      }
    }

    out[i] = Math.tanh(s) * 0.72;
  }
  writeWav(path.join('audio', 'sfx', 'fertilize_sparkle.wav'), out);
}

// 5. npc_greet.wav — Friendly 2-syllable chibi voice greeting ("He-lo!")
function genNpcGreet() {
  const dur = 0.24;
  const n = Math.floor(SR * dur);
  const out = new Float32Array(n);

  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let s = 0;

    // Syllable 1 (0.00 - 0.095s): gentle rise 440 -> 540 Hz
    if (t < 0.095) {
      const u = t / 0.095;
      const env = Math.sin(u * Math.PI);
      const freq = 440 + 100 * u;
      s += (Math.sin(2 * Math.PI * freq * t) * 0.65 + Math.sin(2 * Math.PI * freq * 2 * t) * 0.25) * env * 0.55;
    }

    // Syllable 2 (0.105 - 0.23s): cheerful rise 560 -> 720 Hz
    if (t >= 0.105 && t < 0.23) {
      const dt = t - 0.105;
      const u = dt / 0.125;
      const env = Math.sin(u * Math.PI);
      const freq = 560 + 160 * u;
      s += (Math.sin(2 * Math.PI * freq * dt) * 0.65 + Math.sin(2 * Math.PI * freq * 2 * dt) * 0.22) * env * 0.60;
    }

    out[i] = s * 0.65;
  }
  writeWav(path.join('audio', 'sfx', 'npc_greet.wav'), out);
}

// 6. crop_ready.wav — Soft sparkling bell chime when crop matures
function genCropReady() {
  const dur = 0.42;
  const n = Math.floor(SR * dur);
  const out = new Float32Array(n);
  const notes = [
    { start: 0.0, freq: 783.99 },  // G5
    { start: 0.09, freq: 1174.66 }, // D6
  ];

  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let s = 0;
    for (const note of notes) {
      if (t >= note.start) {
        const dt = t - note.start;
        const env = Math.exp(-dt * 11) * Math.min(1, dt / 0.004);
        s += (Math.sin(2 * Math.PI * note.freq * dt) * 0.65 + Math.sin(2 * Math.PI * note.freq * 2 * dt) * 0.2) * env * 0.5;
      }
    }
    out[i] = s * 0.65;
  }
  writeWav(path.join('audio', 'sfx', 'crop_ready.wav'), out);
}

// 7. sleep_lullaby.wav — Cozy descending music-box lullaby for going to bed
function genSleepLullaby() {
  const dur = 0.68;
  const n = Math.floor(SR * dur);
  const out = new Float32Array(n);
  const notes = [
    { start: 0.00, freq: 659.25 }, // E5
    { start: 0.14, freq: 523.25 }, // C5
    { start: 0.28, freq: 392.00 }, // G4
  ];

  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let s = 0;
    for (const note of notes) {
      if (t >= note.start) {
        const dt = t - note.start;
        const env = Math.exp(-dt * 6.5) * Math.min(1, dt / 0.012);
        s += (Math.sin(2 * Math.PI * note.freq * dt) * 0.72 + Math.sin(2 * Math.PI * note.freq * 2 * dt) * 0.14) * env * 0.52;
      }
    }
    out[i] = s * 0.70;
  }
  writeWav(path.join('audio', 'sfx', 'sleep_lullaby.wav'), out);
}

// 8. morning_chime.wav — Bright sunrise melody for Daily Summary / waking up
function genMorningChime() {
  const dur = 0.64;
  const n = Math.floor(SR * dur);
  const out = new Float32Array(n);
  const notes = [
    { start: 0.00, freq: 523.25 }, // C5
    { start: 0.08, freq: 659.25 }, // E5
    { start: 0.16, freq: 783.99 }, // G5
    { start: 0.25, freq: 1046.50 }, // C6
  ];

  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let s = 0;
    for (const note of notes) {
      if (t >= note.start) {
        const dt = t - note.start;
        const env = Math.exp(-dt * 7.0) * Math.min(1, dt / 0.008);
        s += (Math.sin(2 * Math.PI * note.freq * dt) * 0.62 + Math.sin(2 * Math.PI * note.freq * 2 * dt) * 0.20) * env * 0.45;
      }
    }
    out[i] = Math.tanh(s) * 0.72;
  }
  writeWav(path.join('audio', 'sfx', 'morning_chime.wav'), out);
}

// 9. bag_rustle.wav — Tactile cloth/leather pouch rustle + wooden clasp click
function genBagRustle() {
  const dur = 0.22;
  const n = Math.floor(SR * dur);
  const out = new Float32Array(n);
  const rng = makeRng(909);
  let lp = 0;

  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let s = 0;

    // Soft cloth rustle (band-pass noise)
    const raw = rng();
    lp = lp * 0.78 + raw * 0.22;
    const bp = lp * 0.8;
    const rustleEnv = Math.sin(Math.min(1, t / 0.18) * Math.PI) * 0.55;
    s += bp * rustleEnv;

    // Small wooden buckle snap at 0.04s
    if (t >= 0.04 && t < 0.09) {
      const dt = t - 0.04;
      const env = Math.exp(-dt * 75) * Math.min(1, dt / 0.002);
      s += Math.sin(2 * Math.PI * 520 * dt) * 0.42 * env;
    }

    out[i] = Math.tanh(s * 1.2) * 0.72;
  }
  writeWav(path.join('audio', 'sfx', 'bag_rustle.wav'), out);
}

// 10. furniture_interact.wav — Warm hollow wooden knock/tap for home furniture
function genFurnitureInteract() {
  const dur = 0.18;
  const n = Math.floor(SR * dur);
  const out = new Float32Array(n);

  for (let i = 0; i < n; i++) {
    const t = i / SR;
    let s = 0;
    if (t < 0.09) {
      const env = Math.exp(-t * 50) * Math.min(1, t / 0.002);
      s += (Math.sin(2 * Math.PI * 290 * t) * 0.6 + Math.sin(2 * Math.PI * 580 * t) * 0.25) * env;
    }
    if (t >= 0.065) {
      const dt = t - 0.065;
      const env = Math.exp(-dt * 45) * Math.min(1, dt / 0.002);
      s += (Math.sin(2 * Math.PI * 360 * dt) * 0.55 + Math.sin(2 * Math.PI * 720 * dt) * 0.22) * env;
    }
    out[i] = s * 0.72;
  }
  writeWav(path.join('audio', 'sfx', 'furniture_interact.wav'), out);
}

// 11. weather_switch.wav — Gentle breeze whoosh + soft chime for time/weather toggle
function genWeatherSwitch() {
  const dur = 0.30;
  const n = Math.floor(SR * dur);
  const out = new Float32Array(n);
  const rng = makeRng(1111);
  let lp = 0;

  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const raw = rng();
    lp = lp * 0.85 + raw * 0.15;
    const whooshEnv = Math.sin((t / dur) * Math.PI) * 0.35;
    const chimeEnv = Math.exp(-t * 14) * Math.min(1, t / 0.008);
    const freq = 620 + t * 480;
    const s = lp * whooshEnv + Math.sin(2 * Math.PI * freq * t) * 0.36 * chimeEnv;
    out[i] = s * 0.72;
  }
  writeWav(path.join('audio', 'sfx', 'weather_switch.wav'), out);
}

genCoinCash();
genCoinSpend();
genLandExpand();
genFertilizeSparkle();
genNpcGreet();
genCropReady();
genSleepLullaby();
genMorningChime();
genBagRustle();
genFurnitureInteract();
genWeatherSwitch();
console.log('All 11 specific SFX WAVs generated successfully!');
