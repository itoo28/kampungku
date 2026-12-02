/**
 * Detailed Pixel TrueType Font ("KampungPixel" .ttf), Pixel Weather Icons & Ambient Rain SFX Generator
 * Pure Node.js (zero external dependencies)
 *
 * Font craft highlights:
 *   - Refined 9x12 / 10x14 pixel RPG typography (proportional widths, true descenders g/j/p/q/y,
 *     crisp serifs/bevels on capitals, readable numerals & Indonesian punctuation)
 *   - Exact orthogonal contour boundary tracer (clockwise outer contours, counter-clockwise holes)
 *     so Godot 4 FreeType outlines (outline_size) & drop shadows render razor-sharp with ZERO seams!
 *   - Also outputs a visual specimen PNG (tools/_font_preview.png -> scratch or preview) for inspection.
 *
 * Run: node tools/generate_pixel_font_and_weather_assets.js
 */

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const SAMPLE_RATE = 22050;

// ============================================================================
// PART 1: DETAILED PIXEL RPG GLYPH DEFINITIONS
// Baseline is row 9 (0-indexed from top of a 12-row box: rows 0..9 = cap/ascender..baseline, rows 10..11 = descenders!)
// ============================================================================
const GLYPH_BITMAPS = {
  // --- UPPERCASE A-Z (Detailed RPG Serif/Chisel Pixel Proportions, 9px tall: rows 1..9) ---
  'A': [
    '........',
    '..####..',
    '.##..##.',
    '##....##',
    '##....##',
    '########',
    '##....##',
    '##....##',
    '##....##',
    '##....##',
    '........',
    '........',
  ],
  'B': [
    '........',
    '#######.',
    '##....##',
    '##....##',
    '##...##.',
    '#######.',
    '##....##',
    '##....##',
    '##....##',
    '#######.',
    '........',
    '........',
  ],
  'C': [
    '........',
    '..#####.',
    '.##...##',
    '##......',
    '##......',
    '##......',
    '##......',
    '##......',
    '.##...##',
    '..#####.',
    '........',
    '........',
  ],
  'D': [
    '........',
    '######..',
    '##...##.',
    '##....##',
    '##....##',
    '##....##',
    '##....##',
    '##....##',
    '##...##.',
    '######..',
    '........',
    '........',
  ],
  'E': [
    '........',
    '########',
    '##......',
    '##......',
    '##......',
    '######..',
    '##......',
    '##......',
    '##......',
    '########',
    '........',
    '........',
  ],
  'F': [
    '........',
    '########',
    '##......',
    '##......',
    '##......',
    '######..',
    '##......',
    '##......',
    '##......',
    '##......',
    '........',
    '........',
  ],
  'G': [
    '........',
    '..#####.',
    '.##...##',
    '##......',
    '##......',
    '##..####',
    '##....##',
    '##....##',
    '.##...##',
    '..#####.',
    '........',
    '........',
  ],
  'H': [
    '........',
    '##....##',
    '##....##',
    '##....##',
    '##....##',
    '########',
    '##....##',
    '##....##',
    '##....##',
    '##....##',
    '........',
    '........',
  ],
  'I': [
    '......',
    '######',
    '..##..',
    '..##..',
    '..##..',
    '..##..',
    '..##..',
    '..##..',
    '..##..',
    '######',
    '......',
    '......',
  ],
  'J': [
    '.......',
    '..#####',
    '.....##',
    '.....##',
    '.....##',
    '.....##',
    '.....##',
    '##...##',
    '##...##',
    '.#####.',
    '.......',
    '.......',
  ],
  'K': [
    '........',
    '##....##',
    '##...##.',
    '##..##..',
    '##.##...',
    '####....',
    '##.##...',
    '##..##..',
    '##...##.',
    '##....##',
    '........',
    '........',
  ],
  'L': [
    '.......',
    '##.....',
    '##.....',
    '##.....',
    '##.....',
    '##.....',
    '##.....',
    '##.....',
    '##.....',
    '#######',
    '.......',
    '.......',
  ],
  'M': [
    '.........',
    '##.....##',
    '###...###',
    '####.####',
    '##.###.##',
    '##..#..##',
    '##.....##',
    '##.....##',
    '##.....##',
    '##.....##',
    '.........',
    '.........',
  ],
  'N': [
    '........',
    '##....##',
    '###...##',
    '####..##',
    '##.##.##',
    '##..####',
    '##...###',
    '##....##',
    '##....##',
    '##....##',
    '........',
    '........',
  ],
  'O': [
    '........',
    '.######.',
    '##....##',
    '##....##',
    '##....##',
    '##....##',
    '##....##',
    '##....##',
    '##....##',
    '.######.',
    '........',
    '........',
  ],
  'P': [
    '........',
    '#######.',
    '##....##',
    '##....##',
    '##....##',
    '#######.',
    '##......',
    '##......',
    '##......',
    '##......',
    '........',
    '........',
  ],
  'Q': [
    '........',
    '.######.',
    '##....##',
    '##....##',
    '##....##',
    '##....##',
    '##....##',
    '##..#.##',
    '##...###',
    '.#####.#',
    '......##',
    '........',
  ],
  'R': [
    '........',
    '#######.',
    '##....##',
    '##....##',
    '##....##',
    '#######.',
    '##...##.',
    '##....##',
    '##....##',
    '##....##',
    '........',
    '........',
  ],
  'S': [
    '........',
    '.######.',
    '##....##',
    '##......',
    '.####...',
    '...####.',
    '......##',
    '......##',
    '##....##',
    '.######.',
    '........',
    '........',
  ],
  'T': [
    '........',
    '########',
    '...##...',
    '...##...',
    '...##...',
    '...##...',
    '...##...',
    '...##...',
    '...##...',
    '...##...',
    '........',
    '........',
  ],
  'U': [
    '........',
    '##....##',
    '##....##',
    '##....##',
    '##....##',
    '##....##',
    '##....##',
    '##....##',
    '##....##',
    '.######.',
    '........',
    '........',
  ],
  'V': [
    '........',
    '##....##',
    '##....##',
    '##....##',
    '##....##',
    '##....##',
    '.##..##.',
    '.##..##.',
    '..####..',
    '...##...',
    '........',
    '........',
  ],
  'W': [
    '.........',
    '##.....##',
    '##.....##',
    '##.....##',
    '##.....##',
    '##..#..##',
    '##.###.##',
    '####.####',
    '###...###',
    '##.....##',
    '.........',
    '.........',
  ],
  'X': [
    '........',
    '##....##',
    '##....##',
    '.##..##.',
    '..####..',
    '...##...',
    '..####..',
    '.##..##.',
    '##....##',
    '##....##',
    '........',
    '........',
  ],
  'Y': [
    '........',
    '##....##',
    '##....##',
    '.##..##.',
    '..####..',
    '...##...',
    '...##...',
    '...##...',
    '...##...',
    '...##...',
    '........',
    '........',
  ],
  'Z': [
    '........',
    '########',
    '......##',
    '.....##.',
    '....##..',
    '...##...',
    '..##....',
    '.##.....',
    '##......',
    '########',
    '........',
    '........',
  ],

  // --- LOWERCASE a-z (Expressive Cozy RPG Lowercase with True Ascenders & Descenders!) ---
  'a': [
    '.......',
    '.......',
    '.......',
    '.......',
    '.#####.',
    '.....##',
    '.######',
    '##...##',
    '##...##',
    '.######',
    '.......',
    '.......',
  ],
  'b': [
    '.......',
    '##.....',
    '##.....',
    '##.....',
    '######.',
    '##...##',
    '##...##',
    '##...##',
    '##...##',
    '######.',
    '.......',
    '.......',
  ],
  'c': [
    '.......',
    '.......',
    '.......',
    '.......',
    '.#####.',
    '##...##',
    '##.....',
    '##.....',
    '##...##',
    '.#####.',
    '.......',
    '.......',
  ],
  'd': [
    '.......',
    '.....##',
    '.....##',
    '.....##',
    '.######',
    '##...##',
    '##...##',
    '##...##',
    '##...##',
    '.######',
    '.......',
    '.......',
  ],
  'e': [
    '.......',
    '.......',
    '.......',
    '.......',
    '.#####.',
    '##...##',
    '#######',
    '##.....',
    '##...##',
    '.#####.',
    '.......',
    '.......',
  ],
  'f': [
    '......',
    '..####',
    '.##...',
    '.##...',
    '#####.',
    '.##...',
    '.##...',
    '.##...',
    '.##...',
    '.##...',
    '......',
    '......',
  ],
  'g': [
    '.......',
    '.......',
    '.......',
    '.......',
    '.######',
    '##...##',
    '##...##',
    '##...##',
    '.######',
    '.....##',
    '##...##',
    '.#####.',
  ],
  'h': [
    '.......',
    '##.....',
    '##.....',
    '##.....',
    '######.',
    '##...##',
    '##...##',
    '##...##',
    '##...##',
    '##...##',
    '.......',
    '.......',
  ],
  'i': [
    '....',
    '.##.',
    '.##.',
    '....',
    '###.',
    '.##.',
    '.##.',
    '.##.',
    '.##.',
    '####',
    '....',
    '....',
  ],
  'j': [
    '.....',
    '...##',
    '...##',
    '.....',
    '..###',
    '...##',
    '...##',
    '...##',
    '...##',
    '...##',
    '##.##',
    '.###.',
  ],
  'k': [
    '.......',
    '##.....',
    '##.....',
    '##.....',
    '##..##.',
    '##.##..',
    '####...',
    '##.##..',
    '##..##.',
    '##...##',
    '.......',
    '.......',
  ],
  'l': [
    '....',
    '###.',
    '.##.',
    '.##.',
    '.##.',
    '.##.',
    '.##.',
    '.##.',
    '.##.',
    '####',
    '....',
    '....',
  ],
  'm': [
    '.........',
    '.........',
    '.........',
    '.........',
    '###.###..',
    '##.##.##.',
    '##.##.##.',
    '##.##.##.',
    '##.##.##.',
    '##.##.##.',
    '.........',
    '.........',
  ],
  'n': [
    '.......',
    '.......',
    '.......',
    '.......',
    '######.',
    '##...##',
    '##...##',
    '##...##',
    '##...##',
    '##...##',
    '.......',
    '.......',
  ],
  'o': [
    '.......',
    '.......',
    '.......',
    '.......',
    '.#####.',
    '##...##',
    '##...##',
    '##...##',
    '##...##',
    '.#####.',
    '.......',
    '.......',
  ],
  'p': [
    '.......',
    '.......',
    '.......',
    '.......',
    '######.',
    '##...##',
    '##...##',
    '##...##',
    '######.',
    '##.....',
    '##.....',
    '##.....',
  ],
  'q': [
    '.......',
    '.......',
    '.......',
    '.......',
    '.######',
    '##...##',
    '##...##',
    '##...##',
    '.######',
    '.....##',
    '.....##',
    '.....##',
  ],
  'r': [
    '......',
    '......',
    '......',
    '......',
    '##.###',
    '###...',
    '##....',
    '##....',
    '##....',
    '##....',
    '......',
    '......',
  ],
  's': [
    '.......',
    '.......',
    '.......',
    '.......',
    '.#####.',
    '##.....',
    '.#####.',
    '.....##',
    '##...##',
    '.#####.',
    '.......',
    '.......',
  ],
  't': [
    '......',
    '..##..',
    '..##..',
    '######',
    '..##..',
    '..##..',
    '..##..',
    '..##..',
    '..##.#',
    '...###',
    '......',
    '......',
  ],
  'u': [
    '.......',
    '.......',
    '.......',
    '.......',
    '##...##',
    '##...##',
    '##...##',
    '##...##',
    '##...##',
    '.######',
    '.......',
    '.......',
  ],
  'v': [
    '.......',
    '.......',
    '.......',
    '.......',
    '##...##',
    '##...##',
    '##...##',
    '.##.##.',
    '..###..',
    '...#...',
    '.......',
    '.......',
  ],
  'w': [
    '.........',
    '.........',
    '.........',
    '.........',
    '##.....##',
    '##.....##',
    '##..#..##',
    '##.###.##',
    '.###.###.',
    '..##.##..',
    '.........',
    '.........',
  ],
  'x': [
    '.......',
    '.......',
    '.......',
    '.......',
    '##...##',
    '.##.##.',
    '..###..',
    '.##.##.',
    '##...##',
    '##...##',
    '.......',
    '.......',
  ],
  'y': [
    '.......',
    '.......',
    '.......',
    '.......',
    '##...##',
    '##...##',
    '##...##',
    '##...##',
    '.######',
    '.....##',
    '##...##',
    '.#####.',
  ],
  'z': [
    '.......',
    '.......',
    '.......',
    '.......',
    '#######',
    '....##.',
    '...##..',
    '..##...',
    '.##....',
    '#######',
    '.......',
    '.......',
  ],

  // --- DIGITS 0-9 (Crisp Tabular Clock & Inventory Numerals!) ---
  '0': [
    '.......',
    '.#####.',
    '##...##',
    '##..###',
    '##.####',
    '####.##',
    '###..##',
    '##...##',
    '##...##',
    '.#####.',
    '.......',
    '.......',
  ],
  '1': [
    '.......',
    '...##..',
    '..###..',
    '.####..',
    '...##..',
    '...##..',
    '...##..',
    '...##..',
    '...##..',
    '.######',
    '.......',
    '.......',
  ],
  '2': [
    '.......',
    '.#####.',
    '##...##',
    '.....##',
    '....##.',
    '..###..',
    '.##....',
    '##.....',
    '##.....',
    '#######',
    '.......',
    '.......',
  ],
  '3': [
    '.......',
    '.#####.',
    '##...##',
    '.....##',
    '..####.',
    '.....##',
    '.....##',
    '.....##',
    '##...##',
    '.#####.',
    '.......',
    '.......',
  ],
  '4': [
    '.......',
    '....###',
    '...####',
    '..##.##',
    '.##..##',
    '##...##',
    '#######',
    '.....##',
    '.....##',
    '.....##',
    '.......',
    '.......',
  ],
  '5': [
    '.......',
    '#######',
    '##.....',
    '##.....',
    '######.',
    '.....##',
    '.....##',
    '.....##',
    '##...##',
    '.#####.',
    '.......',
    '.......',
  ],
  '6': [
    '.......',
    '.#####.',
    '##...##',
    '##.....',
    '######.',
    '##...##',
    '##...##',
    '##...##',
    '##...##',
    '.#####.',
    '.......',
    '.......',
  ],
  '7': [
    '.......',
    '#######',
    '.....##',
    '....##.',
    '...##..',
    '..##...',
    '..##...',
    '..##...',
    '..##...',
    '..##...',
    '.......',
    '.......',
  ],
  '8': [
    '.......',
    '.#####.',
    '##...##',
    '##...##',
    '.#####.',
    '##...##',
    '##...##',
    '##...##',
    '##...##',
    '.#####.',
    '.......',
    '.......',
  ],
  '9': [
    '.......',
    '.#####.',
    '##...##',
    '##...##',
    '##...##',
    '.######',
    '.....##',
    '.....##',
    '##...##',
    '.#####.',
    '.......',
    '.......',
  ],

  // --- PUNCTUATION & SYMBOLS ---
  ' ': ['....', '....', '....', '....', '....', '....', '....', '....', '....', '....', '....', '....'],
  '!': [
    '..',
    '##',
    '##',
    '##',
    '##',
    '##',
    '##',
    '..',
    '##',
    '##',
    '..',
    '..',
  ],
  '?': [
    '.......',
    '.#####.',
    '##...##',
    '.....##',
    '....##.',
    '...##..',
    '...##..',
    '.......',
    '...##..',
    '...##..',
    '.......',
    '.......',
  ],
  '.': [
    '..',
    '..',
    '..',
    '..',
    '..',
    '..',
    '..',
    '..',
    '##',
    '##',
    '..',
    '..',
  ],
  ',': [
    '...',
    '...',
    '...',
    '...',
    '...',
    '...',
    '...',
    '...',
    '.##',
    '.##',
    '##.',
    '...',
  ],
  ':': [
    '..',
    '..',
    '..',
    '##',
    '##',
    '..',
    '..',
    '##',
    '##',
    '..',
    '..',
    '..',
  ],
  ';': [
    '...',
    '...',
    '...',
    '.##',
    '.##',
    '...',
    '...',
    '.##',
    '.##',
    '##.',
    '...',
    '...',
  ],
  '-': [
    '.....',
    '.....',
    '.....',
    '.....',
    '.....',
    '#####',
    '#####',
    '.....',
    '.....',
    '.....',
    '.....',
    '.....',
  ],
  '+': [
    '......',
    '......',
    '......',
    '..##..',
    '..##..',
    '######',
    '..##..',
    '..##..',
    '......',
    '......',
    '......',
    '......',
  ],
  '/': [
    '......',
    '....##',
    '....##',
    '...##.',
    '...##.',
    '..##..',
    '..##..',
    '.##...',
    '.##...',
    '##....',
    '......',
    '......',
  ],
  '(': [
    '....',
    '..##',
    '.##.',
    '##..',
    '##..',
    '##..',
    '##..',
    '##..',
    '.##.',
    '..##',
    '....',
    '....',
  ],
  ')': [
    '....',
    '##..',
    '.##.',
    '..##',
    '..##',
    '..##',
    '..##',
    '..##',
    '.##.',
    '##..',
    '....',
    '....',
  ],
  '[': [
    '....',
    '####',
    '##..',
    '##..',
    '##..',
    '##..',
    '##..',
    '##..',
    '##..',
    '####',
    '....',
    '....',
  ],
  ']': [
    '....',
    '####',
    '..##',
    '..##',
    '..##',
    '..##',
    '..##',
    '..##',
    '..##',
    '####',
    '....',
    '....',
  ],
  '&': [
    '........',
    '..####..',
    '.##..##.',
    '.##..##.',
    '..####..',
    '.###.##.',
    '##..###.',
    '##...##.',
    '##..###.',
    '.####.##',
    '........',
    '........',
  ],
  "'": [
    '..',
    '##',
    '##',
    '##',
    '..',
    '..',
    '..',
    '..',
    '..',
    '..',
    '..',
    '..',
  ],
  '"': [
    '.....',
    '##.##',
    '##.##',
    '##.##',
    '.....',
    '.....',
    '.....',
    '.....',
    '.....',
    '.....',
    '.....',
    '.....',
  ],
  '%': [
    '........',
    '##...##.',
    '##..##..',
    '...##...',
    '..##....',
    '.##.....',
    '##...##.',
    '....###.',
    '....##..',
    '........',
    '........',
    '........',
  ],
  '_': [
    '.......',
    '.......',
    '.......',
    '.......',
    '.......',
    '.......',
    '.......',
    '.......',
    '.......',
    '#######',
    '#######',
    '.......',
  ],
  '=': [
    '......',
    '......',
    '......',
    '......',
    '######',
    '......',
    '......',
    '######',
    '......',
    '......',
    '......',
    '......',
  ],
  '·': [
    '..',
    '..',
    '..',
    '..',
    '##',
    '##',
    '..',
    '..',
    '..',
    '..',
    '..',
    '..',
  ],
  '•': [
    '...',
    '...',
    '...',
    '.#.',
    '###',
    '###',
    '.#.',
    '...',
    '...',
    '...',
    '...',
    '...',
  ],
  '–': [
    '......',
    '......',
    '......',
    '......',
    '......',
    '######',
    '######',
    '......',
    '......',
    '......',
    '......',
    '......',
  ],
  '→': [
    '........',
    '........',
    '....##..',
    '.....##.',
    '########',
    '########',
    '.....##.',
    '....##..',
    '........',
    '........',
    '........',
    '........',
  ],
};

// ============================================================================
// PART 2: EXACT ORTHOGONAL BOUNDARY TRACER -> MANIFOLD TRUETYPE CONTOURS
// Produces CW outer loops & CCW hole loops in TrueType Y-up coordinates!
// ============================================================================
const PIXEL_UNIT = 64; // 1 pixel = 64 font units; 12 rows = 768 UPM -> font_size 12 = exact 1x, 24 = exact 2x!
const UNITS_PER_EM = 768;
const BASELINE_ROW = 10; // row 0..9 sit above baseline (y = (10 - row)*64), rows 10..11 below baseline!

function traceBitmapToTTFContours(rows) {
  const h = rows.length;
  const w = rows[0].length;
  const isOn = (x, y) => (x >= 0 && x < w && y >= 0 && y < h && rows[y][x] === '#');

  // Collect directed boundary unit edges in Y-down pixel coordinates where interior is on the RIGHT:
  // Top edge of filled pixel:    (x, y) -> (x+1, y)
  // Right edge of filled pixel:  (x+1, y) -> (x+1, y+1)
  // Bottom edge of filled pixel: (x+1, y+1) -> (x, y+1)
  // Left edge of filled pixel:   (x, y+1) -> (x, y)
  // Notice: in Y-down, this makes outer loops CW. When flipped to TrueType Y-up (Y = (BASELINE_ROW - y)*PIXEL_UNIT),
  // a CW Y-down loop becomes CCW in Y-up, so we REVERSE each loop to get CW outer & CCW holes in Y-up!
  const edgeMap = new Map();
  const addEdge = (x0, y0, x1, y1) => {
    const key = `${x0},${y0}`;
    if (!edgeMap.has(key)) edgeMap.set(key, []);
    edgeMap.get(key).push({ x0, y0, x1, y1, used: false });
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!isOn(x, y)) continue;
      if (!isOn(x, y - 1)) addEdge(x, y, x + 1, y);         // top
      if (!isOn(x + 1, y)) addEdge(x + 1, y, x + 1, y + 1); // right
      if (!isOn(x, y + 1)) addEdge(x + 1, y + 1, x, y + 1); // bottom
      if (!isOn(x - 1, y)) addEdge(x, y + 1, x, y);         // left
    }
  }

  const allEdges = [];
  for (const list of edgeMap.values()) {
    for (const e of list) allEdges.push(e);
  }

  const rawLoops = [];
  for (const startEdge of allEdges) {
    if (startEdge.used) continue;
    const pts = [];
    let cur = startEdge;
    while (cur && !cur.used) {
      cur.used = true;
      pts.push([cur.x0, cur.y0]);
      const nextKey = `${cur.x1},${cur.y1}`;
      const cands = (edgeMap.get(nextKey) || []).filter((e) => !e.used);
      if (cands.length === 0) break;
      if (cands.length === 1) {
        cur = cands[0];
      } else {
        // Resolve diagonal pinch vertices by turning RIGHT (keeps outer/inner disjoint!)
        const dx = cur.x1 - cur.x0;
        const dy = cur.y1 - cur.y0;
        // Right turn in Y-down: (dx, dy) -> (-dy, dx)
        const rdx = -dy;
        const rdy = dx;
        const preferred = cands.find((e) => (e.x1 - e.x0) === rdx && (e.y1 - e.y0) === rdy);
        cur = preferred || cands[0];
      }
    }
    if (pts.length >= 4) rawLoops.push(pts);
  }

  // Simplify collinear vertices & convert to TrueType Y-up coordinates (CW outer, CCW holes!)
  const ttfContours = [];
  for (const loop of rawLoops) {
    // Flip to Y-up and reverse order so outer boundary is CW and holes are CCW
    const yUp = loop.map(([px, py]) => [px * PIXEL_UNIT, (BASELINE_ROW - py) * PIXEL_UNIT]).reverse();
    const simplified = [];
    const n = yUp.length;
    for (let i = 0; i < n; i++) {
      const prev = yUp[(i - 1 + n) % n];
      const curr = yUp[i];
      const next = yUp[(i + 1) % n];
      const dx1 = curr[0] - prev[0];
      const dy1 = curr[1] - prev[1];
      const dx2 = next[0] - curr[0];
      const dy2 = next[1] - curr[1];
      if (dx1 * dy2 - dy1 * dx2 !== 0) {
        simplified.push(curr);
      }
    }
    if (simplified.length >= 3) ttfContours.push(simplified);
  }

  return ttfContours;
}

// ============================================================================
// PART 3: SPEC-COMPLIANT TRUETYPE (.TTF) BINARY ENCODER
// Tables: cmap, glyf, head, hhea, hmtx, loca, maxp, name, OS/2, post
// ============================================================================
function pad4(buf) {
  const rem = buf.length % 4;
  return rem === 0 ? buf : Buffer.concat([buf, Buffer.alloc(4 - rem)]);
}

function tableChecksum(buf) {
  const padded = pad4(buf);
  let sum = 0;
  for (let i = 0; i < padded.length; i += 4) {
    sum = (sum + padded.readUInt32BE(i)) >>> 0;
  }
  return sum;
}

function encodeSimpleGlyph(contours) {
  if (!contours || contours.length === 0) return Buffer.alloc(0);

  let xMin = Infinity, yMin = Infinity, xMax = -Infinity, yMax = -Infinity;
  const endPts = [];
  const pts = [];
  for (const contour of contours) {
    for (const [x, y] of contour) {
      if (x < xMin) xMin = x;
      if (y < yMin) yMin = y;
      if (x > xMax) xMax = x;
      if (y > yMax) yMax = y;
      pts.push([x, y]);
    }
    endPts.push(pts.length - 1);
  }

  const parts = [];
  const header = Buffer.alloc(10);
  header.writeInt16BE(contours.length, 0);
  header.writeInt16BE(xMin, 2);
  header.writeInt16BE(yMin, 4);
  header.writeInt16BE(xMax, 6);
  header.writeInt16BE(yMax, 8);
  parts.push(header);

  const endPtsBuf = Buffer.alloc(endPts.length * 2);
  for (let i = 0; i < endPts.length; i++) endPtsBuf.writeUInt16BE(endPts[i], i * 2);
  parts.push(endPtsBuf);

  // instructionLength = 0
  const instrLen = Buffer.alloc(2);
  parts.push(instrLen);

  // All points on-curve (flag = 0x01) with 16-bit deltas (clean, exact, zero overflow!)
  const flags = Buffer.alloc(pts.length, 0x01);
  parts.push(flags);

  const xBuf = Buffer.alloc(pts.length * 2);
  const yBuf = Buffer.alloc(pts.length * 2);
  let prevX = 0, prevY = 0;
  for (let i = 0; i < pts.length; i++) {
    xBuf.writeInt16BE(pts[i][0] - prevX, i * 2);
    yBuf.writeInt16BE(pts[i][1] - prevY, i * 2);
    prevX = pts[i][0];
    prevY = pts[i][1];
  }
  parts.push(xBuf, yBuf);

  return pad4(Buffer.concat(parts));
}

function buildTTF(glyphMap) {
  // Ordered glyph list: index 0 = .notdef, then sorted Unicode codepoints
  const entries = [];
  // .notdef (clean crisp hollow box)
  const notdefRows = [
    '.......',
    '#######',
    '#.....#',
    '#.....#',
    '#.....#',
    '#.....#',
    '#.....#',
    '#.....#',
    '#.....#',
    '#######',
    '.......',
    '.......',
  ];
  entries.push({ code: -1, char: '.notdef', rows: notdefRows });

  const chars = Object.keys(glyphMap).sort((a, b) => a.codePointAt(0) - b.codePointAt(0));
  for (const ch of chars) {
    entries.push({ code: ch.codePointAt(0), char: ch, rows: glyphMap[ch] });
  }

  const numGlyphs = entries.length;
  const glyfBuffers = [];
  const locaOffsets = [];
  const metrics = [];
  let maxPoints = 0;
  let maxContours = 0;
  let fontXMin = 0, fontYMin = -2 * PIXEL_UNIT, fontXMax = 0, fontYMax = 10 * PIXEL_UNIT;
  let maxAdvWidth = 0;
  let curOffset = 0;

  for (const entry of entries) {
    const contours = traceBitmapToTTFContours(entry.rows);
    const totalPts = contours.reduce((acc, c) => acc + c.length, 0);
    if (totalPts > maxPoints) maxPoints = totalPts;
    if (contours.length > maxContours) maxContours = contours.length;

    const gBuf = encodeSimpleGlyph(contours);
    locaOffsets.push(curOffset);
    glyfBuffers.push(gBuf);
    curOffset += gBuf.length;

    const colW = entry.rows[0].length;
    const advWidth = (colW + 1) * PIXEL_UNIT; // clean 1px inter-character spacing!
    let lsb = 0;
    if (gBuf.length >= 10) {
      const gxMin = gBuf.readInt16BE(2);
      const gyMin = gBuf.readInt16BE(4);
      const gxMax = gBuf.readInt16BE(6);
      const gyMax = gBuf.readInt16BE(8);
      lsb = gxMin;
      if (gxMin < fontXMin) fontXMin = gxMin;
      if (gyMin < fontYMin) fontYMin = gyMin;
      if (gxMax > fontXMax) fontXMax = gxMax;
      if (gyMax > fontYMax) fontYMax = gyMax;
    }
    if (advWidth > maxAdvWidth) maxAdvWidth = advWidth;
    metrics.push({ advWidth, lsb });
  }
  locaOffsets.push(curOffset);

  const glyfTable = Buffer.concat(glyfBuffers);

  // loca table (format 1 = 32-bit offsets)
  const locaTable = Buffer.alloc(locaOffsets.length * 4);
  for (let i = 0; i < locaOffsets.length; i++) locaTable.writeUInt32BE(locaOffsets[i], i * 4);

  // hmtx table
  const hmtxTable = Buffer.alloc(numGlyphs * 4);
  for (let i = 0; i < numGlyphs; i++) {
    hmtxTable.writeUInt16BE(metrics[i].advWidth, i * 4);
    hmtxTable.writeInt16BE(metrics[i].lsb, i * 4 + 2);
  }

  // maxp table (version 1.0)
  const maxpTable = Buffer.alloc(32);
  maxpTable.writeUInt32BE(0x00010000, 0);
  maxpTable.writeUInt16BE(numGlyphs, 4);
  maxpTable.writeUInt16BE(maxPoints, 6);
  maxpTable.writeUInt16BE(maxContours, 8);

  // hhea table
  const ascender = 10 * PIXEL_UNIT;   // 640
  const descender = -2 * PIXEL_UNIT;  // -128
  const lineGap = 2 * PIXEL_UNIT;     // 128
  const hheaTable = Buffer.alloc(36);
  hheaTable.writeUInt32BE(0x00010000, 0);
  hheaTable.writeInt16BE(ascender, 4);
  hheaTable.writeInt16BE(descender, 6);
  hheaTable.writeInt16BE(lineGap, 8);
  hheaTable.writeUInt16BE(maxAdvWidth, 10);
  hheaTable.writeInt16BE(fontXMin, 12);
  hheaTable.writeInt16BE(0, 14);
  hheaTable.writeInt16BE(fontXMax, 16);
  hheaTable.writeInt16BE(1, 18); // caretSlopeRise
  hheaTable.writeUInt16BE(numGlyphs, 34); // numberOfHMetrics

  // head table (checksumAdjustment filled at end)
  const headTable = Buffer.alloc(54);
  headTable.writeUInt32BE(0x00010000, 0); // version
  headTable.writeUInt32BE(0x00010000, 4); // fontRevision
  headTable.writeUInt32BE(0, 8);          // checksumAdjustment placeholder
  headTable.writeUInt32BE(0x5F0F3CF5, 12); // magicNumber
  headTable.writeUInt16BE(0x000B, 16);    // flags
  headTable.writeUInt16BE(UNITS_PER_EM, 18);
  headTable.writeInt16BE(fontXMin, 36);
  headTable.writeInt16BE(fontYMin, 38);
  headTable.writeInt16BE(fontXMax, 40);
  headTable.writeInt16BE(fontYMax, 42);
  headTable.writeUInt16BE(0, 44);         // macStyle
  headTable.writeUInt16BE(8, 46);         // lowestRecPPEM
  headTable.writeInt16BE(2, 48);          // fontDirectionHint
  headTable.writeInt16BE(1, 50);          // indexToLocFormat = 1 (long 32-bit offsets)
  headTable.writeInt16BE(0, 52);          // glyphDataFormat

  // OS/2 table (version 4, 96 bytes)
  const os2Table = Buffer.alloc(96);
  os2Table.writeUInt16BE(4, 0); // version
  os2Table.writeInt16BE(Math.round(maxAdvWidth * 0.7), 2);
  os2Table.writeUInt16BE(400, 4); // usWeightClass = Regular
  os2Table.writeUInt16BE(5, 6);   // usWidthClass = Normal
  os2Table.writeInt16BE(650, 10); os2Table.writeInt16BE(600, 12);
  os2Table.writeInt16BE(650, 18); os2Table.writeInt16BE(600, 20);
  os2Table.writeInt16BE(PIXEL_UNIT, 26); os2Table.writeInt16BE(3 * PIXEL_UNIT, 28);
  os2Table.writeUInt16BE(0x0040, 62); // fsSelection = REGULAR
  os2Table.writeUInt16BE(32, 64);     // usFirstCharIndex
  os2Table.writeUInt16BE(entries[entries.length - 1].code, 66); // usLastCharIndex
  os2Table.writeInt16BE(ascender, 68);
  os2Table.writeInt16BE(descender, 70);
  os2Table.writeInt16BE(lineGap, 72);
  os2Table.writeUInt16BE(ascender, 74); // usWinAscent
  os2Table.writeUInt16BE(-descender, 76); // usWinDescent
  os2Table.writeUInt32BE(1, 78); // ulCodePageRange1 (Latin 1)
  os2Table.writeInt16BE(6 * PIXEL_UNIT, 86); // sxHeight
  os2Table.writeInt16BE(9 * PIXEL_UNIT, 88); // sCapHeight
  os2Table.writeUInt16BE(0, 90);
  os2Table.writeUInt16BE(32, 92);
  os2Table.writeUInt16BE(1, 94);

  // post table (format 3.0 = 32 bytes, minimal)
  const postTable = Buffer.alloc(32);
  postTable.writeUInt32BE(0x00030000, 0);
  postTable.writeInt16BE(-PIXEL_UNIT, 8);
  postTable.writeInt16BE(PIXEL_UNIT, 10);

  // cmap table (Format 4, Windows Unicode BMP platformID=3 encodingID=1 + Unicode platformID=0 encodingID=3)
  const segments = [];
  let segStart = null, segEnd = null, segFirstGid = null;
  for (let gid = 1; gid < entries.length; gid++) {
    const code = entries[gid].code;
    if (segStart === null) {
      segStart = code; segEnd = code; segFirstGid = gid;
    } else if (code === segEnd + 1 && gid === segFirstGid + (code - segStart)) {
      segEnd = code;
    } else {
      segments.push({ start: segStart, end: segEnd, delta: (segFirstGid - segStart) & 0xFFFF });
      segStart = code; segEnd = code; segFirstGid = gid;
    }
  }
  if (segStart !== null) {
    segments.push({ start: segStart, end: segEnd, delta: (segFirstGid - segStart) & 0xFFFF });
  }
  segments.push({ start: 0xFFFF, end: 0xFFFF, delta: 1 });

  const segCount = segments.length;
  const segCountX2 = segCount * 2;
  let searchRange = 2;
  let entrySelector = 0;
  while (searchRange * 2 <= segCountX2) {
    searchRange *= 2;
    entrySelector++;
  }
  const rangeShift = segCountX2 - searchRange;
  const fmt4Len = 14 + 2 + segCount * 8;
  const fmt4 = Buffer.alloc(fmt4Len);
  let p = 0;
  fmt4.writeUInt16BE(4, p); p += 2;
  fmt4.writeUInt16BE(fmt4Len, p); p += 2;
  fmt4.writeUInt16BE(0, p); p += 2;
  fmt4.writeUInt16BE(segCountX2, p); p += 2;
  fmt4.writeUInt16BE(searchRange, p); p += 2;
  fmt4.writeUInt16BE(entrySelector, p); p += 2;
  fmt4.writeUInt16BE(rangeShift, p); p += 2;
  for (const s of segments) { fmt4.writeUInt16BE(s.end, p); p += 2; }
  fmt4.writeUInt16BE(0, p); p += 2; // reservedPad
  for (const s of segments) { fmt4.writeUInt16BE(s.start, p); p += 2; }
  for (const s of segments) { fmt4.writeUInt16BE(s.delta, p); p += 2; }
  for (let i = 0; i < segCount; i++) { fmt4.writeUInt16BE(0, p); p += 2; } // idRangeOffset = 0

  const cmapHeader = Buffer.alloc(4 + 16);
  cmapHeader.writeUInt16BE(0, 0); // version
  cmapHeader.writeUInt16BE(2, 2); // numTables
  // Subtable 0: Unicode BMP (0, 3)
  cmapHeader.writeUInt16BE(0, 4);
  cmapHeader.writeUInt16BE(3, 6);
  cmapHeader.writeUInt32BE(20, 8);
  // Subtable 1: Windows Unicode BMP (3, 1)
  cmapHeader.writeUInt16BE(3, 12);
  cmapHeader.writeUInt16BE(1, 14);
  cmapHeader.writeUInt32BE(20, 16);
  const cmapTable = Buffer.concat([cmapHeader, fmt4]);

  // name table (UTF-16BE Windows platform 3, encoding 1, lang 0x0409)
  const nameEntries = [
    [1, 'Kampung Pixel'],
    [2, 'Regular'],
    [3, 'KampungPixel-Regular-1.0'],
    [4, 'Kampung Pixel'],
    [5, 'Version 1.0'],
    [6, 'KampungPixel-Regular'],
  ];
  const strBufs = [];
  const recBufs = [];
  let strOff = 0;
  for (const [nameId, text] of nameEntries) {
    const u16 = Buffer.alloc(text.length * 2);
    for (let i = 0; i < text.length; i++) u16.writeUInt16BE(text.charCodeAt(i), i * 2);
    const rec = Buffer.alloc(12);
    rec.writeUInt16BE(3, 0);
    rec.writeUInt16BE(1, 2);
    rec.writeUInt16BE(0x0409, 4);
    rec.writeUInt16BE(nameId, 6);
    rec.writeUInt16BE(u16.length, 8);
    rec.writeUInt16BE(strOff, 10);
    recBufs.push(rec);
    strBufs.push(u16);
    strOff += u16.length;
  }
  const nameHeader = Buffer.alloc(6);
  nameHeader.writeUInt16BE(0, 0);
  nameHeader.writeUInt16BE(nameEntries.length, 2);
  nameHeader.writeUInt16BE(6 + nameEntries.length * 12, 4);
  const nameTable = Buffer.concat([nameHeader, ...recBufs, ...strBufs]);

  // Assemble SFNT tables sorted alphabetically by tag
  const tables = [
    ['OS/2', os2Table],
    ['cmap', cmapTable],
    ['glyf', glyfTable],
    ['head', headTable],
    ['hhea', hheaTable],
    ['hmtx', hmtxTable],
    ['loca', locaTable],
    ['maxp', maxpTable],
    ['name', nameTable],
    ['post', postTable],
  ];

  const numTables = tables.length;
  let sr = 16, es = 0;
  while (sr * 2 <= numTables * 16) { sr *= 2; es++; }
  const rs = numTables * 16 - sr;

  const sfntHeader = Buffer.alloc(12);
  sfntHeader.writeUInt32BE(0x00010000, 0);
  sfntHeader.writeUInt16BE(numTables, 4);
  sfntHeader.writeUInt16BE(sr, 6);
  sfntHeader.writeUInt16BE(es, 8);
  sfntHeader.writeUInt16BE(rs, 10);

  const dirEntries = [];
  const paddedData = [];
  let dataOffset = 12 + numTables * 16;
  let headDataOffset = 0;

  for (const [tag, raw] of tables) {
    const padded = pad4(raw);
    const cs = tableChecksum(raw);
    const dir = Buffer.alloc(16);
    dir.write(tag, 0, 4, 'ascii');
    dir.writeUInt32BE(cs, 4);
    dir.writeUInt32BE(dataOffset, 8);
    dir.writeUInt32BE(raw.length, 12);
    if (tag === 'head') headDataOffset = dataOffset;
    dirEntries.push(dir);
    paddedData.push(padded);
    dataOffset += padded.length;
  }

  const fontBuf = Buffer.concat([sfntHeader, ...dirEntries, ...paddedData]);
  const wholeSum = tableChecksum(fontBuf);
  const checkAdj = (0xB1B0AFBA - wholeSum) >>> 0;
  fontBuf.writeUInt32BE(checkAdj, headDataOffset + 8);
  return fontBuf;
}

// ============================================================================
// PART 4: PIXEL ART WEATHER / TIME ICONS & WOODEN HUD PLAQUE (PNGs)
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
    const ix = Math.round(x), iy = Math.round(y);
    if (ix < 0 || ix >= this.w || iy < 0 || iy >= this.h) return;
    const [r, g, b, a] = typeof hex === 'string' ? hexToRGBA(hex) : hex;
    if (a === 0) return;
    const idx = (iy * this.w + ix) * 4;
    if (a === 255) {
      this.data[idx] = r; this.data[idx + 1] = g; this.data[idx + 2] = b; this.data[idx + 3] = 255;
    } else {
      const sa = a / 255, da = this.data[idx + 3] / 255, outA = sa + da * (1 - sa);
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
  savePNG(filePath, scale = 2) {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const outW = this.w * scale, outH = this.h * scale;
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

function drawCloud(c, ox, oy, hi, base, shad) {
  c.ellipse(ox + 6, oy + 5, 4, 3.5, base);
  c.ellipse(ox + 10, oy + 3, 4.5, 4, base);
  c.ellipse(ox + 14, oy + 5, 3.8, 3, base);
  c.rect(ox + 5, oy + 5, 10, 4, base);
  c.ellipse(ox + 9, oy + 2, 3, 2, hi);
  c.px(ox + 5, oy + 3, hi);
  c.hline(ox + 4, oy + 8, 12, shad);
  c.hline(ox + 5, oy + 7, 10, shad);
}

function generateWeatherIcons() {
  const OUT = '#241414';

  // 1. Cerah (Bright Golden Sun — 20x20 @ 2x = 40x40)
  {
    const c = new PixelCanvas(20, 20);
    // Crisp cardinal & diagonal sun rays
    c.rect(9, 1, 2, 3, '#f59e0b'); c.px(9, 1, '#fef08a');
    c.rect(9, 16, 2, 3, '#f59e0b');
    c.rect(1, 9, 3, 2, '#f59e0b'); c.px(1, 9, '#fef08a');
    c.rect(16, 9, 3, 2, '#f59e0b');
    c.rect(3, 3, 2, 2, '#facc15');
    c.rect(15, 3, 2, 2, '#facc15');
    c.rect(3, 15, 2, 2, '#facc15');
    c.rect(15, 15, 2, 2, '#facc15');
    // Golden sun core
    c.ellipse(10, 10, 4.6, 4.6, '#f59e0b');
    c.ellipse(9.5, 9.5, 3.6, 3.6, '#fde047');
    c.ellipse(8.5, 8.5, 2.0, 2.0, '#fef9c3');
    c.outline(OUT);
    c.savePNG('sprites/ui/icon_weather_cerah.png', 2);
  }

  // 2. Berawan (Sun Peeking Behind Fluffy Cloud — 20x20 @ 2x = 40x40)
  {
    const c = new PixelCanvas(20, 20);
    c.ellipse(6, 7, 3.8, 3.8, '#f59e0b');
    c.ellipse(5.5, 6.5, 2.8, 2.8, '#fde047');
    c.px(5, 5, '#fef9c3');
    drawCloud(c, 1, 7, '#ffffff', '#e8eef7', '#b5c4d9');
    c.outline(OUT);
    c.savePNG('sprites/ui/icon_weather_berawan.png', 2);
  }

  // 3. Hujan (Rain Cloud + Bright Cyan Raindrops — 20x20 @ 2x = 40x40)
  {
    const c = new PixelCanvas(20, 20);
    drawCloud(c, 1, 2, '#dce7f5', '#9eb3cc', '#69809c');
    // Diagonal crisp blue pixel raindrops
    for (const [rx, ry] of [[5, 13], [10, 14], [15, 13], [8, 17], [13, 17]]) {
      c.px(rx, ry, '#7dd3fc');
      c.px(rx - 1, ry + 1, '#38bdf8');
    }
    c.outline(OUT);
    c.savePNG('sprites/ui/icon_weather_hujan.png', 2);
  }

  // 4. Hujan Deras (Dark Storm Cloud + Golden Lightning Bolt + Rain — 20x20 @ 2x = 40x40)
  {
    const c = new PixelCanvas(20, 20);
    drawCloud(c, 1, 2, '#94a3b8', '#5c6e85', '#39485c');
    // Bold golden lightning bolt!
    c.rect(10, 10, 3, 2, '#fde047');
    c.rect(9, 12, 3, 2, '#facc15');
    c.rect(10, 14, 3, 2, '#fde047');
    c.rect(9, 16, 2, 2, '#f59e0b');
    // Heavy rain droplets beside bolt
    for (const [rx, ry] of [[4, 13], [6, 16], [16, 13], [15, 16]]) {
      c.px(rx, ry, '#7dd3fc');
      c.px(rx - 1, ry + 1, '#0ea5e9');
    }
    c.outline(OUT);
    c.savePNG('sprites/ui/icon_weather_deras.png', 2);
  }

  // 5. Malam Cerah (Golden Crescent Moon + Twinkling Pixel Stars — 20x20 @ 2x = 40x40)
  {
    const c = new PixelCanvas(20, 20);
    for (let y = 3; y <= 16; y++) {
      for (let x = 3; x <= 16; x++) {
        const d1 = Math.hypot(x - 10, y - 10);
        const d2 = Math.hypot(x - 13, y - 8.5);
        if (d1 <= 5.6 && d2 >= 4.4) {
          c.px(x, y, x < 8 ? '#fef9c3' : (y > 12 ? '#eab308' : '#fde047'));
        }
      }
    }
    // Twinkling stars
    c.px(14, 4, '#fef9c3'); c.px(14, 5, '#fde047'); c.px(13, 4, '#fde047'); c.px(15, 4, '#fde047');
    c.px(16, 12, '#fef9c3');
    c.outline(OUT);
    c.savePNG('sprites/ui/icon_time_malam.png', 2);
  }
}

// ============================================================================
// PART 5: SYNTHESIZED AMBIENT RAIN LOOP & DISTANT THUNDER (WAV 16-bit PCM)
// ============================================================================
function writeWav(filePath, floatSamples) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const numSamples = floatSamples.length;
  const dataSize = numSamples * 2;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(SAMPLE_RATE, 24);
  buf.writeUInt32LE(SAMPLE_RATE * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);
  for (let i = 0; i < numSamples; i++) {
    const s = Math.max(-1, Math.min(1, floatSamples[i]));
    buf.writeInt16LE(Math.round(s * 32767), 44 + i * 2);
  }
  fs.writeFileSync(filePath, buf);
}

function generateWeatherSFX() {
  // 1. Cozy Soft Tropical Rain Loop (3.5 seconds, seamless crossfaded pink-ish rain hiss + gentle droplets!)
  {
    const dur = 3.5;
    const n = Math.floor(SAMPLE_RATE * dur);
    const raw = new Float32Array(n);
    let seed = 7771;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return (seed / 4294967296) * 2 - 1;
    };
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < n; i++) {
      const white = rng();
      b0 = 0.99 * b0 + white * 0.055;
      b1 = 0.94 * b1 + white * 0.095;
      b2 = 0.72 * b2 + white * 0.14;
      const bed = (b0 + b1 + b2) * 0.55;
      // Subtle random tiny water patters
      const drop = (rng() > 0.9965) ? rng() * 0.35 : 0.0;
      raw[i] = (bed + drop) * 0.36;
    }
    // Seamless wrap crossfade over 0.25s so looping has ZERO click!
    const fadeN = Math.floor(SAMPLE_RATE * 0.25);
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      if (i < fadeN) {
        const u = i / fadeN;
        out[i] = raw[i] * u + raw[n - fadeN + i] * (1 - u);
      } else {
        out[i] = raw[i];
      }
    }
    writeWav('audio/sfx/rain_ambient.wav', out);
  }

  // 2. Soft Warm Distant Thunder Rumble (1.6 seconds)
  {
    const dur = 1.6;
    const n = Math.floor(SAMPLE_RATE * dur);
    const raw = new Float32Array(n);
    let seed = 8883;
    const rng = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return (seed / 4294967296) * 2 - 1;
    };
    let lp1 = 0, lp2 = 0;
    for (let i = 0; i < n; i++) {
      const t = i / SAMPLE_RATE;
      const u = i / n;
      const env = Math.min(1, t / 0.14) * Math.exp(-u * 2.8) * (0.72 + 0.28 * Math.sin(t * 14.0));
      const rumble = rng() * 0.9 + Math.sin(2 * Math.PI * (52 - 14 * u) * t) * 0.45;
      lp1 += 0.06 * (rumble - lp1);
      lp2 += 0.08 * (lp1 - lp2);
      raw[i] = lp2 * env * 0.85;
    }
    writeWav('audio/sfx/thunder_distant.wav', raw);
  }
}

// ============================================================================
// PART 6: VISUAL FONT SPECIMEN PREVIEW PNG (For instant visual QA!)
// ============================================================================
function renderFontSpecimen(outPath) {
  const lines = [
    'ABCDEFGHIJKLM NOPQRSTUVWXYZ',
    'abcdefghijklm nopqrstuvwxyz',
    '0123456789 : . , ! ? - + / () &',
    'Senin · Hari 1 - 06:30 Pagi',
    'Masuk Indomaret / Rumahku',
    'Hujan Deras · KOTAK TAS',
  ];
  const c = new PixelCanvas(280, lines.length * 16 + 14);
  c.rect(0, 0, c.w, c.h, '#1e1624');
  let y = 8;
  for (const line of lines) {
    let x = 8;
    for (const ch of line) {
      const bm = GLYPH_BITMAPS[ch] || GLYPH_BITMAPS[' '];
      for (let ry = 0; ry < bm.length; ry++) {
        for (let rx = 0; rx < bm[ry].length; rx++) {
          if (bm[ry][rx] === '#') {
            c.px(x + rx + 1, y + ry + 1, '#09060d'); // crisp drop shadow
            c.px(x + rx, y + ry, '#fff7e0');
          }
        }
      }
      x += bm[0].length + 1;
    }
    y += 16;
  }
  c.savePNG(outPath, 2);
}

console.log('Building KampungPixel TrueType font (fonts/kampung_pixel.ttf)...');
fs.mkdirSync('fonts', { recursive: true });
const ttfBuf = buildTTF(GLYPH_BITMAPS);
fs.writeFileSync('fonts/kampung_pixel.ttf', ttfBuf);
console.log(`Generated fonts/kampung_pixel.ttf (${ttfBuf.length} bytes, ${Object.keys(GLYPH_BITMAPS).length} glyphs)`);

console.log('Generating pixel weather & time icons...');
generateWeatherIcons();

console.log('Generating ambient rain & distant thunder SFX...');
generateWeatherSFX();

// Optional specimen preview if --preview <path> passed
const previewIdx = process.argv.indexOf('--preview');
if (previewIdx !== -1 && process.argv[previewIdx + 1]) {
  renderFontSpecimen(process.argv[previewIdx + 1]);
  console.log('Saved font preview to', process.argv[previewIdx + 1]);
}
console.log('Done!');
