export function validateMusicVolume(volume: unknown): { ok: true; volume: number } | { ok: false; code: "INVALID" } {
  if (typeof volume !== "number" || !Number.isFinite(volume) || volume < 0 || volume > 1) {
    return { ok: false, code: "INVALID" }
  }
  return { ok: true, volume }
}
