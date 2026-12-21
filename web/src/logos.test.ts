import { describe, expect, it } from "vitest";
import { logoAddress } from "./logos";

describe("the address of a logo", () => {
  const project = "https://abc.supabase.co";

  it("is the copy in the project's public bucket", () => {
    expect(logoAddress("IDP-01-0123456789ab.png", project)).toBe("https://abc.supabase.co/storage/v1/object/public/logos/IDP-01-0123456789ab.png");
    expect(logoAddress("SUM-12-abcdefabcdef.ico", project)).toContain("/logos/SUM-12-abcdefabcdef.ico");
  });

  it("is nothing without a logo, without a project, or for a name the sync never gives", () => {
    expect(logoAddress(null, project)).toBeNull();
    expect(logoAddress("IDP-01-0123456789ab.png", null)).toBeNull();
    for (const path of ["../secret.png", "IDP-01.png", "IDP-01-0123456789ab.svg", "https://example.org/logo.png"]) {
      expect(logoAddress(path, project), path).toBeNull();
    }
  });
});
