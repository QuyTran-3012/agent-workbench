import { z } from "zod";

export const CLIP_SECONDS = 10;
export const SCENE_SECONDS_MIN = 5;
export const SCENE_SECONDS_MAX = 15;
// Muse only accepts these scene lengths (memory.md 2026-11-10); only AI-generated scripts are restricted to them.
export const MUSE_SCENE_SECONDS = [5, 10, 15] as const;
export const CONTINUITY_MAX_CHARS = 1000;
export const MAX_SCENES = 120;

export type DialogueValidationResult =
  | { ok: true }
  | { ok: false; index: number; reason: "RANGE" | "ORDER" | "OVERLAP" };

export const DialogueLineSchema = z.object({
  speaker: z.string().trim().min(1).max(60),
  text: z.string().trim().min(1).max(200),
  start: z.number(),
  end: z.number(),
});

export type DialogueLine = z.infer<typeof DialogueLineSchema>;

function hasAtMostOneDecimal(n: number): boolean {
  return Math.abs(Math.round(n * 10) - n * 10) < 1e-6;
}

export function validateDialogue(
  lines: Array<{ start: number; end: number }>,
  maxSeconds: number = CLIP_SECONDS,
): DialogueValidationResult {
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    if (
      typeof line.start !== "number" ||
      typeof line.end !== "number" ||
      !Number.isFinite(line.start) ||
      !Number.isFinite(line.end) ||
      !hasAtMostOneDecimal(line.start) ||
      !hasAtMostOneDecimal(line.end) ||
      line.start < 0 ||
      line.start > maxSeconds ||
      line.end < 0 ||
      line.end > maxSeconds
    ) {
      return { ok: false, index: i, reason: "RANGE" };
    }

    if (line.start >= line.end) {
      return { ok: false, index: i, reason: "ORDER" };
    }
  }

  if (lines.length <= 1) {
    return { ok: true };
  }

  // Sort lines by start ascending (then originalIndex)
  const indexed = lines.map((line, index) => ({ line, originalIndex: index }));
  indexed.sort((a, b) => {
    const diff = Math.round(a.line.start * 10) - Math.round(b.line.start * 10);
    if (diff !== 0) return diff;
    return a.originalIndex - b.originalIndex;
  });

  for (let k = 1; k < indexed.length; k++) {
    if (
      Math.round(indexed[k].line.start * 10) <
      Math.round(indexed[k - 1].line.end * 10)
    ) {
      return { ok: false, index: indexed[k].originalIndex, reason: "OVERLAP" };
    }
  }

  return { ok: true };
}

export const SceneInputSchema = z
  .object({
    action: z.string().trim().min(1).max(1000),
    characterIds: z.array(z.string().min(1)).max(6),
    settingId: z.string().min(1).nullable(),
    dialogue: z.array(DialogueLineSchema).max(2),
    duration: z.number().int().min(SCENE_SECONDS_MIN).max(SCENE_SECONDS_MAX).optional(),
    continuity: z.string().trim().max(CONTINUITY_MAX_CHARS).nullable().optional(),
    transitionMode: z.enum(["continue", "cut"]).optional().default("continue"),
  })
  .superRefine((val, ctx) => {
    const res = validateDialogue(val.dialogue, val.duration ?? CLIP_SECONDS);
    if (!res.ok) {
      ctx.addIssue({
        code: "custom",
        path: ["dialogue", res.index],
        message: res.reason,
        params: { index: res.index, reason: res.reason },
      });
    }
  });

export const SceneInput = SceneInputSchema;
export type SceneInput = z.input<typeof SceneInputSchema>;

export const AiDialogueLineSchema = z.object({
  speaker: z.string().trim().min(1).max(60),
  text: z.string().trim().min(1).max(1000),
  start: z.number(),
  end: z.number(),
});

export type AiDialogueLine = z.infer<typeof AiDialogueLineSchema>;

export const AiSceneSchema = z.object({
  transitionMode: z.enum(["continue", "cut"]).optional().default("continue"),
  action: z.string().trim().min(1).max(1000),
  characters: z.array(z.string().trim().min(1)).max(6),
  setting: z
    .string()
    .trim()
    .max(200)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional()
    .transform((v) => v ?? null),
  // Thiếu "dialogue" nghĩa là cảnh không có lời thoại.
  dialogue: z.array(AiDialogueLineSchema).max(10).optional().transform((v) => v ?? []),
  duration: z
    .number()
    .refine((v) => (MUSE_SCENE_SECONDS as readonly number[]).includes(v))
    .optional(),
  id: z.string().trim().max(40).optional(),
  continuity: z
    .string()
    .trim()
    .max(CONTINUITY_MAX_CHARS)
    .optional()
    .transform((v) => (v ? v : null)),
});

export type AiScene = z.infer<typeof AiSceneSchema>;

export const AiScriptSchema = z.object({
  title: z.string().trim().max(200).optional(),
  style: z.string().trim().max(1000).optional(),
  scenes: z.array(AiSceneSchema).min(1).max(MAX_SCENES),
});

export const AiScript = AiScriptSchema;
export type AiScript = z.infer<typeof AiScriptSchema>;
