// Reads the text out of a CV in the student's own browser. The file itself never leaves their
// device. Contact details are taken out here, with the same rules the server uses, and the student
// sees the text and can change it before anything is sent. The PDF reader is big, so it is only
// downloaded when a student actually chooses a file.

import { removePersonalDetails } from "../../supabase/functions/_shared/contact_details";

export const MAX_PDF_BYTES = 5 * 1024 * 1024;
// The chat function accepts the same number of letters (MAX_CV_LENGTH in chat/cv.ts).
export const MAX_CV_LENGTH = 20_000;
const MAX_PAGES = 10;

// Utrecht University's page on writing a CV, checked on 21 December 2026.
export const CV_HELP = "https://students.uu.nl/begeleiding-en-ontwikkeling/career-services/zelf-aan-de-slag/cv-opstellen";

export type PdfProblem = "cvNotPdf" | "cvTooBig";

export function pdfProblem(file: { name: string; type: string; size: number }): PdfProblem | null {
  if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) return "cvNotPdf";
  if (file.size > MAX_PDF_BYTES) return "cvTooBig";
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

// What the student sees and can send: without contact details, with a word in their language
// where something was taken out, and without the empty lines a PDF leaves behind.
export function cleanCvText(text: string, removed: string): string {
  return removePersonalDetails(text, removed)
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .filter((line, index, lines) => line !== "" || (index > 0 && lines[index - 1] !== ""))
    .join("\n")
    .trim();
}
