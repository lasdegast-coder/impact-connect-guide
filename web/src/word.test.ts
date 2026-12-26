import { describe, expect, it } from "vitest";
import { readWordText, wordText } from "./word";

const paragraph = (inside: string) => `<w:p w:rsidR="00A1">${inside}</w:p>`;
const run = (text: string) => `<w:r><w:t xml:space="preserve">${text}</w:t></w:r>`;

const bytes = (text: string) => new TextEncoder().encode(text);

async function deflate(data: Uint8Array): Promise<Uint8Array> {
  const packed = new Blob([data as BlobPart]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(packed).arrayBuffer());
}

function join(parts: Uint8Array[]): Uint8Array {
  const whole = new Uint8Array(parts.reduce((size, part) => size + part.length, 0));
  let at = 0;
  for (const part of parts) {
    whole.set(part, at);
    at += part.length;
  }
  return whole;
}

// The fixed part of a zip record: numbers of two or four bytes, each at its own place.
function record(size: number, long: Record<number, number>, short: Record<number, number>): Uint8Array {
  const view = new DataView(new ArrayBuffer(size));
  for (const [at, value] of Object.entries(long)) view.setUint32(Number(at), value, true);
  for (const [at, value] of Object.entries(short)) view.setUint16(Number(at), value, true);
  return new Uint8Array(view.buffer);
}

// A zip as Word makes it, with only what the reader looks at.
async function zip(files: Record<string, string>, packed = true): Promise<Uint8Array> {
  const parts: Uint8Array[] = [];
  const list: Uint8Array[] = [];
  let at = 0;
  for (const [name, text] of Object.entries(files)) {
    const data = packed ? await deflate(bytes(text)) : bytes(text);
    // Four extra bytes stand between the name and the data, as some programs write them.
    const file = join([record(30, { 0: 0x04034b50 }, { 26: name.length, 28: 4 }), bytes(name), new Uint8Array(4), data]);
    list.push(record(46, { 0: 0x02014b50, 20: data.length, 42: at }, { 10: packed ? 8 : 0, 28: name.length }), bytes(name));
    parts.push(file);
    at += file.length;
  }
  return join([...parts, ...list, record(22, { 0: 0x06054b50, 16: at }, { 10: Object.keys(files).length })]);
}

describe("wordText", () => {
  it("gives one line per paragraph, with tabs and line breaks", () => {
    const xml = paragraph(run("Stage ") + run("Waterschap")) + paragraph(run("2023") + "<w:r><w:tab/></w:r>" + run("2024")) +
      paragraph(run("Een") + "<w:r><w:br/></w:r>" + run("twee"));
    expect(wordText(xml)).toBe("Stage Waterschap\n2023\t2024\nEen\ntwee");
  });

  it("leaves out how it looks, what was deleted, and the second copy of a text box", () => {
    const xml = paragraph('<w:pPr><w:tabs><w:tab w:val="left" w:pos="720"/></w:tabs></w:pPr>' + run("Ervaring")) +
      paragraph("<w:del><w:r><w:delText>oud</w:delText></w:r></w:del>" + run("nieuw")) +
      paragraph(`<mc:AlternateContent><mc:Choice>${paragraph(run("Talen"))}</mc:Choice><mc:Fallback>${paragraph(run("Talen"))}</mc:Fallback></mc:AlternateContent>` + run("Einde"));
    expect(wordText(xml)).toBe("Ervaring\nnieuw\nTalen\nEinde");
  });

  it("reads special characters", () => {
    expect(wordText(paragraph(run("Water &amp; bodem &lt;1&gt; caf&#233; &#x2013; &onbekend;")))).toBe("Water & bodem <1> café – &onbekend;");
  });
});

describe("readWordText", () => {
  const files = { "[Content_Types].xml": "<Types/>", "word/header1.xml": paragraph(run("Kop")), "word/document.xml": paragraph(run("Bestuur van een moestuin")) };

  it("finds the document in the file, packed or not", async () => {
    expect(await readWordText(await zip(files))).toBe("Bestuur van een moestuin");
    expect(await readWordText(await zip(files, false))).toBe("Bestuur van een moestuin");
  });

  it("refuses a file that is no Word document, and one that unpacks to something enormous", async () => {
    await expect(readWordText(bytes("gewoon wat tekst, geen Word-bestand"))).rejects.toThrow();
    await expect(readWordText(await zip({ "foto.txt": "x" }))).rejects.toThrow();
    await expect(readWordText(await zip({ "word/document.xml": "x".repeat(21 * 1024 * 1024) }))).rejects.toThrow("too big");
  });
});
