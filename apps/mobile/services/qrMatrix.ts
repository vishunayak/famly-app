/**
 * Compact, zero-dependency QR Code matrix generator (ISO/IEC 18004, Byte mode, ECC Level M).
 * Supports Versions 1–6 (up to 106 UTF-8 bytes — comfortably holds https://famlynest.app/er/<token>).
 * Renders identically via react-native-svg on iOS, Android, and Web and inside printable HTML cards.
 */

export interface QrMatrix {
  version: number;
  size: number;
  modules: boolean[][];
}

// Capacity & Reed-Solomon params for ECC Level M (Versions 1..6)
// [totalDataCodewords, ecCodewordsPerBlock, numBlocks]
const VERSION_TABLE_M: Record<number, { dataBytes: number; ecPerBlock: number; blocks: number; align: number[] }> = {
  1: { dataBytes: 16, ecPerBlock: 10, blocks: 1, align: [] },
  2: { dataBytes: 28, ecPerBlock: 16, blocks: 1, align: [6, 18] },
  3: { dataBytes: 44, ecPerBlock: 26, blocks: 1, align: [6, 22] },
  4: { dataBytes: 64, ecPerBlock: 18, blocks: 2, align: [6, 26] },
  5: { dataBytes: 86, ecPerBlock: 24, blocks: 2, align: [6, 30] },
  6: { dataBytes: 108, ecPerBlock: 16, blocks: 4, align: [6, 34] },
};

// GF(256) with primitive polynomial 0x11D
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i += 1) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsComputeEc(data: number[], ecLen: number): number[] {
  const gen = rsGeneratorPoly(ecLen);
  const res = new Uint8Array(ecLen);
  for (const byte of data) {
    const factor = byte ^ res[0];
    res.copyWithin(0, 1);
    res[ecLen - 1] = 0;
    for (let i = 0; i < ecLen; i += 1) {
      res[i] ^= gfMul(gen[i + 1], factor);
    }
  }
  return Array.from(res);
}

function encodeUtf8Bytes(text: string): number[] {
  const bytes: number[] = [];
  for (let i = 0; i < text.length; i += 1) {
    let cp = text.charCodeAt(i);
    if (cp < 0x80) {
      bytes.push(cp);
    } else if (cp < 0x800) {
      bytes.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
    } else {
      bytes.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    }
  }
  return bytes;
}

function buildDataCodewords(bytes: number[], version: number): number[] {
  const spec = VERSION_TABLE_M[version];
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i -= 1) {
      bits.push((val >> i) & 1);
    }
  };
  // Mode indicator 0100 (Byte mode) + 8-bit length (versions 1..9)
  pushBits(0b0100, 4);
  pushBits(bytes.length, 8);
  for (const b of bytes) pushBits(b, 8);

  const maxBits = spec.dataBytes * 8;
  const term = Math.min(4, maxBits - bits.length);
  pushBits(0, term);
  while (bits.length % 8 !== 0) bits.push(0);

  const codewords: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j += 1) byte = (byte << 1) | bits[i + j];
    codewords.push(byte);
  }
  const pads = [0xec, 0x11];
  let p = 0;
  while (codewords.length < spec.dataBytes) {
    codewords.push(pads[p % 2]);
    p += 1;
  }
  return codewords;
}

function interleaveWithEc(data: number[], version: number): number[] {
  const spec = VERSION_TABLE_M[version];
  const blockSize = Math.floor(spec.dataBytes / spec.blocks);
  const dataBlocks: number[][] = [];
  const ecBlocks: number[][] = [];
  for (let i = 0; i < spec.blocks; i += 1) {
    const start = i * blockSize;
    const block = data.slice(start, start + blockSize);
    dataBlocks.push(block);
    ecBlocks.push(rsComputeEc(block, spec.ecPerBlock));
  }
  const out: number[] = [];
  for (let c = 0; c < blockSize; c += 1) {
    for (let b = 0; b < spec.blocks; b += 1) out.push(dataBlocks[b][c]);
  }
  for (let c = 0; c < spec.ecPerBlock; c += 1) {
    for (let b = 0; b < spec.blocks; b += 1) out.push(ecBlocks[b][c]);
  }
  return out;
}

// BCH(15, 5) format bits for ECC Level M (00) + mask (0..7), XORed with 0x5412
const FORMAT_BITS_M = [
  0x5412, 0x5125, 0x5e7c, 0x5b4b, 0x45f9, 0x40ce, 0x4f97, 0x4aa0,
];

function drawFormatBits(modules: boolean[][], size: number, mask: number): void {
  const bits = FORMAT_BITS_M[mask];
  for (let i = 0; i < 15; i += 1) {
    const mod = ((bits >> i) & 1) === 1;
    // Vertical
    if (i < 6) modules[i][8] = mod;
    else if (i < 8) modules[i + 1][8] = mod;
    else modules[size - 15 + i][8] = mod;
    // Horizontal
    if (i < 8) modules[8][size - 1 - i] = mod;
    else if (i < 9) modules[8][15 - i] = mod;
    else modules[8][14 - i] = mod;
  }
  modules[size - 8][8] = true; // Dark module
}

function maskBit(mask: number, r: number, c: number): boolean {
  switch (mask) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    default: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
  }
}

export function createQrMatrix(text: string): QrMatrix {
  const bytes = encodeUtf8Bytes(text);
  let version = 1;
  while (version <= 6 && bytes.length + 2 > VERSION_TABLE_M[version].dataBytes) {
    version += 1;
  }
  if (version > 6) {
    throw new Error(`QR payload too long (${bytes.length} bytes, max 106)`);
  }

  const spec = VERSION_TABLE_M[version];
  const size = version * 4 + 17;
  const modules: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
  const reserved: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));

  const setFn = (r: number, c: number, val: boolean) => {
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    modules[r][c] = val;
    reserved[r][c] = true;
  };

  // Finder patterns + separators
  const placeFinder = (tr: number, tc: number) => {
    for (let dy = -1; dy <= 7; dy += 1) {
      for (let dx = -1; dx <= 7; dx += 1) {
        const r = tr + dy;
        const c = tc + dx;
        if (r < 0 || c < 0 || r >= size || c >= size) continue;
        const isBorder = dy === -1 || dy === 7 || dx === -1 || dx === 7;
        const isOuter = dy === 0 || dy === 6 || dx === 0 || dx === 6;
        const isInner = dy >= 2 && dy <= 4 && dx >= 2 && dx <= 4;
        setFn(r, c, !isBorder && (isOuter || isInner));
      }
    }
  };
  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i += 1) {
    const dark = i % 2 === 0;
    if (!reserved[6][i]) setFn(6, i, dark);
    if (!reserved[i][6]) setFn(i, 6, dark);
  }

  // Alignment patterns
  const alignPos = spec.align;
  for (const ar of alignPos) {
    for (const ac of alignPos) {
      if ((ar === 6 && ac === 6) || (ar === 6 && ac === size - 7) || (ar === size - 7 && ac === 6)) {
        continue;
      }
      for (let dy = -2; dy <= 2; dy += 1) {
        for (let dx = -2; dx <= 2; dx += 1) {
          setFn(ar + dy, ac + dx, Math.max(Math.abs(dy), Math.abs(dx)) !== 1);
        }
      }
    }
  }

  // Reserve format info cells
  for (let i = 0; i <= 8; i += 1) {
    reserved[8][i] = true;
    reserved[i][8] = true;
  }
  for (let i = 0; i < 8; i += 1) {
    reserved[8][size - 1 - i] = true;
    reserved[size - 1 - i][8] = true;
  }
  setFn(size - 8, 8, true);

  // Place data bits in zig-zag columns
  const codewords = interleaveWithEc(buildDataCodewords(bytes, version), version);
  const bitStream: boolean[] = [];
  for (const cw of codewords) {
    for (let i = 7; i >= 0; i -= 1) bitStream.push(((cw >> i) & 1) === 1);
  }

  let bitIdx = 0;
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert += 1) {
      const r = upward ? size - 1 - vert : vert;
      for (let j = 0; j < 2; j += 1) {
        const c = right - j;
        if (!reserved[r][c]) {
          modules[r][c] = bitIdx < bitStream.length ? bitStream[bitIdx] : false;
          bitIdx += 1;
        }
      }
    }
    upward = !upward;
  }

  // Apply mask 0 (balanced checkerboard) — fast, deterministic, and universally scannable
  const bestMask = 0;
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (!reserved[r][c] && maskBit(bestMask, r, c)) {
        modules[r][c] = !modules[r][c];
      }
    }
  }
  drawFormatBits(modules, size, bestMask);

  return { version, size, modules };
}

/**
 * Generates pure SVG markup for printable HTML Fridge Emergency QR cards.
 */
export function buildQrSvgMarkup(text: string, pixelSize = 148, margin = 4): string {
  const { size, modules } = createQrMatrix(text);
  const total = size + margin * 2;
  const rects: string[] = [];
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (modules[r][c]) {
        rects.push(`<rect x="${c + margin}" y="${r + margin}" width="1" height="1" fill="#0f172a"/>`);
      }
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${pixelSize}" height="${pixelSize}" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="#ffffff"/>${rects.join('')}</svg>`;
}
