import { describe, expect, it } from "vitest";
import { safeReturnTo } from "./safe-redirect";

describe("safeReturnTo", () => {
  it("keeps valid internal relative paths", () => {
    expect(safeReturnTo("/contractors/ct-hoa")).toBe("/contractors/ct-hoa");
    expect(safeReturnTo("/customer/verifications/v1?x=1")).toBe(
      "/customer/verifications/v1?x=1"
    );
  });

  it("redirects external, malformed or protocol schemes to default fallback /contractors", () => {
    expect(safeReturnTo("https://evil.com")).toBe("/contractors");
    expect(safeReturnTo("//evil.com")).toBe("/contractors");
    expect(safeReturnTo("/\\evil.com")).toBe("/contractors");
    expect(safeReturnTo("javascript:alert(1)")).toBe("/contractors");
    expect(safeReturnTo("")).toBe("/contractors");
    expect(safeReturnTo(null)).toBe("/contractors");
    expect(safeReturnTo(undefined)).toBe("/contractors");
  });

  it("respects a custom fallback if provided", () => {
    expect(safeReturnTo("https://evil.com", "/custom-home")).toBe("/custom-home");
    expect(safeReturnTo(null, "/custom-home")).toBe("/custom-home");
  });

  it("rejects paths with backslashes anywhere or control characters", () => {
    expect(safeReturnTo("/contractors\\evil")).toBe("/contractors");
    expect(safeReturnTo("/test\u0000path")).toBe("/contractors");
  });
});
