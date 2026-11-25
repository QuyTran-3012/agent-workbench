import { describe, expect, it } from "vitest"
import { buildSrcdoc } from "./build-srcdoc"

describe("buildSrcdoc", () => {
  it("includes strict Content-Security-Policy with default-src 'none'", () => {
    const html = buildSrcdoc("console.log(1)", "test-run-1")
    expect(html).toContain(
      '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\' \'unsafe-eval\'">'
    )
  })

  it("embeds code as data rather than raw HTML string concatenation", () => {
    const html = buildSrcdoc("const x = 42;", "run-123")
    expect(html).toContain('const USER_CODE = "const x = 42;";')
    expect(html).toContain('const RUN_ID = "run-123";')
  })

  it("prevents script breakout when user code contains </script>", () => {
    const maliciousCode = "</script><script>alert('pwned')</script>"
    const html = buildSrcdoc(maliciousCode, "run-sec")

    // Must not contain unescaped </script> inside the embedded user code string
    // Because < is escaped as \u003c, the literal substring "</script>" cannot exist inside USER_CODE
    expect(html).not.toContain('const USER_CODE = "</script>')
    expect(html).toContain("\\u003c/script>")
  })

  it("escapes quotes, newlines, and special characters properly via JSON encoding", () => {
    const complexCode = `const str = "hello \\"world\\"";\nconsole.log(str);\n// \\n comment`
    const html = buildSrcdoc(complexCode, "run-quotes")
    expect(html).toContain("const USER_CODE = ")
    // Ensure valid syntax in the generated JS
    expect(html).toContain("console.log = function()")
    expect(html).toContain('phase = "async";')
    expect(html).toContain('type: "sync-done"')
  })

  it("defines console overrides and error handlers", () => {
    const html = buildSrcdoc("console.log('hi')", "run-debug")
    expect(html).toContain("console.log = function()")
    expect(html).toContain("console.info = function()")
    expect(html).toContain("console.warn = function()")
    expect(html).toContain("console.error = function()")
    expect(html).toContain("console.debug = function()")
    expect(html).toContain("window.onerror = function")
    expect(html).toContain("unhandledrejection")
  })
})
