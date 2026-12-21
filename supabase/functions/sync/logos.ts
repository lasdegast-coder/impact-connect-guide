// Finds a programme's logo on its website (decided 21 December 2026).
//
// After a sync, the server opens the programme's web page once, looks for the icon the website
// gives itself (an "apple-touch-icon", another icon link, or /favicon.ico), downloads the largest
// one that is a real picture of at least 32 pixels, and keeps a copy in the storage bucket "logos".
// A student's browser only ever loads that copy, never the programme's website.
//
// The team can give a better logo in the Catalogue column "Logo URL": that link is tried first.
// SVG files are never taken: they can hold scripts.

export const LOGO_MAX_BYTES = 300_000;
// The icons are named at the top of a page, so only its first part is read.
const PAGE_READ_BYTES = 400_000;
const TIMEOUT_MS = 6_000;
const MIN_PIXELS = 32;
// A plain browser name, so websites answer as they would to a visitor. It says nothing about us.
const USER_AGENT = "Mozilla/5.0 (compatible; LogoCheck/1.0)";

type Bytes = Uint8Array<ArrayBuffer>;
export type Picture = { bytes: Bytes; ext: "png" | "jpg" | "webp" | "gif" | "ico"; type: string };

const TYPES: Record<Picture["ext"], string> = {
  png: "image/png",
  jpg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  ico: "image/x-icon",
};

// The icons a web page names, best first: apple-touch-icons (made for app screens, usually 180
// pixels), then other icons by their stated size, then /favicon.ico.
export function iconCandidates(html: string, pageUrl: string): string[] {
  const found: { url: string; score: number }[] = [];
  for (const tag of html.match(/<link\b[^>]*>/gi) ?? []) {
    const rel = attribute(tag, "rel")?.toLowerCase().split(/\s+/) ?? [];
    const href = attribute(tag, "href");
    if (!href) continue;
    const touch = rel.includes("apple-touch-icon") || rel.includes("apple-touch-icon-precomposed");
    if (!touch && !rel.includes("icon")) continue;
    const type = attribute(tag, "type")?.toLowerCase() ?? "";
    if (type.includes("svg") || /\.svg(\?|#|$)/i.test(href) || href.startsWith("data:")) continue;
    const sizes = (attribute(tag, "sizes") ?? "").match(/\d+/g)?.map(Number) ?? [];
    const size = sizes.length > 0 ? Math.max(...sizes) : touch ? 180 : 16;
    const url = absolute(href, pageUrl);
    if (url) found.push({ url, score: (touch ? 1000 : 0) + size });
  }
  found.sort((a, b) => b.score - a.score);
  const favicon = absolute("/favicon.ico", pageUrl);
  return unique([...found.map((item) => item.url), ...(favicon ? [favicon] : [])]);
}

function attribute(tag: string, name: string): string | null {
  const match = tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
  if (!match) return null;
  return (match[1] ?? match[2] ?? match[3] ?? "").replaceAll("&amp;", "&").trim() || null;
}

function absolute(href: string, base: string): string | null {
  try {
    const url = new URL(href, base);
    return isPublicWebAddress(url) ? url.href : null;
  } catch {
    return null;
  }
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}

// Only http(s) addresses on the public internet. The links come from the team's own sheet, but a
// typo should never make the server open an address inside a private network.
export function isPublicWebAddress(url: URL): boolean {
  if (url.protocol !== "https:" && url.protocol !== "http:") return false;
  if (url.username || url.password) return false;
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
    return false;
  }
  if (!host.includes(".") && !host.includes(":")) return false;
  const ipv4 = host.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    return !(a === 0 || a === 10 || a === 127 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224);
  }
  if (host.includes(":")) return false; // an IPv6 address: websites use names
  return true;
}

// What kind of picture the bytes are, by their first bytes (not by what the website says).
export function pictureKind(bytes: Uint8Array): Picture["ext"] | null {
  const starts = (...values: number[]) => values.every((value, index) => bytes[index] === value);
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "png";
  if (starts(0xff, 0xd8, 0xff)) return "jpg";
  if (starts(0x47, 0x49, 0x46, 0x38)) return "gif";
  if (starts(0x52, 0x49, 0x46, 0x46) && text(bytes, 8, 4) === "WEBP") return "webp";
  if (starts(0x00, 0x00, 0x01, 0x00) && bytes.length > 22) return "ico";
  return null;
}

// Width and height in pixels, or null when the file doesn't say.
export function pictureSize(bytes: Uint8Array, kind: Picture["ext"]): { width: number; height: number } | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  try {
    switch (kind) {
      case "png":
        return { width: view.getUint32(16), height: view.getUint32(20) };
      case "gif":
        return { width: view.getUint16(6, true), height: view.getUint16(8, true) };
      case "ico": {
        // A list of pictures in one file. Width 0 means 256. The largest counts.
        const count = view.getUint16(4, true);
        let best = 0;
        for (let i = 0; i < count && 6 + i * 16 + 1 < bytes.length; i++) {
          const width = bytes[6 + i * 16] || 256;
          const height = bytes[6 + i * 16 + 1] || 256;
          best = Math.max(best, Math.min(width, height));
        }
        return best > 0 ? { width: best, height: best } : null;
      }
      case "webp": {
        const chunk = text(bytes, 12, 4);
        if (chunk === "VP8X") {
          return { width: 1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16)), height: 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16)) };
        }
        if (chunk === "VP8L") {
          const bits = view.getUint32(21, true);
          return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
        }
        if (chunk === "VP8 ") return { width: view.getUint16(26, true) & 0x3fff, height: view.getUint16(28, true) & 0x3fff };
        return null;
      }
      case "jpg": {
        // Walk the markers until the one with the frame size (SOF0 to SOF15, without C4, C8 and CC).
        let offset = 2;
        while (offset + 9 < bytes.length) {
          if (bytes[offset] !== 0xff) return null;
          const marker = bytes[offset + 1];
          if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
            return { width: view.getUint16(offset + 7), height: view.getUint16(offset + 5) };
          }
          offset += 2 + view.getUint16(offset + 2);
        }
        return null;
      }
    }
  } catch {
    return null;
  }
}

function text(bytes: Uint8Array, start: number, length: number): string {
  return String.fromCharCode(...bytes.slice(start, start + length));
}

// A picture that is fine to show: a known kind, small enough, and at least 32 pixels each way.
export function usablePicture(bytes: Bytes): Picture | null {
  if (bytes.length === 0 || bytes.length > LOGO_MAX_BYTES) return null;
  const ext = pictureKind(bytes);
  if (!ext) return null;
  const size = pictureSize(bytes, ext);
  if (!size || Math.min(size.width, size.height) < MIN_PIXELS) return null;
  return { bytes, ext, type: TYPES[ext] };
}

// Opens a web address with a time limit, and reads at most `maxBytes`. A longer file is refused,
// unless `keepStart` is set: then only its start is kept. Null when that fails.
async function download(
  fetchFn: typeof fetch,
  address: string,
  maxBytes: number,
  keepStart = false,
): Promise<{ bytes: Bytes; url: string; contentType: string } | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetchFn(address, {
      headers: { "User-Agent": USER_AGENT, "Accept": "text/html,image/*;q=0.9,*/*;q=0.5" },
      redirect: "follow",
      signal: controller.signal,
    });
    const finalUrl = response.url || address;
    if (!response.ok || !response.body || !isPublicWebAddress(new URL(finalUrl))) {
      await response.body?.cancel();
      return null;
    }
    const declared = Number(response.headers.get("content-length") ?? "0");
    if (declared > maxBytes && !keepStart) {
      await response.body.cancel();
      return null;
    }
    const chunks: Uint8Array[] = [];
    let total = 0;
    const reader = response.body.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (total + value.length > maxBytes) {
        await reader.cancel();
        if (!keepStart) return null;
        chunks.push(value.slice(0, maxBytes - total));
        total = maxBytes;
        break;
      }
      total += value.length;
      chunks.push(value);
    }
    const bytes = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.length;
    }
    return { bytes, url: finalUrl, contentType: response.headers.get("content-type") ?? "" };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// Looks for a usable logo: first the team's own link, then the icons the website names.
export async function findLogo(
  fetchFn: typeof fetch,
  website: string | null,
  teamLink: string | null,
): Promise<Picture | null> {
  const tried = new Set<string>();
  const tryPicture = async (address: string) => {
    if (tried.has(address)) return null;
    tried.add(address);
    const file = await download(fetchFn, address, LOGO_MAX_BYTES);
    return file ? usablePicture(file.bytes) : null;
  };

  if (teamLink) {
    const picture = await tryPicture(teamLink);
    if (picture) return picture;
  }
  if (!website) return null;
  let start: URL;
  try {
    start = new URL(website);
  } catch {
    return null;
  }
  if (!isPublicWebAddress(start)) return null;

  const page = await download(fetchFn, start.href, PAGE_READ_BYTES, true);
  const html = page && /html/i.test(page.contentType) ? new TextDecoder().decode(page.bytes) : "";
  // The icons of the page, or of its home page when the page names none.
  const candidates = iconCandidates(html, page?.url ?? start.href);
  for (const address of candidates.slice(0, 5)) {
    const picture = await tryPicture(address);
    if (picture) return picture;
  }
  return null;
}

// The file name in the bucket: the programme's ID and a fingerprint of the picture, so a new logo
// gets a new name and no browser keeps showing the old one.
export async function logoPath(programmeId: string, picture: Picture): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", picture.bytes));
  const fingerprint = [...digest.slice(0, 6)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return `${programmeId}-${fingerprint}.${picture.ext}`;
}
