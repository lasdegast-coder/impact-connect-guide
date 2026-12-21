// Can a logo be seen on the white tile of a card? (decided 21 December 2026)
//
// Some websites give an icon that is white on a see-through background, made for a dark browser
// tab. On the white tile of a card that looks like an empty square. So the sync looks at the
// pixels: when almost none of them would stand out on white, the logo is refused and the search
// goes on to the next icon. Without one, the card shows the first letter of the name.
//
// PNG and ICO files are checked, because nearly all logos are one of the two. JPEG has no
// see-through parts, and GIF and WebP are rare, so those are not checked. A file this code cannot
// read is not refused for that: when a browser can't show it either, the card shows the letter.

// A pixel stands out when, laid on white, one of its colours is at least this much darker than
// white (out of 255). Light grey around 80% of white is the limit.
const STANDS_OUT = 48;
// A logo can be seen when at least this share of its pixels stands out. A thin dark word on a
// white square is well above it. The white icons seen on 21 December 2026 had none at all.
export const MIN_VISIBLE_SHARE = 0.02;
// Larger pictures are not checked, to keep the work small.
const MAX_PIXELS = 1_000_000;

type Bytes = Uint8Array<ArrayBuffer>;

// The share of pixels that would stand out on the white tile (0 to 1), or null when the file was
// not checked.
export async function visibleShare(bytes: Bytes, kind: string): Promise<number | null> {
  try {
    if (kind === "png") return await pngShare(bytes);
    if (kind === "ico") {
      const icon = largestIcon(bytes);
      if (!icon || icon.length === 0 || icon.offset + icon.length > bytes.length) return null;
      const picture = bytes.subarray(icon.offset, icon.offset + icon.length);
      return isPng(picture) ? await pngShare(picture) : bmpShare(picture);
    }
    return null;
  } catch {
    return null;
  }
}

// An icon file holds a list of pictures. The largest one is used: width or height 0 means 256.
export function largestIcon(bytes: Uint8Array): { size: number; offset: number; length: number } | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const count = view.getUint16(4, true);
  let best: { size: number; offset: number; length: number } | null = null;
  for (let i = 0; i < count && 6 + i * 16 + 16 <= bytes.length; i++) {
    const entry = 6 + i * 16;
    const size = Math.min(bytes[entry] || 256, bytes[entry + 1] || 256);
    if (!best || size > best.size) {
      best = { size, offset: view.getUint32(entry + 12, true), length: view.getUint32(entry + 8, true) };
    }
  }
  return best;
}

// Counts pixels as they come.
class Counter {
  all = 0;
  standing = 0;
  add(red: number, green: number, blue: number, alpha: number) {
    this.all++;
    // How much darker than white the pixel looks on white: its darkest colour, times how see-through
    // it is not.
    if ((255 - Math.min(red, green, blue)) * alpha / 255 >= STANDS_OUT) this.standing++;
  }
  share(): number | null {
    return this.all > 0 ? this.standing / this.all : null;
  }
}

// ---- PNG ----

function isPng(bytes: Uint8Array): boolean {
  return [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((value, index) => bytes[index] === value);
}

// How many values each pixel has, by the PNG's colour type: grey, red-green-blue, a number in the
// palette, grey with see-through, and red-green-blue with see-through.
const CHANNELS: Record<number, number> = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

// The seven passes of an interlaced PNG: where each starts and how far apart its pixels are.
const PASSES = [[0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4], [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2]];

async function pngShare(bytes: Bytes): Promise<number | null> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let width = 0, height = 0, depth = 0, colourType = -1, interlaced = false;
  let palette: Uint8Array | null = null;
  let transparency: Uint8Array | null = null;
  const data: Bytes[] = [];
  for (let offset = 8; offset + 8 <= bytes.length;) {
    const length = view.getUint32(offset);
    const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
    const chunk = bytes.subarray(offset + 8, offset + 8 + length);
    if (chunk.length < length) return null;
    if (type === "IHDR") {
      width = view.getUint32(offset + 8);
      height = view.getUint32(offset + 12);
      depth = chunk[8];
      colourType = chunk[9];
      interlaced = chunk[12] === 1;
    } else if (type === "PLTE") palette = chunk;
    else if (type === "tRNS") transparency = chunk;
    else if (type === "IDAT") data.push(chunk);
    else if (type === "IEND") break;
    offset += 12 + length; // length, type, the chunk itself and its checksum
  }

  const channels = CHANNELS[colourType];
  if (!channels || ![1, 2, 4, 8, 16].includes(depth) || width * height === 0 || width * height > MAX_PIXELS) return null;
  if (colourType === 3 && !palette) return null;
  const bits = channels * depth;
  const passes = (interlaced ? PASSES : [[0, 0, 1, 1]]).map(([x, y, stepX, stepY]) => ({
    width: Math.ceil((width - x) / stepX),
    height: Math.ceil((height - y) / stepY),
  })).filter((pass) => pass.width > 0 && pass.height > 0);
  const expected = passes.reduce((sum, pass) => sum + pass.height * (1 + Math.ceil(pass.width * bits / 8)), 0);
  const raw = await inflate(data, expected);
  if (!raw) return null;

  // The value of one channel of one pixel, as stored (0 up to 2 to the power of the depth, minus 1).
  const sample = (row: Uint8Array, index: number): number => {
    if (depth === 8) return row[index];
    if (depth === 16) return (row[index * 2] << 8) | row[index * 2 + 1];
    const bit = index * depth;
    return (row[bit >> 3] >> (8 - depth - (bit & 7))) & ((1 << depth) - 1);
  };
  const to255 = (value: number) => depth === 16 ? value >> 8 : depth === 8 ? value : Math.round(value * 255 / ((1 << depth) - 1));
  // A PNG without see-through values can name one colour that is see-through.
  const isSeeThrough = (values: number[]) => transparency !== null && values.every((value, index) => value === ((transparency![index * 2] << 8) | transparency![index * 2 + 1]));

  const counter = new Counter();
  let position = 0;
  for (const pass of passes) {
    const rowBytes = Math.ceil(pass.width * bits / 8);
    const step = Math.max(1, bits / 8);
    let previous: Uint8Array = new Uint8Array(rowBytes);
    for (let y = 0; y < pass.height; y++) {
      const row = unfilter(raw[position], raw.subarray(position + 1, position + 1 + rowBytes), previous, step);
      if (!row) return null;
      position += 1 + rowBytes;
      for (let x = 0; x < pass.width; x++) {
        const at = x * channels;
        if (colourType === 0) {
          const grey = sample(row, at);
          counter.add(to255(grey), to255(grey), to255(grey), isSeeThrough([grey]) ? 0 : 255);
        } else if (colourType === 2) {
          const rgb = [sample(row, at), sample(row, at + 1), sample(row, at + 2)];
          counter.add(to255(rgb[0]), to255(rgb[1]), to255(rgb[2]), isSeeThrough(rgb) ? 0 : 255);
        } else if (colourType === 3) {
          const index = sample(row, at);
          const alpha = transparency && index < transparency.length ? transparency[index] : 255;
          counter.add(palette![index * 3] ?? 0, palette![index * 3 + 1] ?? 0, palette![index * 3 + 2] ?? 0, alpha);
        } else if (colourType === 4) {
          const grey = to255(sample(row, at));
          counter.add(grey, grey, grey, to255(sample(row, at + 1)));
        } else {
          counter.add(to255(sample(row, at)), to255(sample(row, at + 1)), to255(sample(row, at + 2)), to255(sample(row, at + 3)));
        }
      }
      previous = row;
    }
  }
  return counter.share();
}

// Unpacks the picture data, and stops when there is more than the picture's size says.
async function inflate(parts: Bytes[], expected: number): Promise<Uint8Array | null> {
  const reader = new Blob(parts).stream().pipeThrough(new DecompressionStream("deflate")).getReader();
  const out = new Uint8Array(expected);
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (total + value.length > expected) {
        await reader.cancel();
        return null;
      }
      out.set(value, total);
      total += value.length;
    }
  } catch {
    // Some files have extra bytes after the picture data. What came before them is still good.
  }
  return total === expected ? out : null;
}

// Each row of a PNG is stored as its difference with the pixel to the left, the row above, or a
// mix of both. This turns it back into the row itself.
function unfilter(filter: number, raw: Uint8Array, above: Uint8Array, step: number): Uint8Array | null {
  const row = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) {
    const left = i >= step ? row[i - step] : 0;
    const up = above[i];
    const upLeft = i >= step ? above[i - step] : 0;
    switch (filter) {
      case 0:
        row[i] = raw[i];
        break;
      case 1:
        row[i] = raw[i] + left;
        break;
      case 2:
        row[i] = raw[i] + up;
        break;
      case 3:
        row[i] = raw[i] + ((left + up) >> 1);
        break;
      case 4: {
        const guess = left + up - upLeft;
        const toLeft = Math.abs(guess - left), toUp = Math.abs(guess - up), toUpLeft = Math.abs(guess - upLeft);
        row[i] = raw[i] + (toLeft <= toUp && toLeft <= toUpLeft ? left : toUp <= toUpLeft ? up : upLeft);
        break;
      }
      default:
        return null;
    }
  }
  return row;
}

// ---- The older pictures inside an ICO file (a bitmap with a mask) ----

function bmpShare(bytes: Bytes): number | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const headerSize = view.getUint32(0, true);
  const width = view.getInt32(4, true);
  // The height counts the colours and the mask together, so the picture is half as high.
  const height = Math.abs(view.getInt32(8, true)) / 2;
  const bits = view.getUint16(14, true);
  const compression = view.getUint32(16, true);
  if (headerSize < 40 || width <= 0 || !Number.isInteger(height) || height === 0 || compression !== 0) return null;
  if (![1, 4, 8, 24, 32].includes(bits) || width * height > MAX_PIXELS) return null;

  const paletteSize = bits <= 8 ? (view.getUint32(32, true) || 2 ** bits) : 0;
  const colours = headerSize + paletteSize * 4;
  const rowBytes = Math.ceil(width * bits / 32) * 4;
  const mask = colours + rowBytes * height;
  const maskRowBytes = Math.ceil(width / 32) * 4;
  if (mask > bytes.length) return null;
  const hasMask = mask + maskRowBytes * height <= bytes.length;

  // A 32-bit picture says how see-through each pixel is. Old ones leave that at zero and use the mask.
  let useAlpha = false;
  if (bits === 32) {
    for (let i = colours + 3; i < mask; i += 4) {
      if (bytes[i] !== 0) {
        useAlpha = true;
        break;
      }
    }
  }

  const counter = new Counter();
  for (let y = 0; y < height; y++) {
    const row = colours + y * rowBytes;
    for (let x = 0; x < width; x++) {
      let blue: number, green: number, red: number, alpha = 255;
      if (bits >= 24) {
        const at = row + x * (bits / 8);
        [blue, green, red] = [bytes[at], bytes[at + 1], bytes[at + 2]];
        if (useAlpha) alpha = bytes[at + 3];
      } else {
        const bit = x * bits;
        const index = (bytes[row + (bit >> 3)] >> (8 - bits - (bit & 7))) & ((1 << bits) - 1);
        const at = headerSize + index * 4;
        [blue, green, red] = [bytes[at] ?? 0, bytes[at + 1] ?? 0, bytes[at + 2] ?? 0];
      }
      if (!useAlpha && hasMask && (bytes[mask + y * maskRowBytes + (x >> 3)] >> (7 - (x & 7))) & 1) alpha = 0;
      counter.add(red, green, blue, alpha);
    }
  }
  return counter.share();
}
