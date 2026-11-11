import { createHash } from "node:crypto"
import { EventEmitter } from "node:events"
import fs from "node:fs"
import type { ClientRequest, IncomingMessage } from "node:http"
import https from "node:https"
import os from "node:os"
import path from "node:path"
import { PassThrough } from "node:stream"
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
  downloadRemoteMediaToStaging,
  isPrivateOrSpecialIp,
  MediaDownloadError,
  MediaDownloadErrorCode,
  verifyRemoteMediaUrl,
} from "./downloader"
import {
  closeMediaVerifierPool,
  MediaStorageError,
  MediaStorageErrorCode,
} from "./storage"

const REAL_PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGP4z8AAAAMBAQDJ/pLvAAAAAElFTkSuQmCC",
  "base64"
)

const PUBLIC_DNS = async () => ["104.21.2.3"]

afterAll(async () => {
  await closeMediaVerifierPool()
})

describe("SSRF IP Classification (isPrivateOrSpecialIp)", () => {
  it("blocks all IPv4 private, loopback, link-local, unspecified, CGNAT, multicast, broadcast, and benchmarking ranges", () => {
    const blockedIpv4 = [
      "0.0.0.0",
      "0.10.20.30",
      "10.0.0.1",
      "10.255.255.254",
      "100.64.0.1",
      "100.127.255.254",
      "127.0.0.1",
      "127.255.255.254",
      "169.254.169.254",
      "169.254.0.1",
      "172.16.0.1",
      "172.31.255.254",
      "192.0.0.1",
      "192.0.2.1",
      "192.88.99.1",
      "192.168.0.1",
      "192.168.255.254",
      "198.18.0.1",
      "198.19.255.254",
      "198.51.100.1",
      "203.0.113.1",
      "224.0.0.1",
      "239.255.255.255",
      "240.0.0.1",
      "255.255.255.255",
    ]
    for (const ip of blockedIpv4) {
      expect(isPrivateOrSpecialIp(ip), `Expected ${ip} to be blocked`).toBe(true)
    }
  })

  it("blocks IPv6 loopback, unspecified, ULA, link-local, multicast, docs, 6to4, and IPv4-mapped IPv6 forms", () => {
    const blockedIpv6 = [
      "::",
      "::1",
      "[::1]",
      "fc00::1",
      "fd12:3456:789a::1",
      "fe80::1",
      "fe80::1%eth0",
      "fec0::1",
      "ff02::1",
      "2001:db8::1",
      "2002:7f00:0001::1",
      "::ffff:127.0.0.1",
      "::ffff:10.0.0.1",
      "::ffff:169.254.169.254",
      "::ffff:192.168.1.50",
      "::ffff:7f00:1",
      "::ffff:a00:1",
      "0:0:0:0:0:ffff:7f00:1",
      "[::ffff:127.0.0.1]",
      "not-an-ip",
      "",
    ]
    for (const ip of blockedIpv6) {
      expect(isPrivateOrSpecialIp(ip), `Expected ${ip} to be blocked`).toBe(true)
    }
  })

  it("allows valid global public IPv4 and IPv6 addresses", () => {
    const publicIps = [
      "1.1.1.1",
      "8.8.8.8",
      "104.21.2.3",
      "100.63.255.255",
      "100.128.0.1",
      "172.15.255.254",
      "172.32.0.1",
      "2606:4700:4700::1111",
      "2001:4860:4860::8888",
    ]
    for (const ip of publicIps) {
      expect(isPrivateOrSpecialIp(ip), `Expected ${ip} to be allowed`).toBe(false)
    }
  })
})

describe("Remote Media URL Safety Verification (verifyRemoteMediaUrl)", () => {
  it("rejects non-HTTPS schemes, credentials, direct IP literals, and unlisted hosts", async () => {
    await expect(
      verifyRemoteMediaUrl("http://images.meigen.ai/a.jpg", {
        sourceKey: "meigen",
        resolveIps: PUBLIC_DNS,
      })
    ).rejects.toMatchObject({ code: MediaDownloadErrorCode.SSRF_BLOCKED })

    try {
      await verifyRemoteMediaUrl(
        "https://user:supersecret@images.meigen.ai/a.jpg",
        {
          sourceKey: "meigen",
          resolveIps: PUBLIC_DNS,
        }
      )
      expect.unreachable("Expected SSRF_BLOCKED for credentials")
    } catch (err: unknown) {
      const e = err as MediaDownloadError
      expect(e.code).toBe(MediaDownloadErrorCode.SSRF_BLOCKED)
      expect(e.message).not.toContain("supersecret")
    }

    for (const ipUrl of [
      "https://127.0.0.1/x.jpg",
      "https://169.254.169.254/latest",
      "https://[::1]/x.jpg",
      "https://[::ffff:127.0.0.1]/x.jpg",
      "https://8.8.8.8/x.jpg",
    ]) {
      await expect(
        verifyRemoteMediaUrl(ipUrl, {
          sourceKey: "meigen",
          resolveIps: PUBLIC_DNS,
        })
      ).rejects.toMatchObject({ code: MediaDownloadErrorCode.SSRF_BLOCKED })
    }

    await expect(
      verifyRemoteMediaUrl("https://evil.example.com/a.jpg", {
        sourceKey: "meigen",
        resolveIps: PUBLIC_DNS,
      })
    ).rejects.toMatchObject({
      code: MediaDownloadErrorCode.UNALLOWED_MEDIA_HOST,
    })
  })

  it("blocks allowlisted hosts when DNS resolves to private IP or fails to resolve", async () => {
    await expect(
      verifyRemoteMediaUrl("https://images.meigen.ai/a.jpg", {
        sourceKey: "meigen",
        resolveIps: async () => ["104.21.2.3", "10.0.0.2"],
      })
    ).rejects.toMatchObject({ code: MediaDownloadErrorCode.SSRF_BLOCKED })

    await expect(
      verifyRemoteMediaUrl("https://images.meigen.ai/a.jpg", {
        sourceKey: "meigen",
        resolveIps: async () => [],
      })
    ).rejects.toMatchObject({ code: MediaDownloadErrorCode.SSRF_BLOCKED })

    const ok = await verifyRemoteMediaUrl("https://images.meigen.ai/a.jpg", {
      sourceKey: "meigen",
      resolveIps: PUBLIC_DNS,
    })
    expect(ok.hostname).toBe("images.meigen.ai")
    expect(ok.resolvedIps).toEqual(["104.21.2.3"])
  })
})

describe("Guarded Streaming Remote Downloader (downloadRemoteMediaToStaging)", () => {
  let stagingDir: string

  beforeEach(() => {
    stagingDir = fs.mkdtempSync(path.join(os.tmpdir(), "media-dl-staging-"))
  })

  afterEach(() => {
    try {
      fs.rmSync(stagingDir, { recursive: true, force: true })
    } catch {}
  })

  it("blocks staging path traversal & junction escapes BEFORE any network fetch", async () => {
    const outsideDir = fs.mkdtempSync(
      path.join(os.tmpdir(), "media-dl-outside-")
    )
    try {
      const junctionDir = path.join(stagingDir, "evil_junction")
      fs.symlinkSync(outsideDir, junctionDir, "junction")

      const fetchSpy = vi.fn(async () => new Response(REAL_PNG_1X1, { status: 200 }))

      await expect(
        downloadRemoteMediaToStaging({
          sourceKey: "meigen",
          remoteUrl: "https://images.meigen.ai/a.png",
          stagingDir,
          stagedRelativePath: "evil_junction/photo.png",
          resolveIps: PUBLIC_DNS,
          fetchFn: fetchSpy as unknown as typeof fetch,
        })
      ).rejects.toMatchObject({
        code: MediaStorageErrorCode.PATH_TRAVERSAL_DETECTED,
      })

      await expect(
        downloadRemoteMediaToStaging({
          sourceKey: "meigen",
          remoteUrl: "https://images.meigen.ai/a.png",
          stagingDir,
          stagedRelativePath: "../outside.png",
          resolveIps: PUBLIC_DNS,
          fetchFn: fetchSpy as unknown as typeof fetch,
        })
      ).rejects.toBeInstanceOf(MediaStorageError)

      expect(fetchSpy).not.toHaveBeenCalled()
    } finally {
      try {
        fs.rmSync(outsideDir, { recursive: true, force: true })
      } catch {}
    }
  })

  it("blocks 302 redirects to private IPs, IPv6/mapped loopback, metadata IP, DNS-rebinding hosts, and unlisted hosts WITHOUT ever requesting the redirect target", async () => {
    const redirectCases: Array<{
      label: string
      sourceKey: "meigen" | "prompts-chat"
      initialUrl: string
      location: string
      expectedCode: string
      resolveIps?: (host: string) => Promise<string[]>
    }> = [
      {
        label: "IPv4 loopback 127.0.0.1",
        sourceKey: "meigen",
        initialUrl: "https://images.meigen.ai/a.jpg",
        location: "https://127.0.0.1/x.jpg",
        expectedCode: MediaDownloadErrorCode.SSRF_BLOCKED,
      },
      {
        label: "Cloud metadata 169.254.169.254",
        sourceKey: "meigen",
        initialUrl: "https://images.meigen.ai/a.jpg",
        location: "https://169.254.169.254/latest",
        expectedCode: MediaDownloadErrorCode.SSRF_BLOCKED,
      },
      {
        label: "IPv6 loopback ::1",
        sourceKey: "meigen",
        initialUrl: "https://images.meigen.ai/a.jpg",
        location: "https://[::1]/x",
        expectedCode: MediaDownloadErrorCode.SSRF_BLOCKED,
      },
      {
        label: "IPv4-mapped IPv6 ::ffff:127.0.0.1",
        sourceKey: "meigen",
        initialUrl: "https://images.meigen.ai/a.jpg",
        location: "https://[::ffff:127.0.0.1]/x",
        expectedCode: MediaDownloadErrorCode.SSRF_BLOCKED,
      },
      {
        label: "Allowed redirect host resolving DNS to 10.0.0.2",
        sourceKey: "prompts-chat",
        initialUrl: "https://cdn1.wiro.ai/a.jpg",
        location: "https://ik.imagekit.io/x.jpg",
        expectedCode: MediaDownloadErrorCode.SSRF_BLOCKED,
        resolveIps: async (host) =>
          host === "cdn1.wiro.ai" ? ["104.21.2.3"] : ["10.0.0.2"],
      },
      {
        label: "Unlisted host evil.example.com",
        sourceKey: "meigen",
        initialUrl: "https://images.meigen.ai/a.jpg",
        location: "https://evil.example.com/a.jpg",
        expectedCode: MediaDownloadErrorCode.UNALLOWED_MEDIA_HOST,
      },
      {
        label: "Insecure http redirect",
        sourceKey: "meigen",
        initialUrl: "https://images.meigen.ai/a.jpg",
        location: "http://images.meigen.ai/a.jpg",
        expectedCode: MediaDownloadErrorCode.SSRF_BLOCKED,
      },
    ]

    for (const tc of redirectCases) {
      const requestedUrls: string[] = []
      const fetchSpy = vi.fn(async (inputUrl: string | URL | Request) => {
        const urlStr = typeof inputUrl === "string" ? inputUrl : inputUrl.toString()
        requestedUrls.push(urlStr)
        return new Response(null, {
          status: 302,
          headers: { Location: tc.location },
        })
      })

      await expect(
        downloadRemoteMediaToStaging({
          sourceKey: tc.sourceKey,
          remoteUrl: tc.initialUrl,
          stagingDir,
          stagedRelativePath: "meigen/redirect-test.jpg",
          resolveIps: tc.resolveIps ?? PUBLIC_DNS,
          fetchFn: fetchSpy as unknown as typeof fetch,
        }),
        `Case: ${tc.label}`
      ).rejects.toMatchObject({
        code: tc.expectedCode,
      })

      // Assert redirect target was NEVER fetched
      expect(requestedUrls, `Case: ${tc.label}`).toEqual([tc.initialUrl])
    }
  })

  it("enforces maxRedirects and permits safe allowlisted redirects", async () => {
    let hop = 0
    const infiniteRedirectFetch = vi.fn(async () => {
      hop += 1
      return new Response(null, {
        status: 302,
        headers: { Location: `https://images.meigen.ai/hop-${hop}.png` },
      })
    })

    await expect(
      downloadRemoteMediaToStaging({
        sourceKey: "meigen",
        remoteUrl: "https://images.meigen.ai/start.png",
        stagingDir,
        stagedRelativePath: "meigen/loop.png",
        maxRedirects: 2,
        resolveIps: PUBLIC_DNS,
        fetchFn: infiniteRedirectFetch as unknown as typeof fetch,
      })
    ).rejects.toMatchObject({
      code: MediaDownloadErrorCode.TOO_MANY_REDIRECTS,
    })
    // hop 0, hop 1, hop 2 => 3 calls total before exceeding maxRedirects=2
    expect(infiniteRedirectFetch).toHaveBeenCalledTimes(3)

    // Safe redirect across allowlisted hosts for prompts-chat succeeds
    const safeFetch = vi.fn(async (url: string | URL | Request) => {
      if (String(url) === "https://cdn1.wiro.ai/start.png") {
        return new Response(null, {
          status: 302,
          headers: { Location: "https://ik.imagekit.io/final.png" },
        })
      }
      return new Response(REAL_PNG_1X1, {
        status: 200,
        headers: { "Content-Type": "image/png" },
      })
    })

    const res = await downloadRemoteMediaToStaging({
      sourceKey: "prompts-chat",
      remoteUrl: "https://cdn1.wiro.ai/start.png",
      stagingDir,
      stagedRelativePath: "prompts-chat/final.png",
      expectedMime: "image/png",
      resolveIps: PUBLIC_DNS,
      fetchFn: safeFetch as unknown as typeof fetch,
    })
    expect(res.detectedMime).toBe("image/png")
    expect(fs.existsSync(res.stagedFilePath)).toBe(true)
  })

  it("aborts oversized streams early (both with Content-Length and chunked without Content-Length) and cleans up .part", async () => {
    // 1. Oversized Content-Length header -> rejected before reading body
    let bodyPulled = false
    let clCancelled = false
    const clStream = new ReadableStream<Uint8Array>(
      {
        pull(controller) {
          bodyPulled = true
          controller.enqueue(new Uint8Array(REAL_PNG_1X1))
          controller.close()
        },
        cancel() {
          clCancelled = true
        },
      },
      { highWaterMark: 0 }
    )

    await expect(
      downloadRemoteMediaToStaging({
        sourceKey: "meigen",
        remoteUrl: "https://images.meigen.ai/huge.png",
        stagingDir,
        stagedRelativePath: "meigen/huge-cl.png",
        maxBytes: 100,
        resolveIps: PUBLIC_DNS,
        fetchFn: (async () =>
          new Response(clStream, {
            status: 200,
            headers: { "Content-Length": "10000" },
          })) as unknown as typeof fetch,
      })
    ).rejects.toMatchObject({ code: MediaDownloadErrorCode.MEDIA_TOO_LARGE })
    expect(bodyPulled).toBe(false)
    expect(clCancelled).toBe(true)
    expect(
      fs.existsSync(path.join(stagingDir, "meigen", "huge-cl.png"))
    ).toBe(false)

    // 2. Chunked stream without Content-Length exceeding maxBytes mid-stream
    let chunksPulled = 0
    const chunkedStream = new ReadableStream<Uint8Array>(
      {
        pull(controller) {
          chunksPulled += 1
          if (chunksPulled === 1) {
            controller.enqueue(new Uint8Array(REAL_PNG_1X1)) // 69 bytes
          } else if (chunksPulled <= 10) {
            controller.enqueue(new Uint8Array(64).fill(0x41)) // +64 bytes -> 133 > 100
          } else {
            controller.close()
          }
        },
      },
      { highWaterMark: 0 }
    )

    await expect(
      downloadRemoteMediaToStaging({
        sourceKey: "meigen",
        remoteUrl: "https://images.meigen.ai/chunked-huge.png",
        stagingDir,
        stagedRelativePath: "meigen/huge-chunked.png",
        maxBytes: 100,
        resolveIps: PUBLIC_DNS,
        fetchFn: (async () =>
          new Response(chunkedStream, {
            status: 200,
          })) as unknown as typeof fetch,
      })
    ).rejects.toMatchObject({ code: MediaDownloadErrorCode.MEDIA_TOO_LARGE })

    // Stopped at chunk 2 without pulling all 10 chunks
    expect(chunksPulled).toBe(2)
    const destDir = path.join(stagingDir, "meigen")
    expect(fs.existsSync(path.join(destDir, "huge-chunked.png"))).toBe(false)
    expect(
      fs.readdirSync(destDir).filter((f) => f.endsWith(".part")).length
    ).toBe(0)
  })

  it("aborts stalled stream on timeoutMs, cleans up .part, and throws DOWNLOAD_TIMEOUT", async () => {
    let streamCancelled = false
    const stalledStream = new ReadableStream<Uint8Array>({
      start(controller) {
        // Send valid PNG header bytes, then stall forever
        controller.enqueue(new Uint8Array(REAL_PNG_1X1.subarray(0, 16)))
      },
      cancel() {
        streamCancelled = true
      },
    })

    const started = Date.now()
    await expect(
      downloadRemoteMediaToStaging({
        sourceKey: "meigen",
        remoteUrl: "https://images.meigen.ai/stall.png",
        stagingDir,
        stagedRelativePath: "meigen/stalled.png",
        timeoutMs: 80,
        resolveIps: PUBLIC_DNS,
        fetchFn: (async () =>
          new Response(stalledStream, {
            status: 200,
          })) as unknown as typeof fetch,
      })
    ).rejects.toMatchObject({ code: MediaDownloadErrorCode.DOWNLOAD_TIMEOUT })

    const elapsed = Date.now() - started
    expect(elapsed).toBeLessThan(2000)
    expect(streamCancelled).toBe(true)

    const destDir = path.join(stagingDir, "meigen")
    expect(fs.existsSync(path.join(destDir, "stalled.png"))).toBe(false)
    expect(
      fs.readdirSync(destDir).filter((f) => f.endsWith(".part")).length
    ).toBe(0)
  })

  it("cancels mid-stream via AbortSignal, cleans up .part, and throws DOWNLOAD_CANCELLED", async () => {
    const controller = new AbortController()
    let streamCancelled = false

    const slowStream = new ReadableStream<Uint8Array>({
      start(ctrl) {
        ctrl.enqueue(new Uint8Array(REAL_PNG_1X1.subarray(0, 16)))
      },
      cancel() {
        streamCancelled = true
      },
    })

    setTimeout(() => {
      controller.abort()
    }, 40)

    await expect(
      downloadRemoteMediaToStaging({
        sourceKey: "meigen",
        remoteUrl: "https://images.meigen.ai/cancel.png",
        stagingDir,
        stagedRelativePath: "meigen/cancelled.png",
        timeoutMs: 10_000,
        signal: controller.signal,
        resolveIps: PUBLIC_DNS,
        fetchFn: (async () =>
          new Response(slowStream, {
            status: 200,
          })) as unknown as typeof fetch,
      })
    ).rejects.toMatchObject({ code: MediaDownloadErrorCode.DOWNLOAD_CANCELLED })

    expect(streamCancelled).toBe(true)
    const destDir = path.join(stagingDir, "meigen")
    expect(fs.existsSync(path.join(destDir, "cancelled.png"))).toBe(false)
    expect(
      fs.readdirSync(destDir).filter((f) => f.endsWith(".part")).length
    ).toBe(0)
  })

  it("rejects HTTP >= 400 errors and HTML/JSON/truncated HTTP 200 payloads without promoting or leaving .part", async () => {
    await expect(
      downloadRemoteMediaToStaging({
        sourceKey: "meigen",
        remoteUrl: "https://images.meigen.ai/missing.png",
        stagingDir,
        stagedRelativePath: "meigen/http404.png",
        resolveIps: PUBLIC_DNS,
        fetchFn: (async () =>
          new Response("Not Found", { status: 404 })) as unknown as typeof fetch,
      })
    ).rejects.toMatchObject({
      code: MediaDownloadErrorCode.HTTP_ERROR,
      statusCode: 404,
    })

    const badPayloads: Array<{ name: string; body: Buffer }> = [
      {
        name: "html-error.png",
        body: Buffer.from("<!DOCTYPE html><html><body>Challenge</body></html>"),
      },
      {
        name: "json-error.png",
        body: Buffer.from('{"error": "forbidden", "code": 403}'),
      },
      {
        name: "trunc8.png",
        body: REAL_PNG_1X1.subarray(0, 8),
      },
      {
        name: "fake-jpeg.jpg",
        body: Buffer.concat([
          Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]),
          Buffer.from("test bytes"),
        ]),
      },
    ]

    for (const tc of badPayloads) {
      await expect(
        downloadRemoteMediaToStaging({
          sourceKey: "meigen",
          remoteUrl: `https://images.meigen.ai/${tc.name}`,
          stagingDir,
          stagedRelativePath: `meigen/${tc.name}`,
          resolveIps: PUBLIC_DNS,
          fetchFn: (async () =>
            new Response(new Uint8Array(tc.body), {
              status: 200,
            })) as unknown as typeof fetch,
        })
      ).rejects.toMatchObject({
        code: MediaDownloadErrorCode.CORRUPT_OR_UNSUPPORTED_MEDIA,
      })

      const destDir = path.join(stagingDir, "meigen")
      expect(fs.existsSync(path.join(destDir, tc.name))).toBe(false)
      if (fs.existsSync(destDir)) {
        expect(
          fs.readdirSync(destDir).filter((f) => f.endsWith(".part")).length
        ).toBe(0)
      }
    }
  })

  it("streams a valid multi-chunk 1x1 PNG to staging, verifies Layer 1 + Layer 2, and promotes atomically", async () => {
    const chunk1 = REAL_PNG_1X1.subarray(0, 20)
    const chunk2 = REAL_PNG_1X1.subarray(20, 45)
    const chunk3 = REAL_PNG_1X1.subarray(45)

    const validStream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new Uint8Array(chunk1))
        controller.enqueue(new Uint8Array(chunk2))
        controller.enqueue(new Uint8Array(chunk3))
        controller.close()
      },
    })

    const result = await downloadRemoteMediaToStaging({
      sourceKey: "meigen",
      remoteUrl: "https://images.meigen.ai/valid-1x1.png",
      stagingDir,
      stagedRelativePath: "meigen/valid-1x1.png",
      expectedMime: "image/png",
      resolveIps: PUBLIC_DNS,
      fetchFn: (async () =>
        new Response(validStream, {
          status: 200,
          headers: {
            "Content-Type": "image/png",
            "Content-Length": String(REAL_PNG_1X1.length),
          },
        })) as unknown as typeof fetch,
    })

    const expectedSha = createHash("sha256").update(REAL_PNG_1X1).digest("hex")
    expect(result.stagedRelativePath).toBe("meigen/valid-1x1.png")
    expect(result.stagedFilePath).toBe(
      path.resolve(stagingDir, "meigen/valid-1x1.png")
    )
    expect(result.byteSize).toBe(BigInt(REAL_PNG_1X1.length))
    expect(result.sha256).toBe(expectedSha)
    expect(result.detectedMime).toBe("image/png")

    expect(fs.readFileSync(result.stagedFilePath).equals(REAL_PNG_1X1)).toBe(
      true
    )
    const destDir = path.dirname(result.stagedFilePath)
    expect(
      fs.readdirSync(destDir).filter((f) => f.endsWith(".part")).length
    ).toBe(0)
  })

  it("uses pinned public IP lookup and manual redirect guard on node:https when fetchFn is omitted", async () => {
    const observedLookups: Array<{
      allResult?: unknown
      oneResult?: { address?: string; family?: number }
      servername?: string
    }> = []

    const requestSpy = vi
      .spyOn(https, "request")
      .mockImplementation(((
        options: https.RequestOptions,
        cb?: (res: IncomingMessage) => void
      ) => {
        const req = new EventEmitter() as EventEmitter & {
          destroy: () => void
          end: () => void
        }
        req.destroy = () => {}
        req.end = () => {
          const info: (typeof observedLookups)[number] = {
            servername: options.servername,
          }
          if (typeof options.lookup === "function") {
            options.lookup(
              "images.meigen.ai",
              { all: true },
              (_err, addrs) => {
                info.allResult = addrs
              }
            )
            options.lookup(
              "images.meigen.ai",
              { family: 4 },
              (_err, addr, fam) => {
                info.oneResult = { address: String(addr), family: fam }
              }
            )
          }
          observedLookups.push(info)

          const res = new PassThrough() as unknown as IncomingMessage
          res.statusCode = 200
          res.headers = { "content-type": "image/png" }
          res.complete = true
          cb?.(res)
          ;(res as unknown as PassThrough).end(REAL_PNG_1X1)
        }
        return req as unknown as ClientRequest
      }) as unknown as typeof https.request)

    try {
      const res = await downloadRemoteMediaToStaging({
        sourceKey: "meigen",
        remoteUrl: "https://images.meigen.ai/pinned.png",
        stagingDir,
        stagedRelativePath: "meigen/pinned.png",
        expectedMime: "image/png",
        resolveIps: async () => ["104.21.2.3"],
      })

      expect(requestSpy).toHaveBeenCalledTimes(1)
      expect(observedLookups).toEqual([
        {
          servername: "images.meigen.ai",
          allResult: [{ address: "104.21.2.3", family: 4 }],
          oneResult: { address: "104.21.2.3", family: 4 },
        },
      ])
      expect(res.detectedMime).toBe("image/png")
      expect(fs.readFileSync(res.stagedFilePath).equals(REAL_PNG_1X1)).toBe(
        true
      )
    } finally {
      requestSpy.mockRestore()
    }
  })
})
