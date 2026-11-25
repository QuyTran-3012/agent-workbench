import { z } from "zod";

export const labNodeTypeSchema = z.enum([
  "api",
  "database",
  "queue",
  "worker",
  "sse",
  "ui",
  "decision",
]);

export const labNodeSchema = z.object({
  id: z.string().min(1),
  type: labNodeTypeSchema,
  label: z.string().min(1),
  x: z.number().optional(),
  y: z.number().optional(),
});

export const labEdgeSchema = z.object({
  id: z.string().min(1),
  source: z.string().min(1),
  target: z.string().min(1),
});

export const labFailurePointSchema = z.object({
  nodeId: z.string().min(1),
  errorCode: z.string().min(1),
});

export const labStepSchema = z.object({
  seq: z.number().int().positive(),
  nodeId: z.string().min(1),
  type: z.literal("node.status.changed"),
  status: z.string().min(1),
  log: z.string(),
  console: z.array(z.string().max(500)).max(20).optional(),
});

export const labCodeSchema = z.object({
  language: z.string().min(1),
  source: z.string().max(8000),
  highlight: z.record(z.string(), z.array(z.number().int())).optional(),
});

export const labManifestSchema = z
  .object({
    labId: z.string().min(1),
    lessonId: z.string().regex(/^\d{2}$/, "lessonId must match /^\\d{2}$/"),
    title: z.string().min(1),
    mode: z.literal("simulation"),
    nodes: z.array(labNodeSchema),
    edges: z.array(labEdgeSchema),
    allowedActions: z.array(z.string()),
    failurePoints: z.array(labFailurePointSchema),
    steps: z.array(labStepSchema),
    assertions: z.array(z.string()),
    code: labCodeSchema.optional(),
  })
  .superRefine((manifest, ctx) => {
    // Unique node ids
    const nodeIds = new Set<string>();
    manifest.nodes.forEach((node, index) => {
      if (nodeIds.has(node.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Duplicate node id "${node.id}"`,
          path: ["nodes", index, "id"],
        });
      } else {
        nodeIds.add(node.id);
      }
    });

    // Unique edge ids
    const edgeIds = new Set<string>();
    manifest.edges.forEach((edge, index) => {
      if (edgeIds.has(edge.id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Duplicate edge id "${edge.id}"`,
          path: ["edges", index, "id"],
        });
      } else {
        edgeIds.add(edge.id);
      }
    });

    // Edges reference existing nodes
    manifest.edges.forEach((edge, index) => {
      if (!nodeIds.has(edge.source)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Edge source "${edge.source}" references non-existent node`,
          path: ["edges", index, "source"],
        });
      }
      if (!nodeIds.has(edge.target)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Edge target "${edge.target}" references non-existent node`,
          path: ["edges", index, "target"],
        });
      }
    });

    // Steps reference existing nodes and seq strictly increasing from 1
    manifest.steps.forEach((step, index) => {
      if (!nodeIds.has(step.nodeId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Step nodeId "${step.nodeId}" references non-existent node`,
          path: ["steps", index, "nodeId"],
        });
      }

      if (index === 0) {
        if (step.seq !== 1) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Step seq must start from 1 (received ${step.seq})`,
            path: ["steps", index, "seq"],
          });
        }
      } else {
        const prevSeq = manifest.steps[index - 1].seq;
        if (step.seq <= prevSeq) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Step seq must be strictly increasing (step ${index} seq ${step.seq} <= previous seq ${prevSeq})`,
            path: ["steps", index, "seq"],
          });
        }
      }
    });

    // Failure points reference existing nodes
    manifest.failurePoints.forEach((fp, index) => {
      if (!nodeIds.has(fp.nodeId)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Failure point nodeId "${fp.nodeId}" references non-existent node`,
          path: ["failurePoints", index, "nodeId"],
        });
      }
    });
  });

export type LabStep = z.infer<typeof labStepSchema>;
export type LabCode = z.infer<typeof labCodeSchema>;
export type LabManifest = z.infer<typeof labManifestSchema>;

export function parseLabManifest(json: unknown): LabManifest {
  const result = labManifestSchema.safeParse(json);
  if (!result.success) {
    const errorDetails = result.error.issues
      .map((issue) => {
        const path = issue.path.join(".");
        return path ? `${path}: ${issue.message}` : issue.message;
      })
      .join("; ");
    throw new Error(`Failed to parse lab manifest: ${errorDetails}`);
  }
  return result.data;
}
