import { describe, expect, test, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`)
  }),
}))

vi.mock("next/navigation", () => ({
  redirect: mocks.redirect,
}))

import AiOfficeSettingsPage from "./page"

describe("AiOfficeSettingsPage", () => {
  test("redirects /ai-office/settings to /ai-office/settings/projects", () => {
    expect(() => AiOfficeSettingsPage()).toThrow("NEXT_REDIRECT:/ai-office/settings/projects")
    expect(mocks.redirect).toHaveBeenCalledWith("/ai-office/settings/projects")
  })
})
