export function safeReturnTo(
  input: string | null | undefined,
  fallback = "/contractors"
): string {
  if (!input || typeof input !== "string") {
    return fallback;
  }

  // Must start with exactly one '/' and not with '//' or '/\'
  if (!input.startsWith("/") || input.startsWith("//") || input.startsWith("/\\")) {
    return fallback;
  }

  // Must not contain backslashes anywhere
  if (input.includes("\\")) {
    return fallback;
  }

  // Must not contain control characters (ASCII 0x00 to 0x1F and 0x7F)
  if (/[\x00-\x1F\x7F]/.test(input)) {
    return fallback;
  }

  return input;
}
