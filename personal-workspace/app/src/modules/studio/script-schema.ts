import { z } from "zod";

export const CLIP_SECONDS = 10;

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
      line.start > CLIP_SECONDS ||
      line.end < 0 ||
      line.end > CLIP_SECONDS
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
  })
  .superRefine((val, ctx) => {
    const res = validateDialogue(val.dialogue);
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
export type SceneInput = z.infer<typeof SceneInputSchema>;

export const AiSceneSchema = z.object({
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
  dialogue: z.array(DialogueLineSchema).max(2),
});

export type AiScene = z.infer<typeof AiSceneSchema>;

export const AiScriptSchema = z.object({
  scenes: z.array(AiSceneSchema).min(1).max(30),
});

export const AiScript = AiScriptSchema;
export type AiScript = z.infer<typeof AiScriptSchema>;
