import { beforeEach, describe, expect, test, vi } from "vitest"

const fsMock = vi.hoisted(() => ({
  stat: vi.fn(),
  readFile: vi.fn(),
}))

vi.mock("node:fs/promises", () => ({
  stat: fsMock.stat,
  readFile: fsMock.readFile,
}))

import { KNOWLEDGE_GRAPH_VIEWS } from "@/lib/knowledge-graph-views"
import {
  getKnowledgeGraphAvailability,
  getKnowledgeGraphFilePath,
  hasKnowledgeGraph,
  readKnowledgeGraph,
} from "./knowledge-graph"

describe("knowledge-graph server reader", () => {
  beforeEach(() => {
    vi.resetAllMocks()
  })

  describe("registry mapping for all 12 views", () => {
    test("every registered view has a valid relative file path mapping", () => {
      expect(KNOWLEDGE_GRAPH_VIEWS).toHaveLength(12)

      for (const view of KNOWLEDGE_GRAPH_VIEWS) {
        const filePath = getKnowledgeGraphFilePath(view.id)
        expect(filePath).toBeTruthy()
        expect(filePath).toContain(view.filename)

        if (view.kind === "graphify") {
          expect(filePath).toContain("graphify-out")
        } else {
          expect(filePath).toContain("diagrams")
        }
      }
    })

    test("default view is 'graph'", async () => {
      fsMock.stat.mockResolvedValue({ isFile: () => true })
      fsMock.readFile.mockResolvedValue("<html>code graph</html>")

      const available = await hasKnowledgeGraph()
      const content = await readKnowledgeGraph()

      expect(available).toBe(true)
      expect(content).toBe("<html>code graph</html>")
      expect(fsMock.stat).toHaveBeenCalledWith(expect.stringContaining("graph.html"))
      expect(fsMock.readFile).toHaveBeenCalledWith(
        expect.stringContaining("graph.html"),
        "utf8"
      )
    })
  })

  describe("path traversal and invalid ID protection", () => {
    const malicious = [
      "../secret",
      "../../etc/passwd",
      "..\\..\\windows\\system32",
      "arch-context.html",
      "unknown-diagram-id",
      "",
    ]

    test.each(malicious)(
      "rejects view id %s without calling filesystem operations",
      async (id) => {
        expect(getKnowledgeGraphFilePath(id)).toBeNull()
        expect(await hasKnowledgeGraph(id)).toBe(false)
        expect(await readKnowledgeGraph(id)).toBeNull()

        expect(fsMock.stat).not.toHaveBeenCalled()
        expect(fsMock.readFile).not.toHaveBeenCalled()
      }
    )
  })

  describe("missing file handling (ENOENT / ENOTDIR)", () => {
    test("returns false/null when file does not exist (ENOENT)", async () => {
      const enoent = new Error("File not found") as Error & { code: string }
      enoent.code = "ENOENT"

      fsMock.stat.mockRejectedValue(enoent)
      fsMock.readFile.mockRejectedValue(enoent)

      expect(await hasKnowledgeGraph("arch-context")).toBe(false)
      expect(await readKnowledgeGraph("arch-context")).toBeNull()
    })

    test("returns false/null when path is not a directory (ENOTDIR)", async () => {
      const enotdir = new Error("Not a directory") as Error & { code: string }
      enotdir.code = "ENOTDIR"

      fsMock.stat.mockRejectedValue(enotdir)
      fsMock.readFile.mockRejectedValue(enotdir)

      expect(await hasKnowledgeGraph("erd-access")).toBe(false)
      expect(await readKnowledgeGraph("erd-access")).toBeNull()
    })
  })

  describe("real I/O error handling", () => {
    test("re-throws genuine system errors like EACCES on stat", async () => {
      const eacces = new Error("Permission denied") as Error & { code: string }
      eacces.code = "EACCES"
      fsMock.stat.mockRejectedValue(eacces)

      await expect(hasKnowledgeGraph("graph")).rejects.toThrow("Permission denied")
    })

    test("re-throws genuine system errors like EACCES on readFile", async () => {
      const eacces = new Error("Permission denied") as Error & { code: string }
      eacces.code = "EACCES"
      fsMock.readFile.mockRejectedValue(eacces)

      await expect(readKnowledgeGraph("graph")).rejects.toThrow("Permission denied")
    })
  })

  describe("getKnowledgeGraphAvailability", () => {
    test("returns a full availability map across all 12 views independently", async () => {
      // Simulate: graph missing, arch-context available, others missing
      fsMock.stat.mockImplementation(async (path: string) => {
        if (typeof path === "string" && path.includes("arch-context.html")) {
          return { isFile: () => true }
        }
        const err = new Error("Missing") as Error & { code: string }
        err.code = "ENOENT"
        throw err
      })

      const map = await getKnowledgeGraphAvailability()

      expect(Object.keys(map)).toHaveLength(12)
      expect(map["graph"]).toBe(false)
      expect(map["arch-context"]).toBe(true)
      expect(map["arch-container"]).toBe(false)
      expect(map["erd-access"]).toBe(false)
    })
  })
})
