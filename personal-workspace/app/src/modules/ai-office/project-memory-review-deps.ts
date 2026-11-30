import "server-only";
import fsp from "node:fs/promises";
import { prisma } from "@/server/db";
import { DEFAULT_ARTIFACTS_ROOT, assertSafeArtifactPath, assertNoSymlinks } from "./artifacts";
import { recordEvent } from "./events";
import { loadProjectMemory, nodeMemoryFs } from "./project-memory";
import type { ReviewDeps } from "./project-memory-review";

export function createReviewDeps(baseDir: string = DEFAULT_ARTIFACTS_ROOT): ReviewDeps {
  return {
    baseDir,
    now: () => new Date(),
    resolveProject: async (projectId) => {
      const p = await prisma.aiOfficeProject.findUnique({
        where: { id: projectId },
        select: { id: true, key: true, repoRoot: true },
      });
      return p ?? null;
    },
    loadMemory: (project) =>
      loadProjectMemory({ project, sourceCommit: "working-tree", fs: nodeMemoryFs }),
    emitEvent: async (projectId, type, payload) => {
      await prisma.$transaction((tx) => recordEvent(tx, { projectId, type, payload }));
    },
    hasEvent: async (projectId, type, idempotencyKey) => {
      const found = await prisma.aiOfficeEvent.findFirst({
        where: { projectId, type, payload: { path: ["idempotencyKey"], equals: idempotencyKey } },
        select: { id: true },
      });
      return found !== null;
    },
    fs: {
      async readFile(root, rel) {
        const target = assertSafeArtifactPath(root, rel);
        await assertNoSymlinks(target, root);
        try {
          return await fsp.readFile(target, "utf8");
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
          throw error;
        }
      },
      async list(root, rel) {
        const target = assertSafeArtifactPath(root, rel);
        await assertNoSymlinks(target, root);
        try {
          return await fsp.readdir(target);
        } catch (error) {
          if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
          throw error;
        }
      },
    },
  };
}
