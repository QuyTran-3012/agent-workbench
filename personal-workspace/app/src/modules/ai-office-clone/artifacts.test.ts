import { describe, it, expect, beforeEach, afterEach, vi } from "vitest"
import * as fs from "node:fs"
import * as path from "node:path"
import * as os from "node:os"
import {
  writeArtifactAtomic,
  readArtifact,
  computeSha256,
  assertSafeArtifactPath,
  recordArtifactInDb,
  ArtifactPathTraversalError,
  ArtifactHashMismatchError,
  ArtifactSizeLimitError,
} from "./artifacts"
import { type PrismaTransactionClient } from "./events"

describe("ai-office-clone artifacts module", () => {
  let tempBaseDir: string

  beforeEach(async () => {
    tempBaseDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "ai-office-artifacts-test-"))
  })

  afterEach(async () => {
    try {
      await fs.promises.rm(tempBaseDir, { recursive: true, force: true })
    } catch {
      // ignore
    }
  })

  it("writes an artifact atomically and computes sha256 correctly", async () => {
    const relativePath = "plans/PLAN-001/requirements.md"
    const content = "# Requirements Document\n\n- Feature 1\n- Feature 2"

    const result = await writeArtifactAtomic(tempBaseDir, relativePath, content)

    expect(result.sha256).toBe(computeSha256(content))
    expect(result.sizeBytes).toBe(Buffer.byteLength(content, "utf8"))
    expect(fs.existsSync(result.path)).toBe(true)

    const readRes = await readArtifact(tempBaseDir, relativePath)
    expect(readRes.content).toBe(content)
    expect(readRes.sha256).toBe(result.sha256)
  })

  it("rejects path traversal attempts with ArtifactPathTraversalError", async () => {
    const maliciousPaths = [
      "../secret.txt",
      "plans/../../etc/passwd",
      "/root/secret",
      "C:\\Windows\\System32\\calc.exe",
      "plans/PLAN-001/\0malicious.md",
      "",
    ]

    for (const badPath of maliciousPaths) {
      expect(() => assertSafeArtifactPath(tempBaseDir, badPath)).toThrowError(
        ArtifactPathTraversalError
      )

      await expect(
        writeArtifactAtomic(tempBaseDir, badPath, "content")
      ).rejects.toThrowError(ArtifactPathTraversalError)

      await expect(
        readArtifact(tempBaseDir, badPath)
      ).rejects.toThrowError(ArtifactPathTraversalError)
    }
  })

  it("throws ArtifactHashMismatchError when expected sha256 does not match", async () => {
    const relativePath = "plans/PLAN-001/plan.md"
    const content = "# Plan"
    await writeArtifactAtomic(tempBaseDir, relativePath, content)

    const wrongSha256 = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
    await expect(
      readArtifact(tempBaseDir, relativePath, wrongSha256)
    ).rejects.toThrowError(ArtifactHashMismatchError)

    const correctSha256 = computeSha256(content)
    const validRead = await readArtifact(tempBaseDir, relativePath, correctSha256)
    expect(validRead.content).toBe(content)
  })

  it("throws ArtifactSizeLimitError when content exceeds MAX_ARTIFACT_SIZE_BYTES", async () => {
    const relativePath = "plans/PLAN-001/giant.bin"
    const oversizeBuffer = Buffer.alloc(11 * 1024 * 1024) // 11MB

    await expect(
      writeArtifactAtomic(tempBaseDir, relativePath, oversizeBuffer)
    ).rejects.toThrowError(ArtifactSizeLimitError)
  })

  it("records artifact into Prisma transaction client", async () => {
    const mockTx = {
      aiOfficeCloneArtifact: {
        create: vi.fn().mockResolvedValue({
          id: "art-123",
          path: "/tmp/plans/PLAN-001/plan.md",
          type: "plan.markdown",
          sha256: "abc123",
          planId: "plan-1",
          taskId: null,
          producedByRunId: "run-1",
          version: 1,
        }),
      },
    }

    const res = await recordArtifactInDb(mockTx as unknown as PrismaTransactionClient, {
      path: "/tmp/plans/PLAN-001/plan.md",
      type: "plan.markdown",
      sha256: "abc123",
      planId: "plan-1",
      producedByRunId: "run-1",
    })

    expect(mockTx.aiOfficeCloneArtifact.create).toHaveBeenCalledWith({
      data: {
        path: "/tmp/plans/PLAN-001/plan.md",
        type: "plan.markdown",
        sha256: "abc123",
        planId: "plan-1",
        taskId: null,
        producedByRunId: "run-1",
        version: 1,
      },
    })
    expect(res.id).toBe("art-123")
  })
})
