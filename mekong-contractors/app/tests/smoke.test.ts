import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import React from "react";
import { describe, expect, it } from "vitest";
import HomePage from "@/app/page";
import RootLayout, { metadata } from "@/app/layout";
import nextConfig from "../next.config";

describe("Smoke Test — Mekong Contractors App", () => {
  it("renders HomePage component with title and description", () => {
    const page = HomePage();
    expect(page).toBeDefined();
    expect(page.type).toBe("main");

    const children = React.Children.toArray(page.props.children) as Array<
      React.ReactElement<{ children: React.ReactNode }>
    >;
    const [h1, p] = children;
    expect(h1.props.children).toBe("Nhà Thầu Miền Tây");
    expect(p.props.children).toContain("Đồng bằng sông Cửu Long");
  });

  it("exports root layout metadata with app branding", () => {
    expect(metadata.title).toBe("Nhà Thầu Miền Tây");
    expect(metadata.description).toContain("Đồng bằng sông Cửu Long");
  });

  it("renders RootLayout wrapping children in html and body", () => {
    const layout = RootLayout({
      children: React.createElement("div", { id: "test-content" }, "App Content"),
    });
    expect(layout).toBeDefined();
    expect(layout.type).toBe("html");
    expect(layout.props.lang).toBe("vi");
  });

  it("configures security headers in next.config.ts (SEC-03)", async () => {
    expect(nextConfig.headers).toBeDefined();
    if (nextConfig.headers) {
      const headerRules = await nextConfig.headers();
      expect(headerRules.length).toBeGreaterThan(0);
      const rootRule = headerRules.find((r) => r.source === "/:path*");
      expect(rootRule).toBeDefined();
      const headersMap = new Map(
        rootRule?.headers.map((h: { key: string; value: string }) => [h.key, h.value])
      );
      expect(headersMap.get("X-Frame-Options")).toBe("DENY");
      expect(headersMap.get("X-Content-Type-Options")).toBe("nosniff");
      expect(headersMap.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
      expect(headersMap.get("Content-Security-Policy")).toContain("frame-ancestors 'none'");
    }
  });

  it(
    "enforces fail-closed supply-chain security policy by blocking lifecycle scripts via .npmrc (SEC-A01)",
    () => {
      const appDir = fileURLToPath(new URL("..", import.meta.url));
      const realNpmrcPath = path.join(appDir, ".npmrc");
      expect(fs.existsSync(realNpmrcPath)).toBe(true);

      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "sec-a01-smoke-"));
      const markerFile = path.join(tmpDir, "marker.txt");
      const localPkgDir = path.join(tmpDir, "local-pkg");

      try {
        fs.mkdirSync(localPkgDir, { recursive: true });
        fs.copyFileSync(realNpmrcPath, path.join(tmpDir, ".npmrc"));

        const nodeMarkerCmd =
          'node -e "require(\'node:fs\').writeFileSync(process.env.TEST_MARKER_FILE, \'executed\')"';
        fs.writeFileSync(
          path.join(localPkgDir, "package.json"),
          JSON.stringify({
            name: "local-dep",
            version: "1.0.0",
            scripts: {
              preinstall: nodeMarkerCmd,
              install: nodeMarkerCmd,
              postinstall: nodeMarkerCmd,
            },
          })
        );

        fs.writeFileSync(
          path.join(tmpDir, "package.json"),
          JSON.stringify({
            name: "test-harness",
            version: "1.0.0",
            dependencies: {
              "local-dep": "file:./local-pkg",
            },
          })
        );

        const env = { ...process.env, TEST_MARKER_FILE: markerFile };

        // 1. Run npm install without --ignore-scripts flag (relies on copied .npmrc)
        const installResult = spawnSync("npm", ["install"], {
          cwd: tmpDir,
          env,
          encoding: "utf8",
        });
        expect(installResult.status).toBe(0);
        expect(fs.existsSync(markerFile)).toBe(false);

        // 2. Run npm ci without --ignore-scripts flag (relies on copied .npmrc)
        const ciResult = spawnSync("npm", ["ci"], {
          cwd: tmpDir,
          env,
          encoding: "utf8",
        });
        expect(ciResult.status).toBe(0);
        expect(fs.existsSync(markerFile)).toBe(false);
      } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      }
    },
    30000
  );
});
