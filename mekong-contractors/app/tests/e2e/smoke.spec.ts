import { expect, test } from "./fixtures/roles";

test.describe("Mekong Contractors — Browser Smoke & Role Fixtures", () => {
  test("renders the real Next.js home page with branding, Vietnamese locale, and zero runtime errors", async ({
    guestPage,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];
    const failedResponses: Array<{ url: string; status: number }> = [];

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
    guestPage.on("response", (res) => {
      if (res.status() >= 400 && !res.url().endsWith("/favicon.ico")) {
        failedResponses.push({ url: res.url(), status: res.status() });
      }
    });

    const response = await guestPage.goto("/");
    expect(response).not.toBeNull();
    expect(response?.status()).toBe(200);

    await expect(guestPage).toHaveTitle("Nhà Thầu Miền Tây");
    await expect(guestPage.locator("html")).toHaveAttribute("lang", "vi");
    await expect(guestPage.locator("h1")).toHaveText("Nhà Thầu Miền Tây");
    await expect(guestPage.locator("main p")).toContainText(
      "Đồng bằng sông Cửu Long"
    );

    const headers = response?.headers() ?? {};
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });

  test("renders without horizontal overflow on mobile viewport (360px)", async ({
    guestPage,
  }) => {
    await guestPage.setViewportSize({ width: 360, height: 800 });
    await guestPage.goto("/");

    const overflow = await guestPage.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));

    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth);
  });

  test("provides isolated browser contexts and distinct identities for every role fixture", async ({
    roleFixtures,
    guestPage,
    customerPage,
    contractorPage,
    pendingContractorPage,
    suspendedContractorPage,
    adminPage,
  }) => {
    expect(roleFixtures.guest.userRole).toBe("guest");
    expect(roleFixtures.guest.userId).toBeNull();
    expect(roleFixtures.customer.userRole).toBe("customer");
    expect(roleFixtures.contractor_approved.contractorStatus).toBe("approved");
    expect(roleFixtures.contractor_pending.contractorStatus).toBe("pending");
    expect(roleFixtures.contractor_suspended.contractorStatus).toBe("suspended");
    expect(roleFixtures.admin.userRole).toBe("admin");

    const rolePages = [
      { key: "guest", page: guestPage },
      { key: "customer", page: customerPage },
      { key: "contractor_approved", page: contractorPage },
      { key: "contractor_pending", page: pendingContractorPage },
      { key: "contractor_suspended", page: suspendedContractorPage },
      { key: "admin", page: adminPage },
    ] as const;

    for (const { key, page } of rolePages) {
      await page.goto("/");
      await expect(page.locator("h1")).toHaveText("Nhà Thầu Miền Tây");
      await page.evaluate((roleKey) => {
        window.localStorage.setItem("mekong-role-isolation-check", roleKey);
      }, key);
    }

    for (const { key, page } of rolePages) {
      const stored = await page.evaluate(() =>
        window.localStorage.getItem("mekong-role-isolation-check")
      );
      expect(stored).toBe(key);
    }
  });
});
