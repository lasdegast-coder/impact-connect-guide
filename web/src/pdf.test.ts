import { describe, expect, it } from "vitest";
import cvSource from "../../supabase/functions/chat/cv.ts?raw";
import { cleanCvText, MAX_CV_LENGTH, MAX_PDF_BYTES, pdfProblem } from "./pdf";

describe("pdfProblem", () => {
  it("accepts a PDF of a normal size", () => {
    expect(pdfProblem({ name: "cv.pdf", type: "application/pdf", size: 200_000 })).toBe(null);
    // Some phones don't say what kind of file it is. Then the name decides.
    expect(pdfProblem({ name: "CV Anna.PDF", type: "", size: 200_000 })).toBe(null);
  });

  it("refuses other kinds of files and files that are too big", () => {
    expect(pdfProblem({ name: "cv.docx", type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", size: 1000 })).toBe("cvNotPdf");
    expect(pdfProblem({ name: "photo.jpg", type: "image/jpeg", size: 1000 })).toBe("cvNotPdf");
    expect(pdfProblem({ name: "cv.pdf", type: "application/pdf", size: MAX_PDF_BYTES + 1 })).toBe("cvTooBig");
  });
});

describe("cleanCvText", () => {
  it("takes out contact details with a word in the student's language, and the empty lines a PDF leaves", () => {
    const read = "Anna   Jansen\nanna@student.uu.nl  |  06-12345678\n\n\n\n2023 - 2024   Stage Waterschap Rijnland\n";
    expect(cleanCvText(read, "[weggehaald]")).toBe("Anna Jansen\n[weggehaald] | [weggehaald]\n\n2023 - 2024 Stage Waterschap Rijnland");
  });

  it("uses the same length limit as the chat function", () => {
    expect(cvSource).toContain(`export const MAX_CV_LENGTH = ${MAX_CV_LENGTH.toLocaleString("en").replace(",", "_")};`);
  });
});
