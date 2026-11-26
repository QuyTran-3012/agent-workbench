import {
  test as base,
  type Browser,
  type BrowserContext,
  type Page,
} from "@playwright/test";

export type RoleKey =
  | "guest"
  | "customer"
  | "contractor_approved"
  | "contractor_pending"
  | "contractor_suspended"
  | "admin";

export type ContractorStatus = "pending" | "approved" | "suspended";

export interface RoleFixtureIdentity {
  key: RoleKey;
  userRole: "guest" | "customer" | "contractor" | "admin";
  userId: string | null;
  email: string | null;
  name: string;
  contractorStatus?: ContractorStatus;
  contractorSlug?: string;
}

export const ROLE_FIXTURES: Record<RoleKey, RoleFixtureIdentity> = {
  guest: {
    key: "guest",
    userRole: "guest",
    userId: null,
    email: null,
    name: "Khách vãng lai",
  },
  customer: {
    key: "customer",
    userRole: "customer",
    userId: "fixture-customer-001",
    email: "customer.fixture@mekong-test.local",
    name: "Khách hàng Mẫu",
  },
  contractor_approved: {
    key: "contractor_approved",
    userRole: "contractor",
    userId: "fixture-contractor-approved-001",
    email: "contractor.approved@mekong-test.local",
    name: "Nhà thầu Cần Thơ (Đã duyệt)",
    contractorStatus: "approved",
    contractorSlug: "nha-thau-can-tho-mau",
  },
  contractor_pending: {
    key: "contractor_pending",
    userRole: "contractor",
    userId: "fixture-contractor-pending-001",
    email: "contractor.pending@mekong-test.local",
    name: "Nhà thầu An Giang (Chờ duyệt)",
    contractorStatus: "pending",
    contractorSlug: "nha-thau-an-giang-cho-duyet",
  },
  contractor_suspended: {
    key: "contractor_suspended",
    userRole: "contractor",
    userId: "fixture-contractor-suspended-001",
    email: "contractor.suspended@mekong-test.local",
    name: "Nhà thầu Vĩnh Long (Bị khóa)",
    contractorStatus: "suspended",
    contractorSlug: "nha-thau-vinh-long-bi-khoa",
  },
  admin: {
    key: "admin",
    userRole: "admin",
    userId: "fixture-admin-001",
    email: "admin.fixture@mekong-test.local",
    name: "Quản trị viên Mekong",
  },
};

export interface RoleFixtures {
  roleFixtures: typeof ROLE_FIXTURES;
  guestContext: BrowserContext;
  guestPage: Page;
  customerContext: BrowserContext;
  customerPage: Page;
  contractorContext: BrowserContext;
  contractorPage: Page;
  pendingContractorContext: BrowserContext;
  pendingContractorPage: Page;
  suspendedContractorContext: BrowserContext;
  suspendedContractorPage: Page;
  adminContext: BrowserContext;
  adminPage: Page;
}

async function createRoleContext(
  browser: Browser,
  identity: RoleFixtureIdentity
): Promise<BrowserContext> {
  const context = await browser.newContext({
    extraHTTPHeaders: {
      "x-mekong-test-role": identity.key,
    },
  });
  return context;
}

export const test = base.extend<RoleFixtures>({
  roleFixtures: async ({}, applyFixture) => {
    await applyFixture(ROLE_FIXTURES);
  },

  guestContext: async ({ browser }, applyFixture) => {
    const context = await createRoleContext(browser, ROLE_FIXTURES.guest);
    await applyFixture(context);
    await context.close();
  },
  guestPage: async ({ guestContext }, applyFixture) => {
    const page = await guestContext.newPage();
    await applyFixture(page);
  },

  customerContext: async ({ browser }, applyFixture) => {
    const context = await createRoleContext(browser, ROLE_FIXTURES.customer);
    await applyFixture(context);
    await context.close();
  },
  customerPage: async ({ customerContext }, applyFixture) => {
    const page = await customerContext.newPage();
    await applyFixture(page);
  },

  contractorContext: async ({ browser }, applyFixture) => {
    const context = await createRoleContext(
      browser,
      ROLE_FIXTURES.contractor_approved
    );
    await applyFixture(context);
    await context.close();
  },
  contractorPage: async ({ contractorContext }, applyFixture) => {
    const page = await contractorContext.newPage();
    await applyFixture(page);
  },

  pendingContractorContext: async ({ browser }, applyFixture) => {
    const context = await createRoleContext(
      browser,
      ROLE_FIXTURES.contractor_pending
    );
    await applyFixture(context);
    await context.close();
  },
  pendingContractorPage: async ({ pendingContractorContext }, applyFixture) => {
    const page = await pendingContractorContext.newPage();
    await applyFixture(page);
  },

  suspendedContractorContext: async ({ browser }, applyFixture) => {
    const context = await createRoleContext(
      browser,
      ROLE_FIXTURES.contractor_suspended
    );
    await applyFixture(context);
    await context.close();
  },
  suspendedContractorPage: async (
    { suspendedContractorContext },
    applyFixture
  ) => {
    const page = await suspendedContractorContext.newPage();
    await applyFixture(page);
  },

  adminContext: async ({ browser }, applyFixture) => {
    const context = await createRoleContext(browser, ROLE_FIXTURES.admin);
    await applyFixture(context);
    await context.close();
  },
  adminPage: async ({ adminContext }, applyFixture) => {
    const page = await adminContext.newPage();
    await applyFixture(page);
  },
});

export { expect } from "@playwright/test";
