import React from "react";
import { describe, expect, it } from "vitest";
import HomePage from "@/app/page";
import RootLayout, { metadata } from "@/app/layout";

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
});
