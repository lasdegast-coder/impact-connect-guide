import { describe, expect, it } from "vitest";
import { codeErrorKey, isValidEmail, loginErrorKey, redirectUrl } from "./auth";

describe("isValidEmail", () => {
  it("accepts ordinary addresses, with spaces around them", () => {
    expect(isValidEmail("anna@students.uu.nl")).toBe(true);
    expect(isValidEmail("  a.b-c+tag@example.org ")).toBe(true);
  });

  it("refuses addresses that cannot receive an email", () => {
    for (const value of ["", "anna", "anna@", "@example.org", "anna@example", "anna example@x.org", "a@b.c"]) {
      expect(isValidEmail(value), value).toBe(false);
    }
  });
});

describe("redirectUrl", () => {
  it("points back to this page without tokens or parameters", () => {
    expect(redirectUrl({ origin: "https://lasdegast-coder.github.io", pathname: "/impact-connect-guide/" })).toBe(
      "https://lasdegast-coder.github.io/impact-connect-guide/",
    );
    expect(redirectUrl({ origin: "http://localhost:5173", pathname: "/" })).toBe("http://localhost:5173/");
  });
});

describe("login errors", () => {
  it("explain a rate limit", () => {
    expect(loginErrorKey({ status: 429 })).toBe("loginRateLimited");
    expect(loginErrorKey({ status: 400, code: "over_email_send_rate_limit" })).toBe("loginRateLimited");
  });

  it("explain an invalid address", () => {
    expect(loginErrorKey({ status: 400, code: "email_address_invalid" })).toBe("loginInvalidEmail");
  });

  it("fall back to a general message without showing raw error text", () => {
    expect(loginErrorKey({ status: 500, code: "unexpected_failure" })).toBe("loginFailed");
    expect(loginErrorKey(null)).toBe("loginFailed");
  });

  it("tell the student when a code is wrong or expired", () => {
    expect(codeErrorKey({ status: 403, code: "otp_expired" })).toBe("loginCodeInvalid");
    expect(codeErrorKey({ status: 401 })).toBe("loginCodeInvalid");
    expect(codeErrorKey({ status: 429 })).toBe("loginRateLimited");
    expect(codeErrorKey({ status: 500 })).toBe("loginFailed");
  });
});
