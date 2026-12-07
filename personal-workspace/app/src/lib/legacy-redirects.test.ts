import { describe, expect, it } from "vitest"

import { legacyRedirects } from "./legacy-redirects"

describe("legacyRedirects", () => {
  it("contains exactly 3 redirects", () => {
    expect(legacyRedirects).toHaveLength(3)
  })

  it("maps /ai-office/runtime to /operations/services without permanent redirect", () => {
    const entry = legacyRedirects.find((r) => r.source === "/ai-office/runtime")
    expect(entry).toEqual({
      source: "/ai-office/runtime",
      destination: "/operations/services",
      permanent: false,
    })
  })

  it("maps /ai-office/jobs to /operations/jobs without permanent redirect", () => {
    const entry = legacyRedirects.find((r) => r.source === "/ai-office/jobs")
    expect(entry).toEqual({
      source: "/ai-office/jobs",
      destination: "/operations/jobs",
      permanent: false,
    })
  })

  it("maps /ai-office/batches to /resources/crawling-data/batches without permanent redirect", () => {
    const entry = legacyRedirects.find((r) => r.source === "/ai-office/batches")
    expect(entry).toEqual({
      source: "/ai-office/batches",
      destination: "/resources/crawling-data/batches",
      permanent: false,
    })
  })

  it("ensures none of the redirects are permanent", () => {
    for (const r of legacyRedirects) {
      expect(r.permanent).toBe(false)
    }
  })
})
