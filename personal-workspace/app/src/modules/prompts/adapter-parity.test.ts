import { describe, expect, it } from "vitest"
import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"
import * as path from "node:path"
import * as fs from "node:fs"
import * as os from "node:os"
import {
  AdapterOutputFrameSchema,
  PROMPT_PROTOCOL_VERSION,
} from "./contracts"

// Resolve roots dynamically from import.meta.url (no hardcoded drive letters)
const currentFile = fileURLToPath(import.meta.url)
const moduleDir = path.dirname(currentFile)
const WORKSPACE_ROOT = path.resolve(moduleDir, "../../../..")
const REPO_ROOT = path.resolve(moduleDir, "../../../../..")

function resolvePythonBin(): string {
  if (process.env.PROMPT_CRAWLER_PYTHON && fs.existsSync(process.env.PROMPT_CRAWLER_PYTHON)) {
    return process.env.PROMPT_CRAWLER_PYTHON
  }
  const isWindows = process.platform === "win32"
  const binName = isWindows ? "Scripts/python.exe" : "bin/python"
  const candidates = [
    path.resolve(REPO_ROOT, "../claude-storage-local/prompt-crawler/.venv", binName),
    path.resolve(WORKSPACE_ROOT, "../claude-storage-local/prompt-crawler/.venv", binName),
    path.resolve(WORKSPACE_ROOT, "crawlers/.venv", binName),
    path.resolve(WORKSPACE_ROOT, ".venv", binName),
  ]
  for (const cand of candidates) {
    if (fs.existsSync(cand)) {
      return cand
    }
  }
  throw new Error(
    `Python crawler venv not found. Set PROMPT_CRAWLER_PYTHON or ensure venv exists at: ${candidates.join(", ")}`
  )
}

const PYTHON_BIN = resolvePythonBin()
const TEST_STAGING_DIR = path.join(os.tmpdir(), "staging_parity_test")

function runCrawlerCli(requestPayload: Record<string, unknown>, timeoutMs = 8000) {
  const input = JSON.stringify(requestPayload)
  return spawnSync(PYTHON_BIN, ["-m", "crawlers.main", "--request", "-"], {
    input,
    encoding: "utf-8",
    cwd: WORKSPACE_ROOT,
    env: {
      ...process.env,
      PYTHONPATH: WORKSPACE_ROOT,
      PYTHONSAFEPATH: "1",
      PYTHONNOUSERSITE: "1",
      PYTHONUTF8: "1",
      PYTHONIOENCODING: "utf-8",
    },
    timeout: timeoutMs,
  })
}

describe("Cross-Language Adapter Parity (Python JSONL -> TypeScript Zod)", () => {
  describe("AdapterRequest validation matrix against Python entrypoint", () => {
    it("rejects unsupported protocol version with exit code 2", () => {
      const res = runCrawlerCli({
        protocolVersion: "2.0.0",
        source: "meigen",
        mode: "check_new",
        runId: "run_parity_01",
        batchId: "batch_parity_01",
        leaseToken: "lease_token_12345",
        stagingDir: TEST_STAGING_DIR,
        timeoutSec: 60,
      })
      expect(res.status).toBe(2)
      expect(res.stderr).toContain("UNSUPPORTED_PROTOCOL_VERSION")
    })

    it("rejects invalid source key with exit code 2", () => {
      const res = runCrawlerCli({
        protocolVersion: PROMPT_PROTOCOL_VERSION,
        source: "unregistered_source",
        mode: "check_new",
        runId: "run_parity_01",
        batchId: "batch_parity_01",
        leaseToken: "lease_token_12345",
        stagingDir: TEST_STAGING_DIR,
        timeoutSec: 60,
      })
      expect(res.status).toBe(2)
      expect(res.stderr).toContain("INVALID_SOURCE")
    })

    it("rejects unsafe path segment in runId (NTFS ADS colon) with exit code 2", () => {
      const res = runCrawlerCli({
        protocolVersion: PROMPT_PROTOCOL_VERSION,
        source: "meigen",
        mode: "check_new",
        runId: "run:stream_ads",
        batchId: "batch_parity_01",
        leaseToken: "lease_token_12345",
        stagingDir: TEST_STAGING_DIR,
        timeoutSec: 60,
      })
      expect(res.status).toBe(2)
      expect(res.stderr).toContain("INVALID_RUN_ID")
    })

    it("rejects short leaseToken (< 8 chars) with exit code 2", () => {
      const res = runCrawlerCli({
        protocolVersion: PROMPT_PROTOCOL_VERSION,
        source: "meigen",
        mode: "check_new",
        runId: "run_parity_01",
        batchId: "batch_parity_01",
        leaseToken: "short",
        stagingDir: TEST_STAGING_DIR,
        timeoutSec: 60,
      })
      expect(res.status).toBe(2)
      expect(res.stderr).toContain("INVALID_LEASE_TOKEN")
    })

    it("rejects out-of-bounds limits with exit code 2", () => {
      const res = runCrawlerCli({
        protocolVersion: PROMPT_PROTOCOL_VERSION,
        source: "meigen",
        mode: "check_new",
        runId: "run_parity_01",
        batchId: "batch_parity_01",
        leaseToken: "lease_token_12345",
        stagingDir: TEST_STAGING_DIR,
        limits: {
          maxItems: 200_000, // max is 100_000
        },
        timeoutSec: 60,
      })
      expect(res.status).toBe(2)
      expect(res.stderr).toContain("INVALID_LIMITS")
    })

    it("rejects invalid targetUrls with exit code 2", () => {
      const res = runCrawlerCli({
        protocolVersion: PROMPT_PROTOCOL_VERSION,
        source: "meigen",
        mode: "check_new",
        runId: "run_parity_01",
        batchId: "batch_parity_01",
        leaseToken: "lease_token_12345",
        stagingDir: TEST_STAGING_DIR,
        targetUrls: ["not-a-valid-url"],
        timeoutSec: 60,
      })
      expect(res.status).toBe(2)
      expect(res.stderr).toContain("INVALID_TARGET_URL")
    })
  })

  describe("Real Python frames validate through TypeScript Zod schemas", () => {
    it("validates emitted frames from Python emitter script through AdapterOutputFrameSchema", () => {
      // Run Python snippet that emits all 4 frame types via JsonlEmitter
      const pythonScript = `
import sys
from crawlers.common.protocol import JsonlEmitter, AdapterItem, AdapterMediaItem

emitter = JsonlEmitter(source="prompthero", run_id="run_parity_frames")

# 1. Progress frame with exact 12 counters
emitter.emit_progress(
    phase="discovery",
    counters={
        "discovered": 10,
        "processed": 5,
        "created": 5,
        "updated": 0,
        "unchanged": 0,
        "needsReview": 1,
        "mediaReady": 2,
        "mediaPending": 3,
        "mediaMissing": 0,
        "mediaFailed": 0,
        "errors": 0,
        "restricted": 0,
    },
    message="Parity discovery test"
)

# 2. Checkpoint frame with object cursor and boolean canAdvanceCursor
emitter.emit_checkpoint(
    phase="extraction",
    cursor={"lastSeenId": "ph_12345", "page": 2},
    can_advance_cursor=True,
    coverage_note="Checkpoint parity note"
)

# 3. Checkpoint frame with None cursor (must become empty object {})
emitter.emit_checkpoint(
    phase="extraction",
    cursor=None,
    can_advance_cursor=False,
)

# 4. Error frame (must have FLAT top-level fields, no nested error object)
emitter.emit_error(
    code="WAITING_FOR_USER",
    message="Cloudflare Turnstile challenge detected",
    retryable=False,
    requires_user_action=True,
    phase="extraction",
    target_url="https://prompthero.com/prompt/test",
    http_status=403,
    retry_after_sec=60
)
`

      const res = spawnSync(PYTHON_BIN, ["-c", pythonScript], {
        encoding: "utf-8",
        cwd: WORKSPACE_ROOT,
        env: {
          ...process.env,
          PYTHONPATH: WORKSPACE_ROOT,
          PYTHONSAFEPATH: "1",
          PYTHONUTF8: "1",
        },
        timeout: 8000,
      })

      expect(res.status).toBe(0)
      const lines = res.stdout.trim().split("\n").map((l) => l.trim()).filter(Boolean)
      expect(lines.length).toBe(4)

      // Validate each frame with AdapterOutputFrameSchema
      const frames = lines.map((line) => {
        const parsed = JSON.parse(line)
        return AdapterOutputFrameSchema.parse(parsed)
      })

      // Frame 1: Progress
      expect(frames[0].type).toBe("progress")
      if (frames[0].type === "progress") {
        expect(frames[0].phase).toBe("discovery")
        expect(frames[0].message).toBe("Parity discovery test")
        expect(frames[0].counters).toEqual({
          discovered: 10,
          processed: 5,
          created: 5,
          updated: 0,
          unchanged: 0,
          needsReview: 1,
          mediaReady: 2,
          mediaPending: 3,
          mediaMissing: 0,
          mediaFailed: 0,
          errors: 0,
          restricted: 0,
        })
      }

      // Frame 2: Checkpoint with cursor
      expect(frames[1].type).toBe("checkpoint")
      if (frames[1].type === "checkpoint") {
        expect(frames[1].phase).toBe("extraction")
        expect(frames[1].cursor).toEqual({ lastSeenId: "ph_12345", page: 2 })
        expect(frames[1].canAdvanceCursor).toBe(true)
        expect(frames[1].coverageNote).toBe("Checkpoint parity note")
      }

      // Frame 3: Checkpoint with None cursor -> converted to {}
      expect(frames[2].type).toBe("checkpoint")
      if (frames[2].type === "checkpoint") {
        expect(frames[2].cursor).toEqual({})
        expect(frames[2].canAdvanceCursor).toBe(false)
      }

      // Frame 4: Flat error frame
      expect(frames[3].type).toBe("error")
      if (frames[3].type === "error") {
        expect(frames[3].code).toBe("WAITING_FOR_USER")
        expect(frames[3].retryable).toBe(false)
        expect(frames[3].requiresUserAction).toBe(true)
        expect(frames[3].phase).toBe("extraction")
        expect(frames[3].httpStatus).toBe(403)
        expect(frames[3].retryAfterSec).toBe(60)
        expect(frames[3].targetUrl).toBe("https://prompthero.com/prompt/test")
        expect(frames[3].message).toContain("Turnstile")
        // Verify it is NOT nested under "error"
        const rawJson = JSON.parse(lines[3])
        expect(rawJson.error).toBeUndefined()
        expect(rawJson.code).toBe("WAITING_FOR_USER")
      }
    })

    it("validates emitted item frames from all four adapters (meigen, prompthero, chat, youmind) through AdapterOutputFrameSchema", () => {
      const pythonScript = `
import sys
from crawlers.common.protocol import JsonlEmitter, AdapterItem, AdapterMediaItem

# 1. MeiGen item
emitter_mg = JsonlEmitter(source="meigen", run_id="run_parity_items")
item_mg = AdapterItem(
    source_identity="mg_art_001",
    identity_kind="site_id",
    identity_review_status="ok",
    canonical_url="https://meigen.ai/prompt/mg_art_001",
    source_type="IMAGE",
    normalized_type="image",
    prompt_text="Breathtaking mountain vista at dawn, oil on canvas, 8k",
    content_status="valid",
    content_hash="e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
    slug="mg-art-001",
    title="Mountain Vista Dawn",
    source_model="Midjourney v6",
    source_models=["Midjourney v6"],
    normalized_model="midjourney",
    categories=["Nature", "Art"],
    tags=["dawn", "mountains", "oil-painting"],
    author={
        "id": "u_alpha",
        "name": "Artist Alpha",
        "username": "artist_alpha",
        "profileUrl": "https://meigen.ai/u/artist_alpha",
        "avatarUrl": None,
        "verified": False,
    },
    media=[
        AdapterMediaItem(
            media_key="mg_art_001_img_0",
            role="image",
            position=0,
            remote_url="https://images.meigen.ai/art/001.png",
            status="ready",
            mapping_confidence="exact",
            staged_relative_path="media/mg_art_001/001.png",
            expected_mime="image/png",
            bytes=1048576,
            sha256="e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
        )
    ],
    scraped_at="2026-11-11T12:00:00Z",
)
emitter_mg.emit_item(item_mg)

# 2. PromptHero item
emitter_ph = JsonlEmitter(source="prompthero", run_id="run_parity_items")
item_ph = AdapterItem(
    source_identity="ph_synth_002",
    identity_kind="site_id",
    identity_review_status="ok",
    canonical_url="https://prompthero.com/prompt/ph_synth_002",
    source_type="prompt",
    normalized_type="image",
    prompt_text="Cyberpunk samurai in rain, neon reflection, unreal engine 5",
    content_status="valid",
    content_hash="a591a6d40bf420404a011733cfb7b190d62c65bf0bcda32b57b277d9ad9f146e",
    slug="ph-synth-002",
    title="Cyber Samurai",
    source_model="Stable Diffusion XL",
    source_models=["Stable Diffusion XL"],
    normalized_model="stable-diffusion",
    categories=["Sci-Fi"],
    tags=["cyberpunk", "samurai"],
    author={
        "id": "u_cyber",
        "name": "Cyber Hero",
        "username": "cyber_hero",
        "profileUrl": "https://prompthero.com/u/cyber_hero",
        "avatarUrl": "https://cdn.prompthero.com/avatars/hero.jpg",
        "verified": True,
    },
    media=[
        AdapterMediaItem(
            media_key="ph_synth_002_img_0",
            role="image",
            position=0,
            remote_url="https://cdn.prompthero.com/prompts/002.webp",
            status="ready",
            mapping_confidence="exact",
            staged_relative_path="media/ph_synth_002/002.webp",
            expected_mime="image/webp",
            bytes=524288,
            sha256="a591a6d40bf420404a011733cfb7b190d62c65bf0bcda32b57b277d9ad9f146e",
        )
    ],
    scraped_at="2026-11-11T12:05:00Z",
)
emitter_ph.emit_item(item_ph)

# 3. prompts.chat item
emitter_chat = JsonlEmitter(source="prompts-chat", run_id="run_parity_items")
item_chat = AdapterItem(
    source_identity="chat_linux_term_003",
    identity_kind="route_site_id",
    identity_review_status="ok",
    canonical_url="https://prompts.chat/#linux-terminal",
    source_type="text",
    normalized_type="text",
    prompt_text="I want you to act as a Linux terminal. I will type commands and you will reply with what the terminal should show.",
    content_status="valid",
    content_hash="5e884898da28047151d0e56f8dc6292773603d0d6aabbdd62a11ef721d1542d8",
    slug="linux-terminal",
    title="Act as a Linux Terminal",
    source_model="ChatGPT",
    source_models=["ChatGPT"],
    normalized_model="chatgpt",
    categories=["Productivity", "Development"],
    tags=["terminal", "linux", "system"],
    author={
        "id": "u_f",
        "name": "Fatih Kadir Akin",
        "username": "f",
        "profileUrl": "https://github.com/f",
        "avatarUrl": "https://avatars.githubusercontent.com/u/12345?v=4",
        "verified": True,
    },
    media=[],
    scraped_at="2026-11-11T12:10:00Z",
)
emitter_chat.emit_item(item_chat)

# 4. YouMind item
emitter_ym = JsonlEmitter(source="youmind", run_id="run_parity_items")
item_ym = AdapterItem(
    source_identity="prompt:ym_sora_004",
    identity_kind="route_site_id",
    identity_review_status="ok",
    canonical_url="https://youmind.com/prompts/cyber-drone-flight-004",
    source_type="video",
    normalized_type="video",
    prompt_text="FPV cinematic drone camera diving through dense futuristic cyberpunk skyscraper canyon",
    content_status="valid",
    content_hash="4b227777d4dd1fc61c6f884f48641d02b4d121d3fd328cb08b5531fcacdabf8a",
    slug="cyber-drone-flight-004",
    title="Cyber Drone Canyon Flight",
    source_model="Sora",
    source_models=["Sora", "OpenAI"],
    normalized_model="sora",
    categories=["Video", "Future"],
    tags=["drone", "fpv", "cyberpunk"],
    author={
        "id": "u_drone",
        "name": "Drone Pilot",
        "username": "drone_pilot",
        "profileUrl": "https://youmind.com/u/drone_pilot",
        "avatarUrl": None,
        "verified": False,
    },
    media=[
        AdapterMediaItem(
            media_key="ym_sora_004_vid_0",
            role="video",
            position=0,
            remote_url="https://video.twimg.com/cyber_drone.mp4",
            status="ready",
            mapping_confidence="exact",
            staged_relative_path="media/ym_sora_004/drone.mp4",
            expected_mime="video/mp4",
            bytes=2097152,
            sha256="4b227777d4dd1fc61c6f884f48641d02b4d121d3fd328cb08b5531fcacdabf8a",
        )
    ],
    scraped_at="2026-11-11T12:15:00Z",
)
emitter_ym.emit_item(item_ym)
`

      const res = spawnSync(PYTHON_BIN, ["-c", pythonScript], {
        encoding: "utf-8",
        cwd: WORKSPACE_ROOT,
        env: {
          ...process.env,
          PYTHONPATH: WORKSPACE_ROOT,
          PYTHONSAFEPATH: "1",
          PYTHONUTF8: "1",
        },
        timeout: 8000,
      })

      expect(res.status).toBe(0)
      const lines = res.stdout.trim().split("\n").map((l) => l.trim()).filter(Boolean)
      expect(lines.length).toBe(4)

      // Validate each frame with AdapterOutputFrameSchema
      const frames = lines.map((line) => {
        const parsed = JSON.parse(line)
        return AdapterOutputFrameSchema.parse(parsed)
      })

      // Frame 1: MeiGen item
      expect(frames[0].type).toBe("item")
      if (frames[0].type === "item") {
        expect(frames[0].source).toBe("meigen")
        expect(frames[0].item.sourceIdentity).toBe("mg_art_001")
        expect(frames[0].item.normalizedType).toBe("image")
        expect(frames[0].item.normalizedModel).toBe("midjourney")
        expect(frames[0].item.media.length).toBe(1)
        expect(frames[0].item.media[0].role).toBe("image")
        expect(frames[0].item.media[0].status).toBe("ready")
      }

      // Frame 2: PromptHero item
      expect(frames[1].type).toBe("item")
      if (frames[1].type === "item") {
        expect(frames[1].source).toBe("prompthero")
        expect(frames[1].item.sourceIdentity).toBe("ph_synth_002")
        expect(frames[1].item.normalizedType).toBe("image")
        expect(frames[1].item.normalizedModel).toBe("stable-diffusion")
        expect(frames[1].item.author?.username).toBe("cyber_hero")
        expect(frames[1].item.media.length).toBe(1)
      }

      // Frame 3: prompts.chat item
      expect(frames[2].type).toBe("item")
      if (frames[2].type === "item") {
        expect(frames[2].source).toBe("prompts-chat")
        expect(frames[2].item.sourceIdentity).toBe("chat_linux_term_003")
        expect(frames[2].item.normalizedType).toBe("text")
        expect(frames[2].item.normalizedModel).toBe("chatgpt")
        expect(frames[2].item.media.length).toBe(0)
      }

      // Frame 4: YouMind item
      expect(frames[3].type).toBe("item")
      if (frames[3].type === "item") {
        expect(frames[3].source).toBe("youmind")
        expect(frames[3].item.sourceIdentity).toBe("prompt:ym_sora_004")
        expect(frames[3].item.normalizedType).toBe("video")
        expect(frames[3].item.normalizedModel).toBe("sora")
        expect(frames[3].item.media.length).toBe(1)
        expect(frames[3].item.media[0].role).toBe("video")
      }
    })
  })
})
