import { createHash, randomUUID } from "node:crypto"
import dns from "node:dns"
import fs from "node:fs"
import type { IncomingMessage } from "node:http"
import https from "node:https"
import net from "node:net"
import path from "node:path"

import {
  isAllowedMediaUrl,
  redactLogMessage,
  redactUrl,
  type PromptSourceKey,
} from "../contracts"
import {
  isHtmlOrTextErrorPayload,
  MediaStorageError,
  MediaStorageErrorCode,
  resolveStagingMediaFilePath,
  verifyFileMimeAndChecksum,
  type MediaDecoderMode,
} from "./storage"

export const MediaDownloadErrorCode = {
  SSRF_BLOCKED: "SSRF_BLOCKED",
  UNALLOWED_MEDIA_HOST: "UNALLOWED_MEDIA_HOST",
  TOO_MANY_REDIRECTS: "TOO_MANY_REDIRECTS",
  MEDIA_TOO_LARGE: "MEDIA_TOO_LARGE",
  DOWNLOAD_TIMEOUT: "DOWNLOAD_TIMEOUT",
  DOWNLOAD_CANCELLED: "DOWNLOAD_CANCELLED",
  HTTP_ERROR: "HTTP_ERROR",
  CORRUPT_OR_UNSUPPORTED_MEDIA: "CORRUPT_OR_UNSUPPORTED_MEDIA",
} as const

export type MediaDownloadErrorCode =
  (typeof MediaDownloadErrorCode)[keyof typeof MediaDownloadErrorCode]

export class MediaDownloadError extends Error {
  readonly code: MediaDownloadErrorCode
  readonly statusCode?: number

  constructor(
    code: MediaDownloadErrorCode,
    message?: string,
    statusCode?: number
  ) {
    super(redactLogMessage(message || code))
    this.name = "MediaDownloadError"
    this.code = code
    this.statusCode = statusCode
    Object.setPrototypeOf(this, new.target.prototype)
  }
}

const DEFAULT_MAX_BYTES = 256 * 1024 * 1024
const DEFAULT_TIMEOUT_MS = 30_000
const DEFAULT_MAX_REDIRECTS = 3

function parseIpv4Octets(ip: string): [number, number, number, number] | null {
  if (!net.isIPv4(ip)) return null
  const parts = ip.split(".")
  if (parts.length !== 4) return null
  const nums: number[] = []
  for (const part of parts) {
    if (!/^\d+$/.test(part)) return null
    const val = Number(part)
    if (!Number.isInteger(val) || val < 0 || val > 255) return null
    nums.push(val)
  }
  return [nums[0]!, nums[1]!, nums[2]!, nums[3]!]
}

function isPrivateOrSpecialIpv4(
  octets: [number, number, number, number]
): boolean {
  const [a, b, c] = octets
  // 0.0.0.0/8 (unspecified / "this" network)
  if (a === 0) return true
  // 10.0.0.0/8 (RFC 1918)
  if (a === 10) return true
  // 100.64.0.0/10 (CGNAT RFC 6598)
  if (a === 100 && b >= 64 && b <= 127) return true
  // 127.0.0.0/8 (loopback)
  if (a === 127) return true
  // 169.254.0.0/16 (link-local / cloud metadata)
  if (a === 169 && b === 254) return true
  // 172.16.0.0/12 (RFC 1918)
  if (a === 172 && b >= 16 && b <= 31) return true
  // 192.0.0.0/24 (IETF protocol assignments)
  if (a === 192 && b === 0 && c === 0) return true
  // 192.0.2.0/24 (TEST-NET-1)
  if (a === 192 && b === 0 && c === 2) return true
  // 192.88.99.0/24 (6to4 relay anycast)
  if (a === 192 && b === 88 && c === 99) return true
  // 192.168.0.0/16 (RFC 1918)
  if (a === 192 && b === 168) return true
  // 198.18.0.0/15 (benchmarking RFC 2544)
  if (a === 198 && (b === 18 || b === 19)) return true
  // 198.51.100.0/24 (TEST-NET-2)
  if (a === 198 && b === 51 && c === 100) return true
  // 203.0.113.0/24 (TEST-NET-3)
  if (a === 203 && b === 0 && c === 113) return true
  // 224.0.0.0/4 (multicast) and 240.0.0.0/4 (reserved + broadcast)
  if (a >= 224) return true
  return false
}

function parseHextetGroup(
  side: string,
  allowTrailingIpv4: boolean
): number[] | null {
  if (side === "") return []
  const parts = side.split(":")
  const out: number[] = []
  for (let i = 0; i < parts.length; i += 1) {
    const part = parts[i]!
    if (!part) return null
    if (part.includes(".")) {
      if (!allowTrailingIpv4 || i !== parts.length - 1) return null
      const octets = parseIpv4Octets(part)
      if (!octets) return null
      out.push((octets[0] << 8) | octets[1])
      out.push((octets[2] << 8) | octets[3])
    } else {
      if (!/^[0-9a-fA-F]{1,4}$/.test(part)) return null
      out.push(Number.parseInt(part, 16))
    }
  }
  return out
}

function parseIpv6Hextets(ip: string): number[] | null {
  if (!net.isIPv6(ip)) return null
  const dblIdx = ip.indexOf("::")
  if (dblIdx >= 0) {
    if (ip.indexOf("::", dblIdx + 2) >= 0) return null
    const leftRaw = ip.slice(0, dblIdx)
    const rightRaw = ip.slice(dblIdx + 2)
    const left = parseHextetGroup(leftRaw, rightRaw === "")
    const right = parseHextetGroup(rightRaw, true)
    if (!left || !right) return null
    const missing = 8 - (left.length + right.length)
    if (missing < 1) return null
    return [...left, ...new Array<number>(missing).fill(0), ...right]
  }
  const full = parseHextetGroup(ip, true)
  if (!full || full.length !== 8) return null
  return full
}

function hextetsToIpv4Octets(
  hHigh: number,
  hLow: number
): [number, number, number, number] {
  return [(hHigh >> 8) & 0xff, hHigh & 0xff, (hLow >> 8) & 0xff, hLow & 0xff]
}

/**
 * Returns true if the given IP literal is private, loopback, link-local,
 * unspecified, CGNAT, multicast, reserved, benchmarking, documentation,
 * IPv4-mapped private IPv6, or unparseable (fail-closed).
 */
export function isPrivateOrSpecialIp(ipStr: string): boolean {
  if (!ipStr || typeof ipStr !== "string") return true
  let clean = ipStr.trim()
  if (!clean) return true
  if (clean.startsWith("[") && clean.endsWith("]")) {
    clean = clean.slice(1, -1)
  }
  // Any IPv6 address carrying a zone index (e.g. fe80::1%eth0) is non-global
  if (clean.includes("%")) return true

  const ipv4 = parseIpv4Octets(clean)
  if (ipv4) {
    return isPrivateOrSpecialIpv4(ipv4)
  }

  const h = parseIpv6Hextets(clean)
  if (!h) {
    // Fail-closed on unparseable IP strings
    return true
  }

  const isZeroPrefix5 =
    h[0] === 0 && h[1] === 0 && h[2] === 0 && h[3] === 0 && h[4] === 0

  // Unspecified :: and loopback ::1
  if (isZeroPrefix5 && h[5] === 0 && h[6] === 0 && (h[7] === 0 || h[7] === 1)) {
    return true
  }

  // IPv4-mapped IPv6 ::ffff:0:0/96
  if (isZeroPrefix5 && h[5] === 0xffff) {
    return isPrivateOrSpecialIpv4(hextetsToIpv4Octets(h[6]!, h[7]!))
  }

  // IPv4-compatible IPv6 ::/96
  if (isZeroPrefix5 && h[5] === 0) {
    return true
  }

  // IPv4-translated ::ffff:0:0:0/96
  if (
    h[0] === 0 &&
    h[1] === 0 &&
    h[2] === 0 &&
    h[3] === 0 &&
    h[4] === 0xffff &&
    h[5] === 0
  ) {
    return isPrivateOrSpecialIpv4(hextetsToIpv4Octets(h[6]!, h[7]!))
  }

  // NAT64 well-known 64:ff9b::/96 and local-use 64:ff9b:1::/48
  if (h[0] === 0x0064 && h[1] === 0xff9b) {
    if (h[2] === 0 && h[3] === 0 && h[4] === 0 && h[5] === 0) {
      return isPrivateOrSpecialIpv4(hextetsToIpv4Octets(h[6]!, h[7]!))
    }
    if (h[2] === 0x0001) {
      return true
    }
  }

  // Discard-only 0100::/64
  if (h[0] === 0x0100 && h[1] === 0 && h[2] === 0 && h[3] === 0) {
    return true
  }

  // Teredo 2001::/32, Benchmarking 2001:2::/48, ORCHID 2001:10::/28 & 2001:20::/28, Docs 2001:db8::/32
  if (h[0] === 0x2001) {
    if (h[1] === 0) return true
    if (h[1] === 0x0002 && h[2] === 0) return true
    if (h[1] === 0x0db8) return true
    if ((h[1]! & 0xfff0) === 0x0010 || (h[1]! & 0xfff0) === 0x0020) return true
  }

  // 6to4 2002::/16 (can embed arbitrary IPv4 in h1..h2)
  if (h[0] === 0x2002) {
    return true
  }

  // ULA fc00::/7
  if ((h[0]! & 0xfe00) === 0xfc00) return true
  // Link-local fe80::/10
  if ((h[0]! & 0xffc0) === 0xfe80) return true
  // Deprecated site-local fec0::/10
  if ((h[0]! & 0xffc0) === 0xfec0) return true
  // Multicast ff00::/8
  if ((h[0]! & 0xff00) === 0xff00) return true

  return false
}

export interface VerifyRemoteMediaUrlOptions {
  sourceKey: PromptSourceKey
  isRedirect?: boolean
  resolveIps?: (hostname: string) => Promise<string[]>
}

export interface VerifiedRemoteMediaUrl {
  url: URL
  hostname: string
  resolvedIps: string[]
}

/**
 * Validates that a remote media URL uses HTTPS without credentials, is not a direct IP literal,
 * belongs to the source's allowlisted CDN hosts, and resolves exclusively to global public IPs.
 */
export async function verifyRemoteMediaUrl(
  rawUrl: string,
  options: VerifyRemoteMediaUrlOptions
): Promise<VerifiedRemoteMediaUrl> {
  if (!rawUrl || typeof rawUrl !== "string") {
    throw new MediaDownloadError(
      MediaDownloadErrorCode.SSRF_BLOCKED,
      "Empty or invalid remote URL"
    )
  }

  let parsed: URL
  try {
    parsed = new URL(rawUrl)
  } catch {
    throw new MediaDownloadError(
      MediaDownloadErrorCode.SSRF_BLOCKED,
      `Malformed remote URL: ${redactUrl(rawUrl)}`
    )
  }

  const label = options.isRedirect ? "redirect URL" : "URL"

  if (parsed.protocol !== "https:") {
    throw new MediaDownloadError(
      MediaDownloadErrorCode.SSRF_BLOCKED,
      `Disallowed ${label} scheme '${parsed.protocol}' (only https is allowed)`
    )
  }

  if (parsed.username !== "" || parsed.password !== "") {
    throw new MediaDownloadError(
      MediaDownloadErrorCode.SSRF_BLOCKED,
      `Credentials in ${label} are prohibited: ${redactUrl(rawUrl)}`
    )
  }

  const rawHost = parsed.hostname.toLowerCase()
  const bareHost =
    rawHost.startsWith("[") && rawHost.endsWith("]")
      ? rawHost.slice(1, -1)
      : rawHost

  if (!bareHost) {
    throw new MediaDownloadError(
      MediaDownloadErrorCode.SSRF_BLOCKED,
      `Missing hostname in ${label}`
    )
  }

  if (net.isIP(bareHost) !== 0) {
    throw new MediaDownloadError(
      MediaDownloadErrorCode.SSRF_BLOCKED,
      `Direct IP literal is blocked in ${label}: ${bareHost}`
    )
  }

  if (!isAllowedMediaUrl(options.sourceKey, rawUrl)) {
    throw new MediaDownloadError(
      MediaDownloadErrorCode.UNALLOWED_MEDIA_HOST,
      `Host '${bareHost}' is not in ALLOWED_MEDIA_HOSTS for source '${options.sourceKey}'`
    )
  }

  let resolvedIps: string[]
  if (options.resolveIps) {
    try {
      resolvedIps = await options.resolveIps(bareHost)
    } catch (err) {
      throw new MediaDownloadError(
        MediaDownloadErrorCode.SSRF_BLOCKED,
        `DNS resolution failed for '${bareHost}': ${err instanceof Error ? err.message : String(err)}`
      )
    }
  } else {
    try {
      const records = await dns.promises.lookup(bareHost, { all: true })
      resolvedIps = records.map((r) => r.address)
    } catch (err) {
      throw new MediaDownloadError(
        MediaDownloadErrorCode.SSRF_BLOCKED,
        `DNS resolution failed for '${bareHost}': ${err instanceof Error ? err.message : String(err)}`
      )
    }
  }

  const uniqueIps = Array.from(
    new Set(
      (resolvedIps ?? [])
        .map((ip) => ip.trim())
        .filter((ip) => ip.length > 0)
    )
  )

  if (uniqueIps.length === 0) {
    throw new MediaDownloadError(
      MediaDownloadErrorCode.SSRF_BLOCKED,
      `No IP addresses resolved for '${bareHost}'`
    )
  }

  for (const ip of uniqueIps) {
    if (isPrivateOrSpecialIp(ip)) {
      throw new MediaDownloadError(
        MediaDownloadErrorCode.SSRF_BLOCKED,
        `Resolved private/special IP '${ip}' for ${label} host '${bareHost}'`
      )
    }
  }

  return {
    url: parsed,
    hostname: bareHost,
    resolvedIps: uniqueIps,
  }
}

export interface DownloadRemoteMediaInput {
  sourceKey: PromptSourceKey
  remoteUrl: string
  stagingDir: string
  stagedRelativePath: string
  expectedMime?: string | null
  maxBytes?: number
  timeoutMs?: number
  maxRedirects?: number
  signal?: AbortSignal
  resolveIps?: (hostname: string) => Promise<string[]>
  fetchFn?: typeof fetch
  decoderMode?: MediaDecoderMode
}

export interface DownloadRemoteMediaResult {
  stagedRelativePath: string
  stagedFilePath: string
  byteSize: bigint
  sha256: string
  detectedMime: string | null
}

type AbortKind = "timeout" | "cancelled"

function makeAbortError(kind: AbortKind): MediaDownloadError {
  if (kind === "timeout") {
    return new MediaDownloadError(
      MediaDownloadErrorCode.DOWNLOAD_TIMEOUT,
      "Media download timed out"
    )
  }
  return new MediaDownloadError(
    MediaDownloadErrorCode.DOWNLOAD_CANCELLED,
    "Media download cancelled"
  )
}

function isRedirectStatus(status: number): boolean {
  return (
    status === 301 ||
    status === 302 ||
    status === 303 ||
    status === 307 ||
    status === 308
  )
}

interface HttpStreamResponse {
  status: number
  getHeader(name: string): string | null
  streamChunks(
    onChunk: (chunk: Buffer) => Promise<void>,
    signal: AbortSignal,
    getAbortKind: () => AbortKind | null
  ): Promise<void>
  abort(): Promise<void>
}

async function raceWithAbort<T>(
  promise: Promise<T>,
  signal: AbortSignal,
  getAbortKind: () => AbortKind | null,
  onAbort?: () => void
): Promise<T> {
  if (signal.aborted) {
    onAbort?.()
    throw makeAbortError(getAbortKind() ?? "cancelled")
  }

  return new Promise<T>((resolve, reject) => {
    let settled = false
    const abortHandler = () => {
      if (settled) return
      settled = true
      onAbort?.()
      reject(makeAbortError(getAbortKind() ?? "cancelled"))
    }

    signal.addEventListener("abort", abortHandler, { once: true })

    promise.then(
      (val) => {
        if (settled) return
        settled = true
        signal.removeEventListener("abort", abortHandler)
        resolve(val)
      },
      (err) => {
        if (settled) return
        settled = true
        signal.removeEventListener("abort", abortHandler)
        if (signal.aborted) {
          reject(makeAbortError(getAbortKind() ?? "cancelled"))
        } else {
          reject(err)
        }
      }
    )
  })
}

async function openFetchStream(
  fetchFn: typeof fetch,
  url: string,
  signal: AbortSignal,
  getAbortKind: () => AbortKind | null
): Promise<HttpStreamResponse> {
  let resp: Response
  try {
    resp = await raceWithAbort(
      fetchFn(url, {
        method: "GET",
        redirect: "manual",
        signal,
      }),
      signal,
      getAbortKind
    )
  } catch (err) {
    if (err instanceof MediaDownloadError) throw err
    throw new MediaDownloadError(
      MediaDownloadErrorCode.HTTP_ERROR,
      `Fetch failed: ${err instanceof Error ? err.message : String(err)}`
    )
  }

  return {
    status: resp.status,
    getHeader(name: string) {
      return resp.headers.get(name)
    },
    async streamChunks(onChunk, streamSignal, abortKindFn) {
      if (!resp.body) return
      const reader = resp.body.getReader()
      try {
        while (true) {
          let readResult: ReadableStreamReadResult<Uint8Array>
          try {
            readResult = await raceWithAbort(
              reader.read(),
              streamSignal,
              abortKindFn,
              () => {
                void reader.cancel().catch(() => {})
              }
            )
          } catch (err) {
            if (err instanceof MediaDownloadError) throw err
            throw new MediaDownloadError(
              MediaDownloadErrorCode.HTTP_ERROR,
              `Stream read failed: ${err instanceof Error ? err.message : String(err)}`
            )
          }
          if (readResult.done) {
            break
          }
          if (readResult.value && readResult.value.byteLength > 0) {
            const buf = Buffer.from(
              readResult.value.buffer,
              readResult.value.byteOffset,
              readResult.value.byteLength
            )
            await onChunk(buf)
          }
        }
      } finally {
        try {
          reader.releaseLock()
        } catch {
          // ignore
        }
      }
    },
    async abort() {
      await resp.body?.cancel().catch(() => {})
    },
  }
}

async function openPinnedHttpsStream(
  verified: VerifiedRemoteMediaUrl,
  signal: AbortSignal,
  getAbortKind: () => AbortKind | null
): Promise<HttpStreamResponse> {
  if (signal.aborted) {
    throw makeAbortError(getAbortKind() ?? "cancelled")
  }

  return new Promise<HttpStreamResponse>((resolve, reject) => {
    let settled = false

    const abortRequest = () => {
      req.destroy()
      if (!settled) {
        settled = true
        reject(makeAbortError(getAbortKind() ?? "cancelled"))
      }
    }

    const req = https.request(
      {
        protocol: verified.url.protocol,
        hostname: verified.hostname,
        port: verified.url.port ? Number(verified.url.port) : 443,
        path: `${verified.url.pathname}${verified.url.search}`,
        method: "GET",
        servername: verified.hostname,
        headers: {
          "User-Agent": "PromptCrawlAdapter/1.0",
          Accept: "*/*",
        },
        lookup: ((
          _hostname: string,
          opts: dns.LookupOptions,
          callback: (
            err: NodeJS.ErrnoException | null,
            address: string | dns.LookupAddress[],
            family?: number
          ) => void
        ) => {
          const wantAll =
            typeof opts === "object" && opts !== null && opts.all === true
          const familyPref =
            typeof opts === "object" && opts !== null ? (opts.family ?? 0) : 0
          const entries: dns.LookupAddress[] = verified.resolvedIps.map(
            (ip) => ({
              address: ip,
              family: net.isIPv6(ip) ? 6 : 4,
            })
          )
          const filtered =
            familyPref === 4 || familyPref === 6
              ? entries.filter((e) => e.family === familyPref)
              : entries
          const chosen = filtered.length > 0 ? filtered : entries
          if (wantAll) {
            callback(null, chosen)
          } else {
            const first = chosen[0]!
            callback(null, first.address, first.family)
          }
        }) as unknown as typeof dns.lookup,
      },
      (res: IncomingMessage) => {
        signal.removeEventListener("abort", abortRequest)
        if (settled) {
          res.destroy()
          return
        }
        settled = true
        res.pause()

        resolve({
          status: res.statusCode ?? 0,
          getHeader(name: string) {
            const val = res.headers[name.toLowerCase()]
            if (Array.isArray(val)) return val[0] ?? null
            return typeof val === "string" ? val : null
          },
          async streamChunks(onChunk, streamSignal, abortKindFn) {
            if (streamSignal.aborted) {
              res.destroy()
              req.destroy()
              throw makeAbortError(abortKindFn() ?? "cancelled")
            }

            await new Promise<void>((streamResolve, streamReject) => {
              let done = false
              let processing = Promise.resolve()

              const cleanup = () => {
                streamSignal.removeEventListener("abort", onStreamAbort)
                res.removeListener("data", onData)
                res.removeListener("end", onEnd)
                res.removeListener("error", onError)
                res.removeListener("close", onClose)
              }

              const fail = (err: Error) => {
                if (done) return
                done = true
                cleanup()
                res.destroy()
                req.destroy()
                streamReject(err)
              }

              const onStreamAbort = () => {
                fail(makeAbortError(abortKindFn() ?? "cancelled"))
              }

              const onData = (chunk: string | Buffer) => {
                if (done) return
                const buf =
                  typeof chunk === "string" ? Buffer.from(chunk) : chunk
                if (buf.length === 0) return
                res.pause()
                processing = processing
                  .then(() => onChunk(buf))
                  .then(() => {
                    if (!done) {
                      res.resume()
                    }
                  })
                  .catch((err) => {
                    fail(err instanceof Error ? err : new Error(String(err)))
                  })
              }

              const onEnd = () => {
                processing
                  .then(() => {
                    if (done) return
                    done = true
                    cleanup()
                    streamResolve()
                  })
                  .catch((err) => {
                    fail(err instanceof Error ? err : new Error(String(err)))
                  })
              }

              const onError = (err: Error) => {
                if (streamSignal.aborted) {
                  fail(makeAbortError(abortKindFn() ?? "cancelled"))
                } else {
                  fail(
                    new MediaDownloadError(
                      MediaDownloadErrorCode.HTTP_ERROR,
                      `Stream error: ${err.message}`
                    )
                  )
                }
              }

              const onClose = () => {
                if (done) return
                if (streamSignal.aborted) {
                  fail(makeAbortError(abortKindFn() ?? "cancelled"))
                } else if (!res.complete) {
                  fail(
                    new MediaDownloadError(
                      MediaDownloadErrorCode.HTTP_ERROR,
                      "Remote response stream closed prematurely"
                    )
                  )
                }
              }

              streamSignal.addEventListener("abort", onStreamAbort, {
                once: true,
              })
              res.on("data", onData)
              res.on("end", onEnd)
              res.on("error", onError)
              res.on("close", onClose)
              res.resume()
            })
          },
          async abort() {
            res.destroy()
            req.destroy()
          },
        })
      }
    )

    req.on("error", (err) => {
      signal.removeEventListener("abort", abortRequest)
      if (settled) return
      settled = true
      if (signal.aborted) {
        reject(makeAbortError(getAbortKind() ?? "cancelled"))
      } else {
        reject(
          new MediaDownloadError(
            MediaDownloadErrorCode.HTTP_ERROR,
            `Network request failed: ${err.message}`
          )
        )
      }
    })

    signal.addEventListener("abort", abortRequest, { once: true })
    req.end()
  })
}

async function writeChunkWithBackpressure(
  writeStream: fs.WriteStream,
  chunk: Buffer
): Promise<void> {
  const canContinue = writeStream.write(chunk)
  if (canContinue) return
  await new Promise<void>((resolve, reject) => {
    const onDrain = () => {
      writeStream.removeListener("error", onError)
      resolve()
    }
    const onError = (err: Error) => {
      writeStream.removeListener("drain", onDrain)
      reject(err)
    }
    writeStream.once("drain", onDrain)
    writeStream.once("error", onError)
  })
}

async function finishWriteStream(writeStream: fs.WriteStream): Promise<void> {
  if (writeStream.closed) return
  await new Promise<void>((resolve, reject) => {
    const onClose = () => {
      writeStream.removeListener("error", onError)
      resolve()
    }
    const onError = (err: Error) => {
      writeStream.removeListener("close", onClose)
      reject(err)
    }
    writeStream.once("close", onClose)
    writeStream.once("error", onError)
    writeStream.end()
  })
}

async function destroyAndRemovePartFile(
  writeStream: fs.WriteStream | null,
  partPath: string | null
): Promise<void> {
  if (writeStream && !writeStream.closed) {
    await new Promise<void>((resolve) => {
      const done = () => resolve()
      writeStream.once("close", done)
      writeStream.once("error", done)
      writeStream.destroy()
    })
  }
  if (partPath) {
    await fs.promises.unlink(/* turbopackIgnore: true */ partPath).catch(() => {})
  }
}

/**
 * Guarded streaming remote media downloader into stagingDir:
 *   1. Validates `stagedRelativePath` containment via `resolveStagingMediaFilePath` BEFORE any network IO.
 *   2. Enforces HTTPS + allowlist + DNS public IP check on initial URL and EVERY manual redirect hop.
 *   3. Pins `node:https` socket connection to verified public IP (preventing DNS rebinding).
 *   4. Streams directly to a `.part` file, aborting early on oversized Content-Length, oversized chunks,
 *      HTML/XML/JSON error payloads, timeout, or AbortSignal cancellation.
 *   5. Verifies structure (Layer 1 TS + Layer 2 Pillow/OpenCV) on `.part` before atomic rename.
 */
export async function downloadRemoteMediaToStaging(
  input: DownloadRemoteMediaInput
): Promise<DownloadRemoteMediaResult> {
  // 1. Validate staging containment BEFORE any network or disk operation
  const stagedFilePath = resolveStagingMediaFilePath(
    input.stagedRelativePath,
    input.stagingDir
  )

  if (input.signal?.aborted) {
    throw makeAbortError("cancelled")
  }

  const maxBytes = input.maxBytes ?? DEFAULT_MAX_BYTES
  if (!Number.isFinite(maxBytes) || maxBytes <= 0) {
    throw new MediaDownloadError(
      MediaDownloadErrorCode.MEDIA_TOO_LARGE,
      "Invalid maxBytes limit"
    )
  }

  const timeoutMs = input.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const maxRedirects = input.maxRedirects ?? DEFAULT_MAX_REDIRECTS

  const controller = new AbortController()
  let abortKind: AbortKind | null = null
  const getAbortKind = () => abortKind

  const onCallerAbort = () => {
    if (!abortKind) {
      abortKind = "cancelled"
    }
    controller.abort()
  }

  if (input.signal) {
    input.signal.addEventListener("abort", onCallerAbort, { once: true })
  }

  let timeoutTimer: NodeJS.Timeout | null = null
  if (Number.isFinite(timeoutMs) && timeoutMs > 0) {
    timeoutTimer = setTimeout(() => {
      if (!abortKind) {
        abortKind = "timeout"
      }
      controller.abort()
    }, timeoutMs)
  }

  let activeResponse: HttpStreamResponse | null = null
  let writeStream: fs.WriteStream | null = null
  let partPath: string | null = null

  try {
    let currentUrl = input.remoteUrl
    let response: HttpStreamResponse | null = null

    // 2. Manual redirect loop with full SSRF + allowlist verification at every hop
    for (let hop = 0; hop <= maxRedirects; hop += 1) {
      if (controller.signal.aborted) {
        throw makeAbortError(abortKind ?? "cancelled")
      }

      const verified = await verifyRemoteMediaUrl(currentUrl, {
        sourceKey: input.sourceKey,
        isRedirect: hop > 0,
        resolveIps: input.resolveIps,
      })

      const hopResp = input.fetchFn
        ? await openFetchStream(
            input.fetchFn,
            currentUrl,
            controller.signal,
            getAbortKind
          )
        : await openPinnedHttpsStream(verified, controller.signal, getAbortKind)

      if (isRedirectStatus(hopResp.status)) {
        const location = hopResp.getHeader("location")
        await hopResp.abort()

        if (hop >= maxRedirects) {
          throw new MediaDownloadError(
            MediaDownloadErrorCode.TOO_MANY_REDIRECTS,
            `Too many redirects (${maxRedirects}) starting from ${redactUrl(input.remoteUrl)}`
          )
        }

        if (!location || !location.trim()) {
          throw new MediaDownloadError(
            MediaDownloadErrorCode.HTTP_ERROR,
            `Redirect status ${hopResp.status} missing Location header`,
            hopResp.status
          )
        }

        let nextUrl: string
        try {
          nextUrl = new URL(location.trim(), currentUrl).toString()
        } catch {
          throw new MediaDownloadError(
            MediaDownloadErrorCode.SSRF_BLOCKED,
            "Invalid redirect Location URL"
          )
        }
        currentUrl = nextUrl
        continue
      }

      response = hopResp
      break
    }

    if (!response) {
      throw new MediaDownloadError(
        MediaDownloadErrorCode.TOO_MANY_REDIRECTS,
        `Too many redirects starting from ${redactUrl(input.remoteUrl)}`
      )
    }

    activeResponse = response

    if (response.status >= 400 || response.status < 200) {
      await response.abort()
      throw new MediaDownloadError(
        MediaDownloadErrorCode.HTTP_ERROR,
        `HTTP ${response.status} downloading ${redactUrl(currentUrl)}`,
        response.status
      )
    }

    // 3. Check Content-Length upfront before allocating disk resources
    const rawContentLength = response.getHeader("content-length")
    if (rawContentLength !== null && rawContentLength.trim() !== "") {
      const parsedLen = Number(rawContentLength.trim())
      if (Number.isFinite(parsedLen) && parsedLen > maxBytes) {
        await response.abort()
        throw new MediaDownloadError(
          MediaDownloadErrorCode.MEDIA_TOO_LARGE,
          `Content-Length ${parsedLen} exceeds maxBytes ${maxBytes}`
        )
      }
    }

    // 4. Create staging directory and open .part write stream
    const targetDir = path.dirname(stagedFilePath)
    await fs.promises.mkdir(/* turbopackIgnore: true */ targetDir, {
      recursive: true,
    })
    // Re-verify containment after mkdir to guard against raced symlinks/junctions
    resolveStagingMediaFilePath(input.stagedRelativePath, input.stagingDir)

    partPath = `${stagedFilePath}.${randomUUID()}.part`
    writeStream = fs.createWriteStream(/* turbopackIgnore: true */ partPath)

    let writeStreamErr: Error | null = null
    writeStream.on("error", (err) => {
      writeStreamErr = err
    })

    const hash = createHash("sha256")
    let receivedBytes = 0
    let headerProbe = Buffer.alloc(0)
    let htmlChecked = false

    await response.streamChunks(
      async (chunk) => {
        if (writeStreamErr) {
          throw writeStreamErr
        }

        receivedBytes += chunk.length
        if (receivedBytes > maxBytes) {
          throw new MediaDownloadError(
            MediaDownloadErrorCode.MEDIA_TOO_LARGE,
            `Remote media stream exceeded maxBytes (${maxBytes})`
          )
        }

        hash.update(chunk)

        if (headerProbe.length < 512) {
          const needed = 512 - headerProbe.length
          headerProbe = Buffer.concat([headerProbe, chunk.subarray(0, needed)])
        }

        // Reject HTML/XML/JSON error pages as soon as enough header bytes arrive
        if (!htmlChecked && headerProbe.length >= 16) {
          htmlChecked = true
          if (isHtmlOrTextErrorPayload(headerProbe)) {
            throw new MediaDownloadError(
              MediaDownloadErrorCode.CORRUPT_OR_UNSUPPORTED_MEDIA,
              "Remote endpoint returned HTML, XML, or JSON error payload instead of media"
            )
          }
        }

        await writeChunkWithBackpressure(writeStream!, chunk)
      },
      controller.signal,
      getAbortKind
    )

    if (writeStreamErr) {
      throw writeStreamErr
    }

    await finishWriteStream(writeStream)
    writeStream = null
    activeResponse = null

    if (receivedBytes <= 0) {
      throw new MediaDownloadError(
        MediaDownloadErrorCode.CORRUPT_OR_UNSUPPORTED_MEDIA,
        "Empty response payload"
      )
    }

    if (!htmlChecked && isHtmlOrTextErrorPayload(headerProbe)) {
      throw new MediaDownloadError(
        MediaDownloadErrorCode.CORRUPT_OR_UNSUPPORTED_MEDIA,
        "Remote endpoint returned HTML, XML, or JSON error payload instead of media"
      )
    }

    // 5. Structural + MIME verification on .part before atomic promotion
    let verified
    try {
      verified = await verifyFileMimeAndChecksum(
        partPath,
        input.expectedMime,
        null,
        {
          decoderMode: input.decoderMode,
          maxBytes,
        }
      )
    } catch (err) {
      if (err instanceof MediaStorageError) {
        if (err.code === MediaStorageErrorCode.MEDIA_TOO_LARGE) {
          throw new MediaDownloadError(
            MediaDownloadErrorCode.MEDIA_TOO_LARGE,
            err.message
          )
        }
        throw new MediaDownloadError(
          MediaDownloadErrorCode.CORRUPT_OR_UNSUPPORTED_MEDIA,
          err.message
        )
      }
      throw err
    }

    // 6. Atomic promote .part -> stagedFilePath
    await fs.promises.rename(
      /* turbopackIgnore: true */ partPath,
      /* turbopackIgnore: true */ stagedFilePath
    )
    partPath = null

    return {
      stagedRelativePath: input.stagedRelativePath,
      stagedFilePath,
      byteSize: verified.byteSize,
      sha256: verified.sha256,
      detectedMime: verified.detectedMime,
    }
  } catch (err) {
    if (activeResponse) {
      await activeResponse.abort().catch(() => {})
      activeResponse = null
    }
    await destroyAndRemovePartFile(writeStream, partPath)
    writeStream = null
    partPath = null
    throw err
  } finally {
    if (timeoutTimer) {
      clearTimeout(timeoutTimer)
    }
    if (input.signal) {
      input.signal.removeEventListener("abort", onCallerAbort)
    }
  }
}
