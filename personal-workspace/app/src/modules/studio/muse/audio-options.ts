export interface AudioOptionsState {
  noVoice: boolean
  subtitles: boolean
  voiceMerge: boolean
}

export interface AudioOptionsPatch {
  noVoice?: boolean
  subtitles?: boolean
  voiceMerge?: boolean
}

export type ApplyAudioOptionsResult =
  | { ok: true; next: AudioOptionsState }
  | { ok: false; code: "VOICE_MERGE_NEEDS_NO_VOICE" }

/**
 * Pure rule helper applying audio option patch.
 * In ai_muse, audio options (noVoice, subtitles, voiceMerge) are always on.
 */
export function applyAudioOptions(
  current: AudioOptionsState,
  patch: AudioOptionsPatch
): ApplyAudioOptionsResult {
  void current
  void patch
  return {
    ok: true,
    next: {
      noVoice: true,
      subtitles: true,
      voiceMerge: true,
    },
  }
}
