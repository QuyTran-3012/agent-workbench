import { describe, expect, it } from "vitest"
import { runExec } from "./exec"

describe("runExec", () => {
  it("resolves ok true and stdout on successful command", async () => {
    const res = await runExec(
      { file: process.execPath, args: ["-e", "process.stdout.write('hi')"] },
      { cwd: process.cwd(), env: {}, timeoutMs: 5000 }
    )
    expect(res.ok).toBe(true)
    expect(res.code).toBe(0)
    expect(res.stdout).toBe("hi")
    expect(res.timedOut).toBe(false)
  })

  it("resolves ok false with code on non-zero exit", async () => {
    const res = await runExec(
      { file: process.execPath, args: ["-e", "process.exit(42)"] },
      { cwd: process.cwd(), env: {}, timeoutMs: 5000 }
    )
    expect(res.ok).toBe(false)
    expect(res.code).toBe(42)
    expect(res.timedOut).toBe(false)
  })

  it("resolves timedOut true on timeout", async () => {
    const res = await runExec(
      { file: process.execPath, args: ["-e", "setTimeout(() => {}, 2000)"] },
      { cwd: process.cwd(), env: {}, timeoutMs: 50 }
    )
    expect(res.ok).toBe(false)
    expect(res.timedOut).toBe(true)
  })
})
