// Small pictures for the tests of the logo search, made here, so no real logo is in the repository.

export type Bytes = Uint8Array<ArrayBuffer>;

const PASSES = [[0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4], [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2]];

// A real PNG. `pixel` gives the stored values of the pixel at x, y: one per channel of the colour
// type, at the given depth. Every row gets the same filter, so each filter is tested.
export async function makePng(options: {
  size: number;
  colourType: 0 | 2 | 3 | 4 | 6;
  depth?: 1 | 2 | 4 | 8 | 16;
  pixel: (x: number, y: number) => number[];
  palette?: number[];
  transparency?: number[];
  interlaced?: boolean;
  filter?: 0 | 1 | 2 | 3 | 4;
}): Promise<Bytes> {
  const { size, colourType, pixel } = options;
  const depth = options.depth ?? 8;
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[colourType];
  const bits = channels * depth;
  const step = Math.max(1, bits / 8);
  const rows: number[] = [];
  for (const [startX, startY, stepX, stepY] of options.interlaced ? PASSES : [[0, 0, 1, 1]]) {
    let previous: number[] | null = null;
    for (let y = startY; y < size; y += stepY) {
      const values: number[] = [];
      for (let x = startX; x < size; x += stepX) values.push(...pixel(x, y));
      const row = pack(values, depth);
      previous ??= row.map(() => 0);
      rows.push(options.filter ?? 0, ...encodeFilter(options.filter ?? 0, row, previous, step));
      previous = row;
    }
  }
  const header = new Uint8Array(13);
  new DataView(header.buffer).setUint32(0, size);
  new DataView(header.buffer).setUint32(4, size);
  header.set([depth, colourType, 0, 0, options.interlaced ? 1 : 0], 8);
  return join([
    new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header),
    ...(options.palette ? [chunk("PLTE", new Uint8Array(options.palette))] : []),
    ...(options.transparency ? [chunk("tRNS", new Uint8Array(options.transparency))] : []),
    chunk("IDAT", await deflate(new Uint8Array(rows))),
    chunk("IEND", new Uint8Array()),
  ]);
}

function pack(values: number[], depth: number): number[] {
  if (depth === 8) return values;
  if (depth === 16) return values.flatMap((value) => [value >> 8, value & 0xff]);
  const bytes = new Array(Math.ceil(values.length * depth / 8)).fill(0);
  values.forEach((value, index) => {
    const bit = index * depth;
    bytes[bit >> 3] |= value << (8 - depth - (bit & 7));
  });
  return bytes;
}

function encodeFilter(filter: number, row: number[], above: number[], step: number): number[] {
  return row.map((value, i) => {
    const left = i >= step ? row[i - step] : 0;
    const up = above[i];
    const upLeft = i >= step ? above[i - step] : 0;
    const guess = left + up - upLeft;
    const paeth = Math.abs(guess - left) <= Math.abs(guess - up) && Math.abs(guess - left) <= Math.abs(guess - upLeft)
      ? left
      : Math.abs(guess - up) <= Math.abs(guess - upLeft)
      ? up
      : upLeft;
    const predicted = [0, left, up, (left + up) >> 1, paeth][filter];
    return (value - predicted + 256) & 0xff;
  });
}

function chunk(type: string, data: Uint8Array): Bytes {
  const out = new Uint8Array(12 + data.length);
  new DataView(out.buffer).setUint32(0, data.length);
  out.set(new TextEncoder().encode(type), 4);
  out.set(data, 8);
  return out; // the checksum stays zero: the check doesn't read it
}

async function deflate(bytes: Uint8Array<ArrayBuffer>): Promise<Bytes> {
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

export function join(parts: Uint8Array[]): Bytes {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

// An ICO file with one picture in it.
export function makeIco(picture: Uint8Array, size: number): Bytes {
  const directory = new Uint8Array(22);
  const view = new DataView(directory.buffer);
  directory.set([0, 0, 1, 0, 1, 0, size === 256 ? 0 : size, size === 256 ? 0 : size]);
  view.setUint32(14, picture.length, true);
  view.setUint32(18, 22, true);
  return join([directory, picture]);
}

// A made-up PNG header of the given size. It has no pixels, so it is never refused as invisible.
export function png(width: number, height = width, extra = 100): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(24 + extra);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return bytes;
}
