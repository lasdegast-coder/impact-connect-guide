import { assert, assertEquals } from "jsr:@std/assert@1";
import { usablePicture } from "./logos.ts";
import { type Bytes, makeIco, makePng } from "./test_pictures.ts";
import { MIN_VISIBLE_SHARE, visibleShare } from "./visibility.ts";

// The older picture inside an ICO: colours from the bottom row up, then a mask where 1 is see-through.
function makeBitmap(size: number, bits: 24 | 32, pixel: (x: number, y: number) => number[], seeThrough: (x: number, y: number) => boolean): Bytes {
  const rowBytes = Math.ceil(size * bits / 32) * 4;
  const maskRowBytes = Math.ceil(size / 32) * 4;
  const out = new Uint8Array(40 + rowBytes * size + maskRowBytes * size);
  const view = new DataView(out.buffer);
  view.setUint32(0, 40, true);
  view.setInt32(4, size, true);
  view.setInt32(8, size * 2, true);
  view.setUint16(12, 1, true);
  view.setUint16(14, bits, true);
  for (let row = 0; row < size; row++) {
    const y = size - 1 - row;
    for (let x = 0; x < size; x++) {
      const [red, green, blue, alpha] = pixel(x, y);
      const at = 40 + row * rowBytes + x * (bits / 8);
      out.set(bits === 32 ? [blue, green, red, alpha] : [blue, green, red], at);
      if (seeThrough(x, y)) out[40 + rowBytes * size + row * maskRowBytes + (x >> 3)] |= 0x80 >> (x & 7);
    }
  }
  return out;
}

// A disc in the middle of the picture: the shape of most icons.
const inDisc = (size: number) => (x: number, y: number) => (x - size / 2) ** 2 + (y - size / 2) ** 2 < (size / 3) ** 2;

// ---- The checks ----

Deno.test("a white logo on a see-through background is refused, the same logo in colour is kept", async () => {
  const disc = inDisc(32);
  // See-through pixels are black here, to show that only what can be seen counts.
  const white = await makePng({ size: 32, colourType: 6, pixel: (x, y) => disc(x, y) ? [255, 255, 255, 255] : [0, 0, 0, 0] });
  const blue = await makePng({ size: 32, colourType: 6, pixel: (x, y) => disc(x, y) ? [20, 60, 160, 255] : [0, 0, 0, 0] });
  assertEquals(await visibleShare(white, "png"), 0);
  assert((await visibleShare(blue, "png"))! > 0.3);
  assertEquals(await usablePicture(white), null);
  assertEquals((await usablePicture(blue))?.ext, "png");

  // Grey with see-through, like the white icon of 21 December 2026.
  const grey = await makePng({ size: 32, colourType: 4, pixel: (x, y) => disc(x, y) ? [250, 255] : [0, 0] });
  assertEquals(await usablePicture(grey), null);
  // Very light grey on white can't be seen either, a little darker can.
  const light = await makePng({ size: 32, colourType: 2, pixel: () => [225, 225, 225] });
  const darker = await makePng({ size: 32, colourType: 2, pixel: () => [190, 190, 190] });
  assertEquals(await visibleShare(light, "png"), 0);
  assertEquals(await visibleShare(darker, "png"), 1);
});

Deno.test("a few dark pixels are enough, almost none are not", async () => {
  // A thin dark line, one pixel wide, in a 64-pixel square: 1 in 64 is just under the limit, 2 are over it.
  const oneLine = await makePng({ size: 64, colourType: 6, pixel: (x) => x === 10 ? [0, 0, 0, 255] : [255, 255, 255, 255] });
  const twoLines = await makePng({ size: 64, colourType: 6, pixel: (x) => x === 10 || x === 20 ? [0, 0, 0, 255] : [255, 255, 255, 255] });
  assert((await visibleShare(oneLine, "png"))! < MIN_VISIBLE_SHARE);
  assert((await visibleShare(twoLines, "png"))! >= MIN_VISIBLE_SHARE);
  // Half see-through black stands out too.
  const half = await makePng({ size: 32, colourType: 6, pixel: () => [0, 0, 0, 128] });
  assertEquals(await visibleShare(half, "png"), 1);
});

Deno.test("every way a PNG can store its pixels gives the same answer", async () => {
  const size = 40;
  const disc = inDisc(size);
  const expected = await visibleShare(await makePng({ size, colourType: 6, pixel: (x, y) => disc(x, y) ? [0, 90, 60, 255] : [255, 255, 255, 0] }), "png");
  assert(expected! > 0.3);
  const variants = {
    "every filter": await Promise.all(([0, 1, 2, 3, 4] as const).map((filter) =>
      makePng({ size, colourType: 6, filter, pixel: (x, y) => disc(x, y) ? [0, 90, 60, 255] : [255, 255, 255, 0] })
    )),
    "interlaced": [await makePng({ size, colourType: 6, interlaced: true, filter: 4, pixel: (x, y) => disc(x, y) ? [0, 90, 60, 255] : [255, 255, 255, 0] })],
    "palette with see-through": [await makePng({
      size,
      colourType: 3,
      depth: 4,
      palette: [255, 255, 255, 0, 90, 60],
      transparency: [0],
      pixel: (x, y) => [disc(x, y) ? 1 : 0],
    })],
    "two greys, one bit each": [await makePng({ size, colourType: 0, depth: 1, pixel: (x, y) => [disc(x, y) ? 0 : 1] })],
    "16 bits with one see-through colour": [await makePng({
      size,
      colourType: 2,
      depth: 16,
      transparency: [0x12, 0x34, 0x12, 0x34, 0x12, 0x34],
      pixel: (x, y) => disc(x, y) ? [0, 0x5a00, 0x3c00] : [0x1234, 0x1234, 0x1234],
    })],
    "grey with one see-through grey": [await makePng({
      size,
      colourType: 0,
      transparency: [0, 7],
      filter: 3,
      pixel: (x, y) => [disc(x, y) ? 40 : 7],
    })],
  };
  for (const [name, pictures] of Object.entries(variants)) {
    for (const picture of pictures) assertEquals(await visibleShare(picture, "png"), expected, name);
  }
});

Deno.test("the pictures inside ICO files are checked too", async () => {
  const size = 32;
  const disc = inDisc(size);
  const whiteDisc = (x: number, y: number) => disc(x, y) ? [255, 255, 255, 255] : [0, 0, 0, 0];
  const redDisc = (x: number, y: number) => disc(x, y) ? [200, 20, 20, 255] : [0, 0, 0, 0];
  const noMask = () => false;

  assertEquals(await visibleShare(makeIco(makeBitmap(size, 32, whiteDisc, noMask), size), "ico"), 0);
  assert((await visibleShare(makeIco(makeBitmap(size, 32, redDisc, noMask), size), "ico"))! > 0.3);
  // An old icon: no see-through values, only the mask.
  const masked = (x: number, y: number) => !disc(x, y);
  const black = () => [0, 0, 0, 0];
  assert((await visibleShare(makeIco(makeBitmap(size, 24, black, masked), size), "ico"))! > 0.3);
  assert((await visibleShare(makeIco(makeBitmap(size, 32, black, masked), size), "ico"))! > 0.3);
  assertEquals(await visibleShare(makeIco(makeBitmap(size, 24, black, () => true), size), "ico"), 0);
  // A newer icon holds a PNG.
  const png = await makePng({ size, colourType: 6, pixel: whiteDisc });
  assertEquals(await usablePicture(makeIco(png, size)), null);
});

Deno.test("what can't be checked is not refused for that", async () => {
  // A JPEG has no see-through parts, a broken PNG can't be read: the card falls back to the letter
  // if a browser can't show it either.
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 11, 8, 0, 90, 0, 120, 3, 0, 0, 0, 0]);
  assertEquals(await visibleShare(jpeg, "jpg"), null);
  const broken = await makePng({ size: 32, colourType: 6, pixel: () => [255, 255, 255, 0] });
  broken.fill(7, 60);
  assertEquals(await visibleShare(broken, "png"), null);
  assertEquals(await visibleShare(makeIco(new Uint8Array([1, 2, 3]), 32), "ico"), null);
});
