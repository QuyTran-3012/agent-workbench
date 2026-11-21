import { config } from "dotenv"

config({ path: ".env", quiet: true })

// Never fall back to the application's real database during a test run.
process.env.DATABASE_URL =
  process.env.DATABASE_URL_TEST ??
  "postgresql://test:test@127.0.0.1:1/personal_workspace_test"
process.env.BETTER_AUTH_URL ??= "http://localhost:3010"

if (typeof globalThis.ResizeObserver === "undefined") {
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
}

if (typeof globalThis.DOMMatrixReadOnly === "undefined") {
  globalThis.DOMMatrixReadOnly = class DOMMatrixReadOnly {
    m11 = 1
    m12 = 0
    m13 = 0
    m14 = 0
    m21 = 0
    m22 = 1
    m23 = 0
    m24 = 0
    m31 = 0
    m32 = 0
    m33 = 1
    m34 = 0
    m41 = 0
    m42 = 0
    m43 = 0
    m44 = 1
    a = 1
    b = 0
    c = 0
    d = 1
    e = 0
    f = 0
    is2D = true
    isIdentity = true
    transformPoint() {
      return { x: 0, y: 0, z: 0, w: 1 }
    }
    inverse() {
      return this
    }
    multiply() {
      return this
    }
    scale() {
      return this
    }
    translate() {
      return this
    }
  } as unknown as typeof DOMMatrixReadOnly
}

