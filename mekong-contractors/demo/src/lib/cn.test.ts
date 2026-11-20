import { describe, expect, it } from "vitest";
import { cn } from "./cn";

describe("cn", () => {
  it("joins class names while filtering out falsy values", () => {
    expect(cn("a", false, "b", null)).toBe("a b");
  });

  it("returns an empty string when no arguments are provided", () => {
    expect(cn()).toBe("");
  });

  it("handles undefined, false, null, and empty string correctly", () => {
    expect(cn("foo", undefined, "", false, "bar", null)).toBe("foo bar");
  });
});
