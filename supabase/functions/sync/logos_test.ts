import { assert, assertEquals, assertFalse, assertMatch } from "jsr:@std/assert@1";
import { findLogo, iconCandidates, isPublicWebAddress, logoPath, pictureKind, pictureSize, usablePicture } from "./logos.ts";

// A made-up PNG header of the given size. Only the first bytes matter to the checks.
export function png(width: number, height = width, extra = 100): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(24 + extra);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return bytes;
}

function ico(sizes: number[]): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(6 + sizes.length * 16 + 40);
  bytes.set([0, 0, 1, 0, sizes.length, 0]);
  sizes.forEach((size, index) => {
    bytes[6 + index * 16] = size === 256 ? 0 : size;
    bytes[6 + index * 16 + 1] = size === 256 ? 0 : size;
  });
  return bytes;
}

Deno.test("the icons of a page come best first, without SVG", () => {
  const html = `<html><head>
    <link rel="icon" href="/favicon-16.png" sizes="16x16">
    <link rel="icon" type="image/svg+xml" href="/logo.svg">
    <link href="icons/icon-192.png" rel="icon" sizes="192x192">
    <link rel="apple-touch-icon" href="https://cdn.example.org/touch.png?v=2&amp;x=1">
    <link rel="stylesheet" href="/style.css">
    <link rel="icon" href="data:image/png;base64,AAAA">
  </head></html>`;
  assertEquals(iconCandidates(html, "https://www.example.org/programmes/one"), [
    "https://cdn.example.org/touch.png?v=2&x=1",
    "https://www.example.org/programmes/icons/icon-192.png",
    "https://www.example.org/favicon-16.png",
    "https://www.example.org/favicon.ico",
  ]);
  assertEquals(iconCandidates("", "https://www.example.org/a/b"), ["https://www.example.org/favicon.ico"]);
});

Deno.test("only addresses on the public internet are opened", () => {
  for (const address of ["https://www.example.org/x", "http://example.nl", "https://93.184.216.34/"]) {
    assert(isPublicWebAddress(new URL(address)), address);
  }
  for (
    const address of [
      "file:///etc/passwd", "http://localhost:54321/", "http://127.0.0.1/", "http://10.0.0.5/", "http://192.168.1.1/",
      "http://169.254.169.254/latest", "http://172.20.0.1/", "http://[::1]/", "http://intranet/", "https://user:pw@example.org/",
      "http://db.internal/",
    ]
  ) {
    assertFalse(isPublicWebAddress(new URL(address)), address);
  }
});

Deno.test("a picture is known by its first bytes and its size", () => {
  assertEquals(pictureKind(png(180)), "png");
  assertEquals(pictureSize(png(180, 120), "png"), { width: 180, height: 120 });
  assertEquals(pictureKind(ico([16, 32, 48])), "ico");
  assertEquals(pictureSize(ico([16, 256]), "ico"), { width: 256, height: 256 });
  const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
  assertEquals(pictureKind(svg), null);
  const gif = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 64, 0, 48, 0, 0, 0]);
  assertEquals(pictureSize(gif, "gif"), { width: 64, height: 48 });
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xc0, 0, 11, 8, 0, 90, 0, 120, 3, 0, 0, 0, 0]);
  assertEquals(pictureSize(jpeg, "jpg"), { width: 120, height: 90 });

  assertEquals(usablePicture(png(180))?.type, "image/png");
  assertEquals(usablePicture(png(16)), null, "too small to look good");
  assertEquals(usablePicture(ico([16])), null);
  assertEquals(usablePicture(ico([16, 48]))?.ext, "ico");
  assertEquals(usablePicture(png(180, 180, 400_000)), null, "too large a file");
  assertEquals(usablePicture(svg), null);
});

function fakeWeb(pages: Record<string, { body: Uint8Array<ArrayBuffer> | string; type: string; status?: number }>) {
  const opened: string[] = [];
  const fetchFn = ((input: string | URL | Request) => {
    const address = String(input);
    opened.push(address);
    const page = pages[address];
    if (!page) return Promise.resolve(new Response("not found", { status: 404 }));
    const body = typeof page.body === "string" ? new TextEncoder().encode(page.body) : page.body;
    return Promise.resolve(new Response(body, { status: page.status ?? 200, headers: { "content-type": page.type } }));
  }) as typeof fetch;
  return { fetchFn, opened };
}

Deno.test("the logo is the best icon the website names that is a real picture", async () => {
  const { fetchFn, opened } = fakeWeb({
    "https://www.example.org/programme": {
      body: '<link rel="apple-touch-icon" href="/touch.png"><link rel="icon" href="/small.png" sizes="16x16">',
      type: "text/html; charset=utf-8",
    },
    // The touch icon is really an HTML error page: skipped.
    "https://www.example.org/touch.png": { body: "<html>oops</html>", type: "image/png" },
    "https://www.example.org/small.png": { body: png(16), type: "image/png" },
    "https://www.example.org/favicon.ico": { body: ico([16, 32, 64]), type: "image/x-icon" },
  });
  const picture = await findLogo(fetchFn, "https://www.example.org/programme", null);
  assertEquals(picture?.ext, "ico");
  assertEquals(opened, [
    "https://www.example.org/programme",
    "https://www.example.org/touch.png",
    "https://www.example.org/small.png",
    "https://www.example.org/favicon.ico",
  ]);
});

Deno.test("the team's own logo link is tried first, and nothing is opened without an address", async () => {
  const { fetchFn, opened } = fakeWeb({ "https://cdn.example.org/logo.png": { body: png(200), type: "image/png" } });
  assertEquals((await findLogo(fetchFn, "https://www.example.org/", "https://cdn.example.org/logo.png"))?.ext, "png");
  assertEquals(opened, ["https://cdn.example.org/logo.png"]);

  const nothing = fakeWeb({});
  assertEquals(await findLogo(nothing.fetchFn, null, null), null);
  assertEquals(await findLogo(nothing.fetchFn, "http://localhost/", null), null);
  assertEquals(nothing.opened, []);
});

Deno.test("a logo's file name holds the ID and a fingerprint of the picture", async () => {
  const path = await logoPath("IDP-01", { bytes: png(180), ext: "png", type: "image/png" });
  assertMatch(path, /^IDP-01-[0-9a-f]{12}\.png$/);
  assertFalse(path === await logoPath("IDP-01", { bytes: png(181), ext: "png", type: "image/png" }));
});
