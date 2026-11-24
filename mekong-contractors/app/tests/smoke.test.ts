import { spawnSync } from "node:child_process";
import React from "react";
import { describe, expect, it } from "vitest";
import HomePage from "@/app/page";
import RootLayout, { metadata } from "@/app/layout";
import nextConfig from "../next.config";
import pkg from "../package.json";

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

  it("enforces fail-closed supply-chain security policy by blocking unshielded install (SEC-A01)", () => {
    expect(pkg.packageManager).toBe("npm@10.9.9");
    expect(pkg.scripts["ci:clean"]).toBe("npm ci --ignore-scripts");
    expect(pkg.scripts["install:clean"]).toBe("npm ci --ignore-scripts");
    expect(pkg.scripts.preinstall).toBeDefined();
    expect(pkg.scripts.preinstall).toContain("SEC-A01");

    // Runtime behavioral verification: executing preinstall actively rejects execution with status 1
    const result = spawnSync(pkg.scripts.preinstall, {
      shell: true,
      encoding: "utf8",
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("SEC-A01");
  });
});
