import fs from "node:fs"
import fsp from "node:fs/promises"
import path from "node:path"
import { normalizeRepoPath } from "./rework-classify"

const SOURCE_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"])
const PROBE_EXTENSIONS = [
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  ".mts",
  ".cts",
  ".json",
  ".css",
  ".scss",
]
const INDEX_EXTENSIONS = [".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".mts", ".cts", ".json"]
const ESM_TS_FALLBACKS: Record<string, string[]> = {
  ".js": [".ts", ".tsx"],
  ".jsx": [".tsx", ".ts"],
  ".mjs": [".mts"],
  ".cjs": [".cts"],
}
const SKIP_DIRS = new Set([
  "node_modules",
  ".git",
  ".next",
  "dist",
  "build",
  "out",
  ".turbo",
  ".cache",
  "coverage",
  "generated",
])

export const DEFAULT_MAX_IMPORT_SCAN_FILES = 5000

interface TsconfigPaths {
  baseDir: string
  baseUrl?: string
  paths: Array<{ prefix: string; suffix: string; hasWildcard: boolean; targets: string[] }>
}

function isUiEntryFile(filePath: string): boolean {
  const lower = filePath.toLowerCase()
  return lower.endsWith(".tsx") || lower.endsWith(".jsx")
}

function shouldSkipDir(name: string): boolean {
  return SKIP_DIRS.has(name) || name.startsWith(".next-")
}

/** Strip JSONC line/block comments while leaving string literals (e.g. `"./src/*"`) intact. */
function stripJsonCommentsAndTrailingCommas(raw: string): string {
  const withoutComments = raw.replace(
    /"(?:\\.|[^"\\])*"|\/\/[^\r\n]*|\/\*[\s\S]*?\*\//g,
    (m) => (m.startsWith('"') ? m : "")
  )
  return withoutComments.replace(/"(?:\\.|[^"\\])*"|,\s*([}\]])/g, (m, closing: string | undefined) =>
    m.startsWith('"') ? m : closing ?? ""
  )
}

function isExistingFile(filePath: string): boolean {
  try {
    return fs.statSync(filePath).isFile()
  } catch {
    return false
  }
}

function probeResolvedPath(candidateBase: string): string | null {
  if (isExistingFile(candidateBase)) return path.resolve(candidateBase)

  for (const ext of PROBE_EXTENSIONS) {
    if (isExistingFile(candidateBase + ext)) return path.resolve(candidateBase + ext)
  }

  const currentExt = path.extname(candidateBase).toLowerCase()
  const fallbacks = ESM_TS_FALLBACKS[currentExt]
  if (fallbacks) {
    const stem = candidateBase.slice(0, -currentExt.length)
    for (const ext of fallbacks) {
      if (isExistingFile(stem + ext)) return path.resolve(stem + ext)
    }
  }

  for (const ext of INDEX_EXTENSIONS) {
    const idx = path.join(candidateBase, `index${ext}`)
    if (isExistingFile(idx)) return path.resolve(idx)
  }

  return null
}

/** Parse static and dynamic JS/TS import/export/require specifiers, ignoring comments. */
export function extractImportSpecifiers(code: string): string[] {
  const withoutComments = code.replace(
    /"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\/\/[^\r\n]*|\/\*[\s\S]*?\*\//g,
    (m) => (m.startsWith("/") ? " " : m)
  )

  const specifiers: string[] = []
  const patterns = [
    /\b(?:import|export)\s+(?:type\s+)?[^;"'`=()]+\s+from\s+["']([^"']+)["']/g,
    /\bimport\s+["']([^"']+)["']/g,
    /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g,
    /\brequire\s*\(\s*["']([^"']+)["']\s*\)/g,
  ]

  for (const re of patterns) {
    for (const m of withoutComments.matchAll(re)) {
      if (m[1]) specifiers.push(m[1])
    }
  }
  return specifiers
}

function parseTsconfigAtDir(dir: string): TsconfigPaths | null {
  const filePath = path.join(dir, "tsconfig.json")
  if (!isExistingFile(filePath)) return null
  try {
    const raw = fs.readFileSync(filePath, "utf8")
    const parsed = JSON.parse(stripJsonCommentsAndTrailingCommas(raw)) as {
      compilerOptions?: {
        baseUrl?: string
        paths?: Record<string, string[]>
      }
    }
    const baseUrl = parsed.compilerOptions?.baseUrl
    const baseDir = baseUrl ? path.resolve(dir, baseUrl) : path.resolve(dir)
    const rawPaths = parsed.compilerOptions?.paths ?? {}
    const paths: TsconfigPaths["paths"] = []
    for (const [pattern, targets] of Object.entries(rawPaths)) {
      if (!Array.isArray(targets)) continue
      const starIdx = pattern.indexOf("*")
      if (starIdx >= 0) {
        paths.push({
          prefix: pattern.slice(0, starIdx),
          suffix: pattern.slice(starIdx + 1),
          hasWildcard: true,
          targets: targets.filter((t): t is string => typeof t === "string"),
        })
      } else {
        paths.push({
          prefix: pattern,
          suffix: "",
          hasWildcard: false,
          targets: targets.filter((t): t is string => typeof t === "string"),
        })
      }
    }
    return { baseDir, baseUrl, paths }
  } catch {
    return null
  }
}

type ResolveOutcome =
  | { kind: "resolved"; target: string }
  | { kind: "package" }
  | { kind: "unresolved" }

function isRelativeSpecifier(specifier: string): boolean {
  return (
    specifier === "." ||
    specifier === ".." ||
    specifier.startsWith("./") ||
    specifier.startsWith("../")
  )
}

export interface ImportScanResult {
  uiImporters: (filePath: string) => boolean | "unknown"
  fileCount: number
  unknownReason?: string
}

/**
 * Scan source files in `projectRoot` and build a reverse import graph to answer whether any
 * `.tsx`/`.jsx` file reaches a given file directly or transitively.
 */
export async function scanUiImporters(
  projectRoot: string,
  opts: { maxFiles?: number; baseDir?: string } = {}
): Promise<ImportScanResult> {
  const maxFiles = opts.maxFiles ?? DEFAULT_MAX_IMPORT_SCAN_FILES
  const resolvedRoot = path.resolve(projectRoot)
  const baseDir = path.resolve(opts.baseDir ?? resolvedRoot)

  const files: string[] = []
  let exceededCap = false

  async function walk(dir: string): Promise<void> {
    if (exceededCap) return
    const entries = await fsp.readdir(dir, { withFileTypes: true })
    for (const entry of entries) {
      if (exceededCap) return
      if (entry.isSymbolicLink()) continue
      if (entry.isDirectory()) {
        if (!shouldSkipDir(entry.name)) {
          await walk(path.join(dir, entry.name))
        }
        continue
      }
      if (!entry.isFile()) continue
      const ext = path.extname(entry.name).toLowerCase()
      if (!SOURCE_EXTENSIONS.has(ext)) continue
      files.push(path.resolve(dir, entry.name))
      if (files.length > maxFiles) {
        exceededCap = true
        return
      }
    }
  }

  try {
    await walk(resolvedRoot)
  } catch (err) {
    return {
      uiImporters: () => "unknown",
      fileCount: files.length,
      unknownReason: `walk_failed: ${err instanceof Error ? err.message : String(err)}`,
    }
  }

  if (exceededCap) {
    return {
      uiImporters: () => "unknown",
      fileCount: files.length,
      unknownReason: `file_cap_exceeded: >${maxFiles}`,
    }
  }

  const tsconfigCache = new Map<string, TsconfigPaths | null>()
  const findNearestTsconfig = (fromDir: string): TsconfigPaths | null => {
    let cur = path.resolve(fromDir)
    while (true) {
      if (!tsconfigCache.has(cur)) {
        tsconfigCache.set(cur, parseTsconfigAtDir(cur))
      }
      const found = tsconfigCache.get(cur)
      if (found) return found
      if (cur === resolvedRoot) break
      const parent = path.dirname(cur)
      if (parent === cur || !parent.startsWith(resolvedRoot)) break
      cur = parent
    }
    return null
  }

  const resolveSpecifier = (fromFile: string, specifier: string): ResolveOutcome => {
    if (isRelativeSpecifier(specifier)) {
      const target = probeResolvedPath(path.resolve(path.dirname(fromFile), specifier))
      return target ? { kind: "resolved", target } : { kind: "unresolved" }
    }

    const tsconfig = findNearestTsconfig(path.dirname(fromFile))
    if (tsconfig) {
      for (const rule of tsconfig.paths) {
        if (rule.hasWildcard) {
          if (
            specifier.startsWith(rule.prefix) &&
            specifier.endsWith(rule.suffix) &&
            specifier.length >= rule.prefix.length + rule.suffix.length
          ) {
            const star = specifier.slice(rule.prefix.length, specifier.length - rule.suffix.length)
            for (const t of rule.targets) {
              const target = probeResolvedPath(path.resolve(tsconfig.baseDir, t.replace("*", star)))
              if (target) return { kind: "resolved", target }
            }
            return { kind: "unresolved" }
          }
        } else if (specifier === rule.prefix) {
          for (const t of rule.targets) {
            const target = probeResolvedPath(path.resolve(tsconfig.baseDir, t))
            if (target) return { kind: "resolved", target }
          }
          return { kind: "unresolved" }
        }
      }

      if (tsconfig.baseUrl) {
        const target = probeResolvedPath(path.resolve(tsconfig.baseDir, specifier))
        if (target) return { kind: "resolved", target }
      }
    }

    // Common non-package path prefixes that indicate a missing alias or absolute path.
    if (specifier.startsWith("/") || specifier.startsWith("@/") || specifier.startsWith("~/")) {
      return { kind: "unresolved" }
    }

    return { kind: "package" }
  }

  const fileSet = new Set(files)
  const forwardGraph = new Map<string, string[]>()
  let unresolvedUiImport: string | undefined

  for (const file of files) {
    let content: string
    try {
      content = await fsp.readFile(file, "utf8")
    } catch (err) {
      return {
        uiImporters: () => "unknown",
        fileCount: files.length,
        unknownReason: `read_failed: ${err instanceof Error ? err.message : String(err)}`,
      }
    }
    const isUi = isUiEntryFile(file)
    const deps: string[] = []
    for (const specifier of extractImportSpecifiers(content)) {
      const outcome = resolveSpecifier(file, specifier)
      if (outcome.kind === "resolved") {
        if (fileSet.has(outcome.target)) {
          deps.push(outcome.target)
        }
      } else if (outcome.kind === "unresolved" && isUi) {
        unresolvedUiImport = unresolvedUiImport ?? `${file} -> ${specifier}`
      }
    }
    forwardGraph.set(file, deps)
  }

  // BFS forward from every .tsx/.jsx file to collect every reachable source file.
  const uiReachable = new Set<string>()
  const queue: string[] = []
  for (const file of files) {
    if (isUiEntryFile(file)) {
      uiReachable.add(file)
      queue.push(file)
    }
  }
  while (queue.length > 0) {
    const current = queue.shift()!
    for (const dep of forwardGraph.get(current) ?? []) {
      if (!uiReachable.has(dep)) {
        uiReachable.add(dep)
        queue.push(dep)
      }
    }
  }

  const uiImporters = (filePath: string): boolean | "unknown" => {
    const normalized = normalizeRepoPath(filePath)
    const abs = path.resolve(baseDir, normalized)
    if (uiReachable.has(abs)) return true
    if (unresolvedUiImport) return "unknown"
    const relToRoot = path.relative(resolvedRoot, abs)
    if (relToRoot.startsWith("..") || path.isAbsolute(relToRoot)) return "unknown"
    return false
  }

  return {
    uiImporters,
    fileCount: files.length,
    ...(unresolvedUiImport ? { unknownReason: `unresolved_ui_import: ${unresolvedUiImport}` } : {}),
  }
}
