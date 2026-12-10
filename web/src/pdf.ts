// Reads the text out of a CV in the student's own browser. The file itself never leaves their
// device: only the text the student then sees (and can edit) on the start screen is sent on.
// The PDF reader is big, so it is only downloaded when a student actually chooses a file.

export const MAX_PDF_BYTES = 5 * 1024 * 1024;
const MAX_PAGES = 10;

export type PdfProblem = "experienceNotPdf" | "experiencePdfTooBig" | "experiencePdfFailed";

export function pdfProblem(file: { name: string; type: string; size: number }): PdfProblem | null {
  if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) return "experienceNotPdf";
  if (file.size > MAX_PDF_BYTES) return "experiencePdfTooBig";
  return null;
}

// The text of the first pages, or "" when the PDF holds no text (a scan, for example).
export async function readPdfText(file: File): Promise<string> {
  const { extractText, getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(new Uint8Array(await file.arrayBuffer()));
  try {
    const pages = Array.from({ length: Math.min(pdf.numPages, MAX_PAGES) }, (_, index) => index + 1);
    const { text } = await extractText(pdf, { mergePages: true, pages });
    return text.trim();
  } finally {
    await pdf.loadingTask.destroy();
  }
}
