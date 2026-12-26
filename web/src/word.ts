// Reads the text out of a Word file (.docx) in the student's own browser. Such a file is a zip
// with the text in one part, word/document.xml. A browser can unpack that itself, so this needs no
// package. The header and the footer are other parts and are left out: in a CV they mostly hold a
// name and contact details.

// A small file can unpack to something enormous. No CV gets near this.
const MAX_UNPACKED_BYTES = 20 * 1024 * 1024;

export async function readWordText(bytes: Uint8Array): Promise<string> {
  return wordText(new TextDecoder().decode(await unpack(bytes, /^word\/document\d*\.xml$/)));
}

// The text of the document, with one line per paragraph.
export function wordText(xml: string): string {
  const content = xml
    // A text box is written twice, the second time for old versions of Word.
    .replace(/<mc:Fallback[\s>].*?<\/mc:Fallback>/gs, "")
    // How a paragraph looks. The tab stops in it are not tabs in the text.
    .replace(/<w:pPr[\s>].*?<\/w:pPr>/gs, "");
  let text = "";
  for (const [tag, words] of content.matchAll(/<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<\/?w:p[\s>]|<w:(?:br|cr|tab|noBreakHyphen)\b[^>]*>/g)) {
    if (words !== undefined) text += decode(words);
    else if (tag.startsWith("<w:tab")) text += "\t";
    else if (tag.startsWith("<w:noBreakHyphen")) text += "-";
    else if (text !== "" && !text.endsWith("\n")) text += "\n";
  }
  return text.trim();
}

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function decode(text: string): string {
  return text.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi, (whole, hex?: string, number?: string, name?: string) => {
    if (name) return NAMED[name] ?? whole;
    const code = hex ? parseInt(hex, 16) : Number(number);
    return code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });
}

// One file out of a zip. The list of files stands at the end of a zip.
async function unpack(bytes: Uint8Array, name: RegExp): Promise<Uint8Array> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error("This is not a zip file");
  let at = view.getUint32(end + 16, true);
  for (let left = view.getUint16(end + 10, true); left > 0; left--) {
    const nameLength = view.getUint16(at + 28, true);
    if (name.test(new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength)))) {
      const packed = view.getUint16(at + 10, true) !== 0;
      const size = view.getUint32(at + 20, true);
      const file = view.getUint32(at + 42, true);
      const start = file + 30 + view.getUint16(file + 26, true) + view.getUint16(file + 28, true);
      const data = bytes.subarray(start, start + size);
      return packed ? await inflate(data) : data;
    }
    at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
  }
  throw new Error("This zip holds no Word document");
}

async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const reader = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (let next = await reader.read(); !next.done; next = await reader.read()) {
    size += next.value.length;
    if (size > MAX_UNPACKED_BYTES) {
      void reader.cancel();
      throw new Error("This document is too big");
    }
    parts.push(next.value);
  }
  const whole = new Uint8Array(size);
  let at = 0;
  for (const part of parts) {
    whole.set(part, at);
    at += part.length;
  }
  return whole;
}
