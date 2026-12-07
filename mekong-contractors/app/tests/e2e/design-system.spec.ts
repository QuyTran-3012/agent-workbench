import { expect, test } from "./fixtures/roles";

test.describe("Mekong Contractors — Design System, Layout & Accessibility", () => {
  test("exposes 3-tier design tokens and typography on the real app", async ({
    guestPage,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    guestPage.on("console", (msg) => {
      if (msg.type() === "error") {
        const locUrl = msg.location()?.url ?? "";
        if (!locUrl.endsWith("/favicon.ico")) {
          consoleErrors.push(msg.text());
        }
      }
    });
    guestPage.on("pageerror", (err) => {
      pageErrors.push(err.message);
    });

    await guestPage.setViewportSize({ width: 1280, height: 800 });
    await guestPage.goto("/");

    const tokens = await guestPage.evaluate(() => {
      const root = getComputedStyle(document.documentElement);
      const body = getComputedStyle(document.body);
      return {
        surfacePage: root.getPropertyValue("--surface-page").trim().toUpperCase(),
        surfaceDefault: root
          .getPropertyValue("--surface-default")
          .trim()
          .toUpperCase(),
        textPrimary: root.getPropertyValue("--text-primary").trim().toUpperCase(),
        actionPrimaryBg: root
          .getPropertyValue("--action-primary-background")
          .trim()
          .toUpperCase(),
        publicBrandSurface: root
          .getPropertyValue("--public-brand-surface")
          .trim()
          .toUpperCase(),
        publicAccentBg: root
          .getPropertyValue("--public-accent-background")
          .trim()
          .toUpperCase(),
        focusRing: root.getPropertyValue("--focus-ring").trim().toUpperCase(),
        radiusControl: root.getPropertyValue("--radius-control").trim(),
        radiusCard: root.getPropertyValue("--radius-card").trim(),
        bodyBg: body.backgroundColor,
        bodyColor: body.color,
        bodyFontSize: body.fontSize,
        bodyLineHeight: body.lineHeight,
      };
    });

    expect(tokens.surfacePage).toBe("#F8FAFC");
    expect(["#FFFFFF", "#FFF"]).toContain(tokens.surfaceDefault);
    expect(tokens.textPrimary).toBe("#0F172A");
    expect(tokens.actionPrimaryBg).toBe("#0F766E");
    expect(tokens.publicBrandSurface).toBe("#063C2A");
    expect(tokens.publicAccentBg).toBe("#F5AB3D");
    expect(tokens.focusRing).toBe("#0F766E");
    expect(tokens.radiusControl).toBe("8px");
    expect(tokens.radiusCard).toBe("12px");

    expect(tokens.bodyBg).toBe("rgb(248, 250, 252)");
    expect(tokens.bodyColor).toBe("rgb(15, 23, 42)");
    expect(tokens.bodyFontSize).toBe("16px");
    expect(tokens.bodyLineHeight).toBe("24px");

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test("renders desktop public header, <=5 primary nav links, and max-width 1280px container", async ({
    guestPage,
  }) => {
    await guestPage.setViewportSize({ width: 1280, height: 800 });
    await guestPage.goto("/");

    const header = guestPage.getByRole("banner");
    await expect(header).toBeVisible();
    await expect(header).toContainText("Nhà Thầu Miền Tây");

    const nav = header.getByRole("navigation", { name: "Điều hướng chính" });
    await expect(nav).toBeVisible();

    const navBg = await nav.evaluate(
      (el) => getComputedStyle(el).backgroundColor
    );
    expect(navBg).toBe("rgb(6, 60, 42)");

    const navLinks = nav.getByRole("link");
    const linkCount = await navLinks.count();
    expect(linkCount).toBeGreaterThanOrEqual(3);
    expect(linkCount).toBeLessThanOrEqual(5);

    const mobileMenuButton = guestPage.getByRole("button", {
      name: /Mở menu/i,
    });
    await expect(mobileMenuButton).toBeHidden();

    const layoutMetrics = await guestPage.evaluate(() => {
      const container = document.getElementById("main-content");
      return {
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
        containerMaxWidth: container
          ? getComputedStyle(container).maxWidth
          : null,
      };
    });

    expect(layoutMetrics.scrollWidth).toBeLessThanOrEqual(
      layoutMetrics.innerWidth
    );
    expect(layoutMetrics.containerMaxWidth).toBe("1280px");
  });

  test("renders mobile layout at 360px and 320px with >=44px menu button and accessible drawer", async ({
    guestPage,
  }) => {
    for (const width of [360, 320]) {
      await guestPage.setViewportSize({ width, height: 800 });
      await guestPage.goto("/");

      const overflow = await guestPage.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth);
    }

    await guestPage.setViewportSize({ width: 360, height: 800 });
    const menuButton = guestPage.getByRole("button", { name: /Mở menu/i });
    await expect(menuButton).toBeVisible();

    const box = await menuButton.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.height).toBeGreaterThanOrEqual(44);
    expect(box!.width).toBeGreaterThanOrEqual(44);

    await menuButton.click();

    const drawer = guestPage.getByRole("dialog", { name: /Menu điều hướng/i });
    await expect(drawer).toBeVisible();

    await guestPage.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
    await expect(menuButton).toBeFocused();
  });

  test("supports keyboard skip-to-content and visible focus rings without sticky overlap", async ({
    guestPage,
  }) => {
    await guestPage.setViewportSize({ width: 1280, height: 800 });
    await guestPage.goto("/");

    await guestPage.keyboard.press("Tab");
    const skipLink = guestPage.getByRole("link", {
      name: /Bỏ qua đến nội dung chính/i,
    });
    await expect(skipLink).toBeFocused();

    await guestPage.keyboard.press("Enter");
    const mainContent = guestPage.locator("#main-content");
    await expect(mainContent).toBeFocused();

    await guestPage.goto("/");
    await guestPage.keyboard.press("Tab");
    await guestPage.keyboard.press("Tab");

    const focusState = await guestPage.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el) return null;
      const styles = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      return {
        tagName: el.tagName,
        outlineStyle: styles.outlineStyle,
        boxShadow: styles.boxShadow,
        top: rect.top,
        bottom: rect.bottom,
      };
    });

    expect(focusState).not.toBeNull();
    expect(focusState!.top).toBeGreaterThanOrEqual(0);
    const hasVisibleFocus =
      focusState!.boxShadow !== "none" || focusState!.outlineStyle !== "none";
    expect(hasVisibleFocus).toBe(true);

    // Tab onto a primary-nav link on the dark brand surface and verify high-contrast focus ring
    await guestPage.keyboard.press("Tab");
    await guestPage.keyboard.press("Tab");
    const firstNavLink = guestPage
      .getByRole("navigation", { name: "Điều hướng chính" })
      .getByRole("link")
      .first();
    await expect(firstNavLink).toBeFocused();

    const navFocus = await firstNavLink.evaluate((el) => {
      const styles = getComputedStyle(el);
      return {
        outlineStyle: styles.outlineStyle,
        outlineColor: styles.outlineColor,
      };
    });
    expect(navFocus.outlineStyle).not.toBe("none");
    expect(navFocus.outlineColor).not.toBe("rgb(15, 118, 110)");
    expect(navFocus.outlineColor).toBe("rgb(255, 255, 255)");
  });
});
