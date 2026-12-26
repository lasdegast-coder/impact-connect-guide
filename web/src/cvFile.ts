// Reads the text out of a CV, a PDF or a Word file, in the student's own browser. The file itself
// never leaves their device. Contact details are taken out here, with the same rules the server uses, and the student
// sees the text and can change it before anything is sent. The PDF reader is big, so it is only
// downloaded when a student actually chooses a file.

import { removePersonalDetails } from "../../supabase/functions/_shared/contact_details";

export const MAX_FILE_BYTES = 5 * 1024 * 1024;
// The chat function accepts the same number of letters (MAX_CV_LENGTH in chat/cv.ts).
export const MAX_CV_LENGTH = 20_000;
const MAX_PAGES = 10;

// Utrecht University's page on writing a CV, checked on 21 December 2026.
export const CV_HELP = "https://students.uu.nl/begeleiding-en-ontwikkeling/career-services/zelf-aan-de-slag/cv-opstellen";

// What a student can choose. An old Word file (.doc) can be chosen but not read: greyed out in the
// list of files it would only be confusing, now the website says what to do.
const PDF = "application/pdf";
const WORD = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const OLD_WORD = "application/msword";
export const CV_FILES = [".pdf", PDF, ".docx", WORD, ".doc", OLD_WORD].join(",");

type FileInfo = { name: string; type: string };

// Some phones don't say what kind of file it is. Then the name decides.
const isPdf = (file: FileInfo) => file.type === PDF || file.name.toLowerCase().endsWith(".pdf");
const isWord = (file: FileInfo) => file.type === WORD || file.name.toLowerCase().endsWith(".docx");
const isOldWord = (file: FileInfo) => file.type === OLD_WORD || file.name.toLowerCase().endsWith(".doc");

export type CvFileProblem = "cvWrongKind" | "cvOldWord" | "cvTooBig";

export function cvFileProblem(file: FileInfo & { size: number }): CvFileProblem | null {
  if (!isPdf(file) && !isWord(file)) return isOldWord(file) ? "cvOldWord" : "cvWrongKind";
  if (file.size > MAX_FILE_BYTES) return "cvTooBig";
  return null;
}

// The text in the file, or "" when it holds none (a scan, for example).
export async function readCvFile(file: File): Promise<string> {
  if (isPdf(file)) return await readPdfText(file);
  const { readWordText } = await import("./word");
  return await readWordText(new Uint8Array(await file.arrayBuffer()));
}

// The text of the first pages.
async function readPdfText(file: File): Promise<string> {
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
