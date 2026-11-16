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
 * - voiceMerge: true requires noVoice to be true after patch, else VOICE_MERGE_NEEDS_NO_VOICE
 * - setting noVoice: false also sets museVoiceMerge = false
 */
export function applyAudioOptions(
  current: AudioOptionsState,
  patch: AudioOptionsPatch
): ApplyAudioOptionsResult {
  const nextNoVoice = patch.noVoice !== undefined ? patch.noVoice : current.noVoice

  if (patch.voiceMerge === true && !nextNoVoice) {
    return { ok: false, code: "VOICE_MERGE_NEEDS_NO_VOICE" }
  }

  let nextVoiceMerge: boolean
  if (patch.voiceMerge !== undefined) {
    nextVoiceMerge = patch.voiceMerge
  } else if (!nextNoVoice) {
    nextVoiceMerge = false
  } else {
    nextVoiceMerge = current.voiceMerge
  }

  const nextSubtitles = patch.subtitles !== undefined ? patch.subtitles : current.subtitles

  return {
    ok: true,
    next: {
      noVoice: nextNoVoice,
      subtitles: nextSubtitles,
      voiceMerge: nextVoiceMerge,
    },
  }
}
