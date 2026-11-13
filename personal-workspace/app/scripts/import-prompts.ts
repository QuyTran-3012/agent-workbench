import "dotenv/config"

import React from "react"
if (typeof (React as unknown as { createContext?: unknown }).createContext !== "function") {
  ;(React as unknown as { createContext: unknown }).createContext = () => ({})
}

import * as fs from "node:fs"
import { parseArgs } from "node:util"
import type { PrismaClient } from "@/generated/prisma/client"
import { createDatabaseClient } from "@/server/db"
import { PromptSourceKeySchema, type PromptSourceKey } from "@/modules/prompts/contracts"
import {
  generateAndPersistLegacyImportPreview,
  loadVerifiedPersistedLegacyManifest,
  type LegacyImportPreviewDTO,
} from "@/modules/prompts/import/manifest"
import { confirmLegacyImportBatch } from "@/modules/prompts/import/confirm"
import { startPromptWorker } from "@/../worker/prompts-main"
import {
  getPromptLegacyRoot,
  getPromptMediaRoot,
} from "@/modules/prompts/media/storage"

export type ImportCliOptions = {
  targetDb: string
  mode: "dry-run" | "pilot" | "full" | "idempotency-pilot"
  sources: PromptSourceKey[]
  pilotLimit: number
  actorEmail: string
  manifestIds?: Record<string, string>
}

export function parseCliArgs(args: string[]): ImportCliOptions {
  const { values } = parseArgs({
    args,
    options: {
      "target-db": { type: "string" },
      mode: { type: "string", default: "pilot" },
      sources: { type: "string", default: "meigen,prompthero,prompts-chat,youmind" },
      "pilot-limit": { type: "string", default: "20" },
      "actor-email": { type: "string", default: "admin@personal-workspace.local" },
      "manifest-ids": { type: "string" },
      "manifest-file": { type: "string" },
    },
    strict: false,
  })

  if (!values["target-db"]) {
    throw new Error("CLI_ARG_ERROR: --target-db is required (e.g. --target-db personal_workspace)")
  }

  const rawMode = typeof values.mode === "string" ? values.mode : "pilot"
  if (!["dry-run", "pilot", "full", "idempotency-pilot"].includes(rawMode)) {
    throw new Error(`CLI_ARG_ERROR: Invalid mode '${rawMode}'. Must be dry-run, pilot, full, or idempotency-pilot`)
  }

  const rawSources = typeof values.sources === "string" ? values.sources : ""
  const sourceKeys = rawSources
    .split(",")
    .map((s: string) => s.trim())
    .filter(Boolean)
    .map((s: string) => PromptSourceKeySchema.parse(s))

  let manifestIds: Record<string, string> | undefined
  if (values["manifest-file"]) {
    try {
      const content = fs.readFileSync(values["manifest-file"] as string, "utf8")
      manifestIds = JSON.parse(content)
    } catch (err) {
      console.warn("Could not read manifest-file:", err)
    }
  } else if (values["manifest-ids"]) {
    try {
      manifestIds = JSON.parse(values["manifest-ids"] as string)
    } catch {
      // Ignore parse failure
    }
  }

  const pilotLimitStr = typeof values["pilot-limit"] === "string" ? values["pilot-limit"] : "20"
  return {
    targetDb: values["target-db"] as string,
    mode: rawMode as ImportCliOptions["mode"],
    sources: sourceKeys,
    pilotLimit: parseInt(pilotLimitStr, 10),
    actorEmail: (values["actor-email"] as string) || "admin@personal-workspace.local",
    manifestIds,
  }
}

export function verifyTargetDatabase(databaseUrl: string, expectedDbName: string): void {
  let parsedName = ""
  try {
    const u = new URL(databaseUrl)
    parsedName = u.pathname.replace(/^\//, "")
  } catch (err) {
    throw new Error(`INVALID_DATABASE_URL: Cannot parse connection URL: ${err}`)
  }

  if (parsedName !== expectedDbName) {
    throw new Error(
      `TARGET_DB_MISMATCH: Connection URL points to database '${parsedName}', but expected '${expectedDbName}'. Refusing to proceed.`
    )
  }
}

export function isActorAdmin(user: { role: string; banned?: boolean | null } | null): boolean {
  if (!user || Boolean(user.banned)) return false
  return user.role === "admin"
}

export async function runImportCoordinator(opts: ImportCliOptions, dbOverride?: PrismaClient): Promise<void> {
  const dbUrl = process.env.DATABASE_URL
  if (!dbUrl && !dbOverride) {
    throw new Error("DATABASE_URL environment variable is required")
  }

  if (dbUrl) {
    verifyTargetDatabase(dbUrl, opts.targetDb)
  }

  const db = dbOverride ?? createDatabaseClient(dbUrl!)

  console.info(`[import-coordinator] Verified target database: ${opts.targetDb}`)
  console.info(`[import-coordinator] Mode: ${opts.mode}, Sources: ${opts.sources.join(", ")}`)

  // 1. Authorize actor
  const actor = await db.user.findFirst({
    where: { email: opts.actorEmail },
    select: { id: true, email: true, role: true, banned: true },
  })
  if (!actor || !isActorAdmin(actor)) {
    throw new Error(
      `FORBIDDEN_ACTOR: Actor '${opts.actorEmail}' not found or lacks prompts admin role`
    )
  }
  console.info(`[import-coordinator] Authorized actor: ${actor.email} (id: ${actor.id}, role: ${actor.role})`)

  const legacyRoot = getPromptLegacyRoot()
  const mediaRoot = getPromptMediaRoot()
  console.info(`[import-coordinator] Roots: Legacy='${legacyRoot}', Media='${mediaRoot}'`)

  // 2. Mode execution
  if (opts.mode === "dry-run") {
    console.info(`[import-coordinator] Executing server-side dry-run for sources...`)
    for (const src of opts.sources) {
      const preview = await generateAndPersistLegacyImportPreview(src, { legacyRoot })
      console.info(`[import-coordinator] Dry-run preview for ${src}:`, {
        manifestId: preview.manifestId,
        manifestSha256: preview.manifestSha256,
        sourceSnapshotHash: preview.sourceSnapshotHash,
        totalItems: preview.totalItems,
        summary: preview.summary,
      })
    }
    return
  }

  // Pilot or Full or Idempotency
  for (const src of opts.sources) {
    console.info(`\n============================================================`)
    console.info(`[import-coordinator] PROCESSING SOURCE: ${src.toUpperCase()} (${opts.mode})`)
    console.info(`============================================================`)

    let preview: LegacyImportPreviewDTO

    if (opts.manifestIds?.[src]) {
      console.info(`[import-coordinator] Loading pre-verified manifest ID for ${src}: ${opts.manifestIds[src]}`)
      const existingManifest = await loadVerifiedPersistedLegacyManifest({
        manifestId: opts.manifestIds[src],
        sourceKey: src,
        legacyRoot,
      })
      preview = {
        manifestId: existingManifest.manifestId,
        sourceKey: existingManifest.sourceKey,
        totalItems: existingManifest.totalItems,
        manifestSha256: existingManifest.manifestSha256,
        sourceSnapshotHash: existingManifest.sourceSnapshotHash,
        generatedAt: existingManifest.generatedAt,
        estimatedBytesToCopy: existingManifest.estimatedBytesToCopy,
        mediaFoundCount: existingManifest.mediaFoundCount,
        mediaMissingCount: existingManifest.mediaMissingCount,
        unreferencedMediaCount: existingManifest.unreferencedMediaCount,
        sampleUnreferencedFiles: [],
        summary: {
          totalPrompts: existingManifest.totalItems,
          estimatedBytes: 0,
          mediaGroups: { noMediaNeeded: 0, mediaMissing: 0, mediaFound: 0, orphanFiles: 0 },
          reviewBreakdown: { validItems: existingManifest.totalItems, needsReview: 0, ambiguousItems: 0, missingMediaItems: 0 },
        },
      }
    } else {
      const sampleLimit = opts.mode === "pilot" || opts.mode === "idempotency-pilot" ? opts.pilotLimit : undefined
      console.info(`[import-coordinator] Generating manifest for ${src} (sampleLimit: ${sampleLimit ?? "ALL"})...`)
      preview = await generateAndPersistLegacyImportPreview(src, {
        legacyRoot,
        sampleLimit,
      })
    }

    console.info(`[import-coordinator] Manifest ready: ${preview.manifestId} (${preview.totalItems} items)`)
    console.info(`[import-coordinator] Manifest SHA256: ${preview.manifestSha256}`)
    console.info(`[import-coordinator] Source Snapshot Hash: ${preview.sourceSnapshotHash}`)

    // Enqueue batch
    const enqueueResult = await confirmLegacyImportBatch(db, {
      sourceKey: src,
      manifestId: preview.manifestId,
      manifestSha256: preview.manifestSha256,
      sourceSnapshotHash: preview.sourceSnapshotHash,
      actorId: actor.id,
      legacyRoot,
    })

    console.info(`[import-coordinator] Enqueued batch result: status=${enqueueResult.status}, batchId=${enqueueResult.batchId}`)

    // Process via worker loop until all runs of this batch reach terminal state
    const sourceRunIds = enqueueResult.sourceRunIds
    for (const runId of sourceRunIds) {
      console.info(`[import-coordinator] Running worker singlePass for run ${runId}...`)
      let isTerminal = false
      let attempts = 0
      while (!isTerminal && attempts < 100) {
        attempts++
        const runBefore = await db.crawlSourceRun.findUnique({
          where: { id: runId },
          select: { status: true },
        })
        if (runBefore && ["succeeded", "partial", "failed", "cancelled"].includes(runBefore.status)) {
          isTerminal = true
          break
        }

        await startPromptWorker({
          db,
          singlePass: true,
          workerId: `coordinator-worker-${src}`,
          pollIntervalMs: 200,
          legacyRoot,
          mediaRoot,
          concurrency: 1,
        })

        const runAfter = await db.crawlSourceRun.findUnique({
          where: { id: runId },
          select: {
            status: true,
            errorCode: true,
            errorSummary: true,
            discoveredCount: true,
            processedCount: true,
            createdCount: true,
            updatedCount: true,
            unchangedCount: true,
            mediaReadyCount: true,
            mediaMissingCount: true,
            mediaFailedCount: true,
            needsReviewCount: true,
            errorCount: true,
          },
        })

        if (runAfter && ["succeeded", "partial", "failed", "cancelled"].includes(runAfter.status)) {
          isTerminal = true
          console.info(`[import-coordinator] Run ${runId} reached terminal status: ${runAfter.status}`)
          console.info(`[import-coordinator] Run counters:`, {
            discovered: runAfter.discoveredCount,
            processed: runAfter.processedCount,
            created: runAfter.createdCount,
            updated: runAfter.updatedCount,
            unchanged: runAfter.unchangedCount,
            mediaReady: runAfter.mediaReadyCount,
            mediaMissing: runAfter.mediaMissingCount,
            mediaFailed: runAfter.mediaFailedCount,
            needsReview: runAfter.needsReviewCount,
            errorCount: runAfter.errorCount,
          })
          if (runAfter.status === "failed") {
            throw new Error(`RUN_FAILED: Run ${runId} failed: ${runAfter.errorCode} - ${runAfter.errorSummary}`)
          }
        }
      }
    }
  }

  console.info(`\n[import-coordinator] All requested sources processed successfully!`)
}

// CLI entrypoint
if (process.argv[1] && process.argv[1].replace(/\\/g, "/").endsWith("scripts/import-prompts.ts")) {
  const options = parseCliArgs(process.argv.slice(2))
  runImportCoordinator(options)
    .catch((err) => {
      console.error("[import-coordinator] Fatal error:", err)
      process.exit(1)
    })
    .finally(() => {
      process.exit(0)
    })
}
