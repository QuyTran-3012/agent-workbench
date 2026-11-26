import { afterEach, describe, expect, it, vi } from "vitest"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import type { HostCommandRunner } from "./process"
import { applyIgnore, classifyChanges, listTrackedIgnorable } from "./ignore-check"

const tempDirs: string[] = []

function makeTempProject(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aoc-ignore-"))
  tempDirs.push(dir)
  return dir
}

function writeFile(root: string, rel: string, content: string | Buffer): void {
  const full = path.join(root, rel)
  fs.mkdirSync(path.dirname(full), { recursive: true })
  fs.writeFileSync(full, content)
}

afterEach(() => {
  while (tempDirs.length) {
    const dir = tempDirs.pop()!
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

describe("classifyChanges", () => {
  it("layer 1 matches src/generated and .env but not .env.example", async () => {
    const root = makeTempProject()
    writeFile(root, "src/generated/client.ts", "export const x = 1\n")
    writeFile(root, "app/src/generated/index.ts", "export const y = 2\n")
    writeFile(root, ".env", "SECRET=123\n")
    writeFile(root, ".env.local", "SECRET=456\n")
    writeFile(root, ".env.example", "SECRET=\n")
    writeFile(root, "src/index.ts", "export const ok = true\n")

    const result = await classifyChanges({
      projectPath: root,
      files: [
        "src/generated/client.ts",
        "app/src/generated/index.ts",
        ".env",
        ".env.local",
        ".env.example",
        "src/index.ts",
      ],
      generated: [],
    })

    expect(result.ignore).toEqual([
      { file: "src/generated/client.ts", layer: 1, pattern: "src/generated/" },
      { file: "app/src/generated/index.ts", layer: 1, pattern: "src/generated/" },
      { file: ".env", layer: 1, pattern: ".env*" },
      { file: ".env.local", layer: 1, pattern: ".env*" },
    ])
    expect(result.hold).toEqual([])
  })

  it("layer 2 detects @generated header in first lines only", async () => {
    const root = makeTempProject()
    writeFile(root, "src/gen-top.ts", "// @generated\nexport const a = 1\n")
    writeFile(root, "src/do-not-edit.ts", "/*\n * DO NOT EDIT\n */\nexport const b = 2\n")
    writeFile(root, "src/late-marker.ts", Array.from({ length: 9 }, (_, i) => `// line ${i + 1}`).join("\n") + "\n// @generated\n")

    const result = await classifyChanges({
      projectPath: root,
      files: ["src/gen-top.ts", "src/do-not-edit.ts", "src/late-marker.ts"],
      generated: [],
    })

    expect(result.ignore).toEqual([
      { file: "src/gen-top.ts", layer: 2, pattern: "src/gen-top.ts" },
      { file: "src/do-not-edit.ts", layer: 2, pattern: "src/do-not-edit.ts" },
    ])
    expect(result.hold).toEqual([])
  })

  it("catches prisma output dir with empty generated list", async () => {
    const root = makeTempProject()
    writeFile(
      root,
      "app/prisma/schema.prisma",
      [
        'generator client {',
        '  provider = "prisma-client"',
        '  output   = "../src/generated/prisma"',
        '}',
      ].join("\n")
    )
    writeFile(root, "app/src/generated/prisma/x.ts", "export const client = {}\n")

    const result = await classifyChanges({
      projectPath: root,
      files: ["app/src/generated/prisma/x.ts"],
      generated: [],
    })

    expect(result.ignore).toEqual([
      { file: "app/src/generated/prisma/x.ts", layer: 3, pattern: "app/src/generated/prisma/" },
    ])
    expect(result.hold).toEqual([])
  })

  it("holds files over 1 MB, binary files, and >50 new files in one dir", async () => {
    const root = makeTempProject()
    writeFile(root, "assets/huge.txt", Buffer.alloc(1024 * 1024 + 1, "a"))
    writeFile(root, "assets/image.bin", Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x01]))
    const bulkFiles: string[] = []
    for (let i = 0; i < 51; i++) {
      const rel = `bulk/file-${i}.txt`
      writeFile(root, rel, `item ${i}\n`)
      bulkFiles.push(rel)
    }

    const result = await classifyChanges({
      projectPath: root,
      files: ["assets/huge.txt", "assets/image.bin", ...bulkFiles],
      generated: [],
    })

    expect(result.ignore).toEqual([])
    expect(result.hold).toEqual([
      { file: "assets/huge.txt", reason: "large" },
      { file: "assets/image.bin", reason: "binary" },
      ...bulkFiles.map((file) => ({ file, reason: "bulk" as const })),
    ])
  })
})

describe("applyIgnore", () => {
  it("appends once and untracks tracked hits", async () => {
    const root = makeTempProject()
    writeFile(root, ".gitignore", "node_modules/\n")

    const calls: Array<{ binary: string; args: string[] }> = []
    const run = vi.fn(async (binary: string, args: string[]) => {
      calls.push({ binary, args })
      if (args[0] === "ls-files") {
        return {
          exitCode: 0,
          stdout: "src/generated/a.ts\0",
          stderr: "",
          durationMs: 1,
          timedOut: false,
        }
      }
      return { exitCode: 0, stdout: "", stderr: "", durationMs: 1, timedOut: false }
    }) as unknown as HostCommandRunner

    const hits = [
      { file: "src/generated/a.ts", layer: 1 as const, pattern: "src/generated/" },
      { file: "src/generated/b.ts", layer: 1 as const, pattern: "src/generated/" },
    ]

    const first = await applyIgnore({ projectPath: root, hits, run })
    const second = await applyIgnore({ projectPath: root, hits, run })

    const gitignore = fs.readFileSync(path.join(root, ".gitignore"), "utf8")
    expect(gitignore.split("\n").filter((l) => l.trim() === "src/generated/")).toHaveLength(1)
    expect(first.added).toEqual(["src/generated/"])
    expect(second.added).toEqual([])
    expect(first.untracked).toEqual(["src/generated/a.ts"])

    const rmCalls = calls.filter((c) => c.args[0] === "rm")
    expect(rmCalls.length).toBeGreaterThanOrEqual(1)
    expect(rmCalls[0].args).toEqual(["rm", "-r", "--cached", "--quiet", "--", "src/generated/a.ts"])
  })
})

describe("listTrackedIgnorable", () => {
  it("returns tracked files matching layer-1 patterns or prisma output", async () => {
    const root = makeTempProject()
    writeFile(
      root,
      "prisma/schema.prisma",
      'generator client {\n  provider = "prisma-client"\n  output = "../custom-out"\n}\n'
    )

    const run = vi.fn(async () => ({
      exitCode: 0,
      stdout: "src/index.ts\0.env\0.env.example\0custom-out/client.ts\0",
      stderr: "",
      durationMs: 1,
      timedOut: false,
    })) as unknown as HostCommandRunner

    const files = await listTrackedIgnorable(root, run)
    expect(files).toEqual([".env", "custom-out/client.ts"])
  })

  it("anchors patterns to the .gitignore that holds them", async () => {
    const root = makeTempProject()
    writeFile(root, "app/.gitignore", ".env*\n")
    writeFile(root, ".gitignore", "node_modules/\n")
    const run = vi.fn(async () => ({ exitCode: 0, stdout: "", stderr: "", durationMs: 1, timedOut: false })) as unknown as HostCommandRunner

    await applyIgnore({
      projectPath: root,
      hits: [
        { file: "app/src/generated/prisma/a.ts", layer: 3 as const, pattern: "app/src/generated/prisma/" },
        { file: "app/src/generated/x.ts", layer: 1 as const, pattern: "src/generated/" },
        { file: "tools/src/generated/y.ts", layer: 1 as const, pattern: "src/generated/" },
      ],
      run,
    })

    const appIgnore = fs.readFileSync(path.join(root, "app/.gitignore"), "utf8").split("\n")
    expect(appIgnore).toContain("src/generated/prisma/")
    expect(appIgnore).toContain("src/generated/")
    const rootIgnore = fs.readFileSync(path.join(root, ".gitignore"), "utf8").split("\n")
    expect(rootIgnore).toContain("**/src/generated/")
  })
})
