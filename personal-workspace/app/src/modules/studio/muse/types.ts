export type MuseErrorCode = "DELIVERY_NOT_CONFIRMED" | "SESSION_EXPIRED" | "NOT_SENT"

export class MuseError extends Error {
  readonly code: MuseErrorCode

  constructor(code: MuseErrorCode, message?: string) {
    super(message ?? code)
    this.name = "MuseError"
    this.code = code
  }
}

export type GenerateResult =
  | { kind: "video"; bytes: Buffer; width: number; height: number; genMs: number }
  | { kind: "no_video" }

export interface MuseSession {
  newChat(opts?: {
    deleteName?: string
    reuseName?: string
  }): Promise<{ reused: boolean } | void>
  reload(): Promise<{ freshChat: boolean }>
  generate(input: {
    prompt: string
    images: string[]
    delayMs: [number, number]
    timeoutMs: number
    chatName?: string
    onLog?: (msg: string) => Promise<void> | void
  }): Promise<GenerateResult>
  close(): Promise<void>
}

export interface MuseBrowser {
  open(profileDir: string, opts: { hidden: boolean }): Promise<MuseSession>
  login(
    profileDir: string,
    opts: {
      maxMs: number
      pollMs?: number
      shouldStop?: () => Promise<boolean> | boolean
    }
  ): Promise<void>
  check(profileDir: string, opts?: { hidden?: boolean }): Promise<"ok" | "expired">
}
