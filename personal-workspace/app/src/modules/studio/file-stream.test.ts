import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { afterAll, describe, expect, it } from "vitest"

import { fileBody } from "./file-stream"

const dir = mkdtempSync(path.join(tmpdir(), "file-stream-"))
const file = path.join(dir, "big.bin")
writeFileSync(file, Buffer.alloc(8 * 1024 * 1024, 7))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

async function readAll(body: ReadableStream<Uint8Array>): Promise<number> {
  let n = 0
  const reader = body.getReader()
  for (;;) {
    const { done, value } = await reader.read()
    if (done) return n
    n += value.length
  }
}

describe("fileBody", () => {
  it("streams the whole file and a byte range", async () => {
    const ctl = new AbortController()
    expect(await readAll(fileBody(file, ctl.signal))).toBe(8 * 1024 * 1024)
    expect(await readAll(fileBody(file, ctl.signal, { start: 10, end: 109 }))).toBe(100)
  })

  it("survives cancel and abort mid-stream without throwing", async () => {
    const errors: unknown[] = []
    const onErr = (e: unknown) => errors.push(e)
    process.on("uncaughtException", onErr)
    for (let i = 0; i < 20; i++) {
      const ctl = new AbortController()
      const reader = fileBody(file, ctl.signal).getReader()
      await reader.read()
      if (i % 2) ctl.abort()
      else await reader.cancel()
    }
    await new Promise((r) => setTimeout(r, 100))
    process.off("uncaughtException", onErr)
    expect(errors).toEqual([])
  })
})
