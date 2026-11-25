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

export const simulationLabSchema = z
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

// --- Stepper Lab Schemas ---

export const stepperViewSchema = z.enum([
  "state",
  "sequence",
  "state-machine",
  "timeline",
]);

export const stepperPanelKindSchema = z.enum([
  "stack",
  "queue",
  "list",
  "kv",
  "value",
]);

export const stepperPanelSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  kind: stepperPanelKindSchema,
});

export const stepperActorSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
});

export const stepperStateSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  tone: z.enum(["ok", "warn", "error"]).optional(),
});

export const stepperTransitionSchema = z.object({
  from: z.string().min(1),
  to: z.string().min(1),
  event: z.string().min(1),
});

export const stepperTrackSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
});

export const stepperBarSchema = z.object({
  track: z.string().min(1),
  start: z.number(),
  end: z.number(),
  label: z.string().min(1),
  tone: z.enum(["ok", "warn", "error"]).optional(),
});

export const stepperMessageKindSchema = z.enum(["request", "response", "error"]);

export const stepperMessageSchema = z.object({
  from: z.string().min(1),
  to: z.string().min(1),
  label: z.string().min(1),
  kind: stepperMessageKindSchema.optional(),
});

export const stepperPredictSchema = z.object({
  question: z.string().min(1),
  choices: z.array(z.string().min(1)).min(2).max(4),
  answer: z.number().int(),
  explanation: z.string().min(1),
});

export const stepperStepSchema = z.object({
  seq: z.number().int().positive(),
  note: z.string().min(1),
  console: z.array(z.string().max(500)).max(20).optional(),
  panels: z
    .record(
      z.string(),
      z.union([
        z.array(z.string()),
        z.record(z.string(), z.string()),
        z.string(),
      ])
    )
    .optional(),
  message: stepperMessageSchema.optional(),
  event: z.string().min(1).optional(),
  state: z.string().min(1).optional(),
  bars: z.array(stepperBarSchema).optional(),
  predict: stepperPredictSchema.optional(),
});

export const stepperLabSchema = z
  .object({
    labId: z.string().min(1),
    lessonId: z.string().regex(/^\d{2}$/, "lessonId must match /^\\d{2}$/"),
    title: z.string().min(1),
    mode: z.literal("stepper"),
    view: stepperViewSchema,
    intro: z.string().optional(),
    code: labCodeSchema.optional(),
    panels: z.array(stepperPanelSchema).optional(),
    actors: z.array(stepperActorSchema).optional(),
    states: z.array(stepperStateSchema).optional(),
    transitions: z.array(stepperTransitionSchema).optional(),
    initialState: z.string().min(1).optional(),
    tracks: z.array(stepperTrackSchema).optional(),
    frameBudgetMs: z.number().optional(),
    steps: z.array(stepperStepSchema).min(1).max(30),
    assertions: z.array(z.string()),
  })
  .superRefine((manifest, ctx) => {
    // 1. Seq starts at 1 and strictly increases
    manifest.steps.forEach((step, index) => {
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

    // 2. Unique panel ids
    const panelIds = new Set<string>();
    const panelMap = new Map<string, z.infer<typeof stepperPanelSchema>>();
    if (manifest.panels) {
      manifest.panels.forEach((p, index) => {
        if (panelIds.has(p.id)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Duplicate panel id "${p.id}"`,
            path: ["panels", index, "id"],
          });
        } else {
          panelIds.add(p.id);
          panelMap.set(p.id, p);
        }
      });
    }

    // 3. Unique actor ids
    const actorIds = new Set<string>();
    if (manifest.actors) {
      manifest.actors.forEach((a, index) => {
        if (actorIds.has(a.id)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Duplicate actor id "${a.id}"`,
            path: ["actors", index, "id"],
          });
        } else {
          actorIds.add(a.id);
        }
      });
    }

    // 4. Unique state ids
    const stateIds = new Set<string>();
    if (manifest.states) {
      manifest.states.forEach((s, index) => {
        if (stateIds.has(s.id)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Duplicate state id "${s.id}"`,
            path: ["states", index, "id"],
          });
        } else {
          stateIds.add(s.id);
        }
      });
    }

    // 5. Unique track ids
    const trackIds = new Set<string>();
    if (manifest.tracks) {
      manifest.tracks.forEach((t, index) => {
        if (trackIds.has(t.id)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Duplicate track id "${t.id}"`,
            path: ["tracks", index, "id"],
          });
        } else {
          trackIds.add(t.id);
        }
      });
    }

    // 6. View required definitions and absent fields
    if (manifest.view === "state") {
      if (!manifest.panels || manifest.panels.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "View 'state' requires panels to be defined",
          path: ["panels"],
        });
      }
      if (manifest.actors !== undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "View 'state' must not define actors",
          path: ["actors"],
        });
      }
      if (manifest.states !== undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "View 'state' must not define states",
          path: ["states"],
        });
      }
      if (manifest.transitions !== undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "View 'state' must not define transitions",
          path: ["transitions"],
        });
      }
      if (manifest.initialState !== undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "View 'state' must not define initialState",
          path: ["initialState"],
        });
      }
      if (manifest.tracks !== undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "View 'state' must not define tracks",
          path: ["tracks"],
        });
      }
      manifest.steps.forEach((step, sIndex) => {
        if (step.message !== undefined) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Step must not define message in state view",
            path: ["steps", sIndex, "message"],
          });
        }
        if (step.event !== undefined) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Step must not define event in state view",
            path: ["steps", sIndex, "event"],
          });
        }
        if (step.state !== undefined) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Step must not define state in state view",
            path: ["steps", sIndex, "state"],
          });
        }
        if (step.bars !== undefined) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Step must not define bars in state view",
            path: ["steps", sIndex, "bars"],
          });
        }
        if (step.panels) {
          for (const [panelId, val] of Object.entries(step.panels)) {
            const panelDef = panelMap.get(panelId);
            if (!panelDef) {
              ctx.addIssue({
                code: z.ZodIssueCode.custom,
                message: `Panel id "${panelId}" references non-existent panel`,
                path: ["steps", sIndex, "panels", panelId],
              });
            } else {
              if (
                panelDef.kind === "stack" ||
                panelDef.kind === "queue" ||
                panelDef.kind === "list"
              ) {
                if (
                  !Array.isArray(val) ||
                  !val.every((item) => typeof item === "string")
                ) {
                  ctx.addIssue({
                    code: z.ZodIssueCode.custom,
                    message: `Panel "${panelId}" of kind "${panelDef.kind}" must be string[]`,
                    path: ["steps", sIndex, "panels", panelId],
                  });
                }
              } else if (panelDef.kind === "kv") {
                if (
                  typeof val !== "object" ||
                  val === null ||
                  Array.isArray(val) ||
                  !Object.values(val).every((item) => typeof item === "string")
                ) {
                  ctx.addIssue({
                    code: z.ZodIssueCode.custom,
                    message: `Panel "${panelId}" of kind "kv" must be Record<string, string>`,
                    path: ["steps", sIndex, "panels", panelId],
                  });
                }
              } else if (panelDef.kind === "value") {
                if (typeof val !== "string") {
                  ctx.addIssue({
                    code: z.ZodIssueCode.custom,
                    message: `Panel "${panelId}" of kind "value" must be string`,
                    path: ["steps", sIndex, "panels", panelId],
                  });
                }
              }
            }
          }
        }
      });
    } else if (manifest.view === "sequence") {
      if (!manifest.actors || manifest.actors.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "View 'sequence' requires actors to be defined",
          path: ["actors"],
        });
      }
      if (manifest.panels !== undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "View 'sequence' must not define panels",
          path: ["panels"],
        });
      }
      if (manifest.states !== undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "View 'sequence' must not define states",
          path: ["states"],
        });
      }
      if (manifest.transitions !== undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "View 'sequence' must not define transitions",
          path: ["transitions"],
        });
      }
      if (manifest.initialState !== undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "View 'sequence' must not define initialState",
          path: ["initialState"],
        });
      }
      if (manifest.tracks !== undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "View 'sequence' must not define tracks",
          path: ["tracks"],
        });
      }
      manifest.steps.forEach((step, sIndex) => {
        if (step.panels !== undefined) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Step must not define panels in sequence view",
            path: ["steps", sIndex, "panels"],
          });
        }
        if (step.event !== undefined) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Step must not define event in sequence view",
            path: ["steps", sIndex, "event"],
          });
        }
        if (step.state !== undefined) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Step must not define state in sequence view",
            path: ["steps", sIndex, "state"],
          });
        }
        if (step.bars !== undefined) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Step must not define bars in sequence view",
            path: ["steps", sIndex, "bars"],
          });
        }
        if (step.message) {
          if (!actorIds.has(step.message.from)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: `Message from "${step.message.from}" references non-existent actor`,
              path: ["steps", sIndex, "message", "from"],
            });
          }
          if (!actorIds.has(step.message.to)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: `Message to "${step.message.to}" references non-existent actor`,
              path: ["steps", sIndex, "message", "to"],
            });
          }
        }
      });
    } else if (manifest.view === "state-machine") {
      if (!manifest.states || manifest.states.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "View 'state-machine' requires states to be defined",
          path: ["states"],
        });
      }
      if (manifest.panels !== undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "View 'state-machine' must not define panels",
          path: ["panels"],
        });
      }
      if (manifest.actors !== undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "View 'state-machine' must not define actors",
          path: ["actors"],
        });
      }
      if (manifest.tracks !== undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "View 'state-machine' must not define tracks",
          path: ["tracks"],
        });
      }
      if (
        manifest.initialState !== undefined &&
        !stateIds.has(manifest.initialState)
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Initial state "${manifest.initialState}" references non-existent state`,
          path: ["initialState"],
        });
      }
      if (manifest.transitions) {
        manifest.transitions.forEach((t, tIndex) => {
          if (!stateIds.has(t.from)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: `Transition from "${t.from}" references non-existent state`,
              path: ["transitions", tIndex, "from"],
            });
          }
          if (!stateIds.has(t.to)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: `Transition to "${t.to}" references non-existent state`,
              path: ["transitions", tIndex, "to"],
            });
          }
        });
      }
      manifest.steps.forEach((step, sIndex) => {
        if (step.panels !== undefined) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Step must not define panels in state-machine view",
            path: ["steps", sIndex, "panels"],
          });
        }
        if (step.message !== undefined) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Step must not define message in state-machine view",
            path: ["steps", sIndex, "message"],
          });
        }
        if (step.bars !== undefined) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Step must not define bars in state-machine view",
            path: ["steps", sIndex, "bars"],
          });
        }
        if (step.state !== undefined && !stateIds.has(step.state)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Step state "${step.state}" references non-existent state`,
            path: ["steps", sIndex, "state"],
          });
        }
      });
    } else if (manifest.view === "timeline") {
      if (!manifest.tracks || manifest.tracks.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "View 'timeline' requires tracks to be defined",
          path: ["tracks"],
        });
      }
      if (manifest.panels !== undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "View 'timeline' must not define panels",
          path: ["panels"],
        });
      }
      if (manifest.actors !== undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "View 'timeline' must not define actors",
          path: ["actors"],
        });
      }
      if (manifest.states !== undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "View 'timeline' must not define states",
          path: ["states"],
        });
      }
      if (manifest.transitions !== undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "View 'timeline' must not define transitions",
          path: ["transitions"],
        });
      }
      if (manifest.initialState !== undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "View 'timeline' must not define initialState",
          path: ["initialState"],
        });
      }
      manifest.steps.forEach((step, sIndex) => {
        if (step.panels !== undefined) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Step must not define panels in timeline view",
            path: ["steps", sIndex, "panels"],
          });
        }
        if (step.message !== undefined) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Step must not define message in timeline view",
            path: ["steps", sIndex, "message"],
          });
        }
        if (step.event !== undefined) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Step must not define event in timeline view",
            path: ["steps", sIndex, "event"],
          });
        }
        if (step.state !== undefined) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: "Step must not define state in timeline view",
            path: ["steps", sIndex, "state"],
          });
        }
        if (step.bars) {
          step.bars.forEach((bar, bIndex) => {
            if (!trackIds.has(bar.track)) {
              ctx.addIssue({
                code: z.ZodIssueCode.custom,
                message: `Bar track "${bar.track}" references non-existent track`,
                path: ["steps", sIndex, "bars", bIndex, "track"],
              });
            }
            if (bar.end < bar.start) {
              ctx.addIssue({
                code: z.ZodIssueCode.custom,
                message: `Bar end (${bar.end}) cannot be less than start (${bar.start})`,
                path: ["steps", sIndex, "bars", bIndex, "end"],
              });
            }
          });
        }
      });
    }

    // 7. Predict question validation
    manifest.steps.forEach((step, sIndex) => {
      if (step.predict) {
        if (
          step.predict.answer < 0 ||
          step.predict.answer >= step.predict.choices.length
        ) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Predict answer ${step.predict.answer} is out of bounds for choices (length ${step.predict.choices.length})`,
            path: ["steps", sIndex, "predict", "answer"],
          });
        }
      }
    });

    // 8. Code highlight references
    if (manifest.code?.highlight) {
      const stepSeqs = new Set(manifest.steps.map((s) => String(s.seq)));
      for (const key of Object.keys(manifest.code.highlight)) {
        if (!stepSeqs.has(key)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Code highlight key "${key}" references non-existent step seq`,
            path: ["code", "highlight", key],
          });
        }
      }
    }
  });

export const labManifestSchema = z.discriminatedUnion("mode", [
  simulationLabSchema,
  stepperLabSchema,
]);

export type LabNodeType = z.infer<typeof labNodeTypeSchema>;
export type LabNode = z.infer<typeof labNodeSchema>;
export type LabEdge = z.infer<typeof labEdgeSchema>;
export type LabFailurePoint = z.infer<typeof labFailurePointSchema>;
export type LabStep = z.infer<typeof labStepSchema>;
export type LabCode = z.infer<typeof labCodeSchema>;

export type SimulationLab = z.infer<typeof simulationLabSchema>;
export type StepperLab = z.infer<typeof stepperLabSchema>;
export type StepperView = z.infer<typeof stepperViewSchema>;
export type StepperPanel = z.infer<typeof stepperPanelSchema>;
export type StepperActor = z.infer<typeof stepperActorSchema>;
export type StepperState = z.infer<typeof stepperStateSchema>;
export type StepperTransition = z.infer<typeof stepperTransitionSchema>;
export type StepperTrack = z.infer<typeof stepperTrackSchema>;
export type StepperBar = z.infer<typeof stepperBarSchema>;
export type StepperMessage = z.infer<typeof stepperMessageSchema>;
export type StepperPredict = z.infer<typeof stepperPredictSchema>;
export type StepperStep = z.infer<typeof stepperStepSchema>;

export type LabManifest =
  | SimulationLab
  | (Omit<StepperLab, "steps"> & {
      // Compatibility fields for un-narrowed simulation callers
      nodes: LabNode[];
      edges: LabEdge[];
      allowedActions: string[];
      failurePoints: LabFailurePoint[];
      steps: LabStep[];
    });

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
  return result.data as LabManifest;
}
