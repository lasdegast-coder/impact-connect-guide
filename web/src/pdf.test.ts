import { describe, expect, it } from "vitest";
import { MAX_PDF_BYTES, pdfProblem } from "./pdf";

describe("pdfProblem", () => {
  it("accepts a PDF of a normal size", () => {
    expect(pdfProblem({ name: "cv.pdf", type: "application/pdf", size: 200_000 })).toBe(null);
    // Some phones don't say what kind of file it is; then the name decides.
    expect(pdfProblem({ name: "CV Anna.PDF", type: "", size: 200_000 })).toBe(null);
  });

  it("refuses other kinds of files and files that are too big", () => {
    expect(pdfProblem({ name: "cv.docx", type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", size: 1000 })).toBe("experienceNotPdf");
    expect(pdfProblem({ name: "photo.jpg", type: "image/jpeg", size: 1000 })).toBe("experienceNotPdf");
    expect(pdfProblem({ name: "cv.pdf", type: "application/pdf", size: MAX_PDF_BYTES + 1 })).toBe("experiencePdfTooBig");
  });
});
