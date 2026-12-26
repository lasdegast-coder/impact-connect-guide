import { describe, expect, it } from "vitest";
import cvSource from "../../supabase/functions/chat/cv.ts?raw";
import { cleanCvText, cvFileProblem, MAX_CV_LENGTH, MAX_FILE_BYTES } from "./cvFile";

const WORD = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

describe("cvFileProblem", () => {
  it("accepts a PDF and a Word file of a normal size", () => {
    expect(cvFileProblem({ name: "cv.pdf", type: "application/pdf", size: 200_000 })).toBe(null);
    expect(cvFileProblem({ name: "cv.docx", type: WORD, size: 200_000 })).toBe(null);
    // Some phones don't say what kind of file it is. Then the name decides.
    expect(cvFileProblem({ name: "CV Anna.PDF", type: "", size: 200_000 })).toBe(null);
    expect(cvFileProblem({ name: "CV Anna.DOCX", type: "", size: 200_000 })).toBe(null);
  });

  it("says what is wrong with other files", () => {
    expect(cvFileProblem({ name: "cv.doc", type: "application/msword", size: 1000 })).toBe("cvOldWord");
    expect(cvFileProblem({ name: "photo.jpg", type: "image/jpeg", size: 1000 })).toBe("cvWrongKind");
    expect(cvFileProblem({ name: "cv.pages", type: "", size: 1000 })).toBe("cvWrongKind");
    expect(cvFileProblem({ name: "cv.pdf", type: "application/pdf", size: MAX_FILE_BYTES + 1 })).toBe("cvTooBig");
    expect(cvFileProblem({ name: "cv.docx", type: WORD, size: MAX_FILE_BYTES + 1 })).toBe("cvTooBig");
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
