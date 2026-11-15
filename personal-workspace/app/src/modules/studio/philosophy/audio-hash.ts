import { createHash } from "node:crypto"
import type { CitCue } from "./cit-client"
import { normalizeForMatch } from "./script-schema"

/** Hash of everything that changes the spoken audio; a mismatch means the scene needs re-reading. */
export function computeAudioTextHash(input: {
  engine: string
  voiceId: string
  speed: number
  narration: string
}): string {
  const { engine, voiceId, speed, narration } = input
  return createHash("sha256")
    .update(JSON.stringify({ engine, voiceId, speed, narration }))
    .digest("hex")
}

/** True when the cue texts, joined, equal the narration (tags and whitespace ignored). */
export function cuesMatchNarration(cues: CitCue[], narration: string): boolean {
  return normalizeForMatch(cues.map((c) => c.text).join("")) === normalizeForMatch(narration)
}

/** True when the scene has audio and it was made from the current narration and voice settings. */
export function isSceneAudioFresh(
  scene: { narration: string | null; audioAssetId: string | null; audioTextHash: string | null },
  video: { voiceId: string | null; voiceSpeed: number | null },
  engine = "vieneu"
): boolean {
  if (!scene.audioAssetId || !scene.audioTextHash || !video.voiceId) return false
  return (
    scene.audioTextHash ===
    computeAudioTextHash({
      engine,
      voiceId: video.voiceId,
      speed: video.voiceSpeed ?? 1,
      narration: scene.narration ?? "",
    })
  )
}
