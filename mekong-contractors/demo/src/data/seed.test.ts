import { describe, expect, it } from "vitest";
import { ACCOUNTS, createSeedState } from "./seed";
import type { MediaItem } from "../lib/types";

describe("seed data", () => {
  it("ACCOUNTS has exactly the 6 required account IDs", () => {
    const ids = ACCOUNTS.map((a) => a.id);
    expect(ids).toHaveLength(6);
    expect(ids).toEqual([
      "cus-lan",
      "cus-minh",
      "acc-hoa",
      "acc-nam",
      "acc-moi",
      "acc-admin",
    ]);

    const admin = ACCOUNTS.find((a) => a.id === "acc-admin");
    expect(admin?.role).toBe("admin");

    const customers = ACCOUNTS.filter((a) => a.role === "customer");
    expect(customers.map((c) => c.id)).toEqual(["cus-lan", "cus-minh"]);

    const contractors = ACCOUNTS.filter((a) => a.role === "contractor");
    expect(contractors.map((c) => c.id)).toEqual([
      "acc-hoa",
      "acc-nam",
      "acc-moi",
    ]);
    expect(contractors.find((c) => c.id === "acc-hoa")?.contractorId).toBe(
      "ct-hoa"
    );
    expect(contractors.find((c) => c.id === "acc-nam")?.contractorId).toBe(
      "ct-nam"
    );
    expect(contractors.find((c) => c.id === "acc-moi")?.contractorId).toBe(
      "ct-moi"
    );
  });

  it("contains 4 contractors with exactly 3 approved and ct-moi pending", () => {
    const state = createSeedState();
    expect(state.contractors).toHaveLength(4);

    const approved = state.contractors.filter((c) => c.approval === "approved");
    expect(approved).toHaveLength(3);

    const pending = state.contractors.filter((c) => c.approval === "pending");
    expect(pending).toHaveLength(1);
    expect(pending[0].id).toBe("ct-moi");

    // Check distinct areas and >= 2 services for approved
    const areas = new Set(approved.map((c) => c.area));
    expect(areas.size).toBe(3);
    for (const c of approved) {
      expect(c.services.length).toBeGreaterThanOrEqual(2);
    }
  });

  it("contains 6 posts (p1-p6) with p5 at revision 2, each obeying media quotas", () => {
    const state = createSeedState();
    expect(state.posts).toHaveLength(6);

    const postIds = state.posts.map((p) => p.id).sort();
    expect(postIds).toEqual(["p1", "p2", "p3", "p4", "p5", "p6"]);

    const p5 = state.posts.find((p) => p.id === "p5");
    expect(p5?.revision).toBe(2);

    for (const post of state.posts) {
      const imgCount = post.media.filter((m: MediaItem) => m.kind === "image").length;
      const vidCount = post.media.filter((m: MediaItem) => m.kind === "video").length;
      expect(imgCount).toBeLessThanOrEqual(10);
      expect(vidCount).toBeLessThanOrEqual(2);
    }
  });

  it("ensures every comment obeys media quotas (<= 5 images and <= 1 video)", () => {
    const state = createSeedState();
    expect(state.comments.length).toBeGreaterThanOrEqual(2);

    for (const comment of state.comments) {
      const imgCount = comment.media.filter((m: MediaItem) => m.kind === "image").length;
      const vidCount = comment.media.filter((m: MediaItem) => m.kind === "video").length;
      expect(imgCount).toBeLessThanOrEqual(5);
      expect(vidCount).toBeLessThanOrEqual(1);
    }
  });

  it("has valid foreign key references for all entities", () => {
    const state = createSeedState();
    const contractorIds = new Set(state.contractors.map((c) => c.id));
    const postIds = new Set(state.posts.map((p) => p.id));
    const customerIds = new Set(
      ACCOUNTS.filter((a) => a.role === "customer").map((a) => a.id)
    );

    // Posts reference existing contractorId
    for (const post of state.posts) {
      expect(contractorIds.has(post.contractorId)).toBe(true);
    }

    // Comments reference existing postId
    for (const comment of state.comments) {
      expect(postIds.has(comment.postId)).toBe(true);
    }

    // Verifications reference existing postId and customerId
    for (const v of state.verifications) {
      expect(postIds.has(v.postId)).toBe(true);
      expect(customerIds.has(v.customerId)).toBe(true);
    }

    // PublicProgress references existing contractorId
    for (const p of state.progress) {
      expect(contractorIds.has(p.contractorId)).toBe(true);
    }
  });

  it("has >= 1 verification of each status (pending, confirmed, declined) and a request pointing to p5 at revision 1", () => {
    const state = createSeedState();
    const statuses = new Set(state.verifications.map((v) => v.status));
    expect(statuses.has("pending")).toBe(true);
    expect(statuses.has("confirmed")).toBe(true);
    expect(statuses.has("declined")).toBe(true);

    const vForP5 = state.verifications.find(
      (v) => v.postId === "p5" && v.revision === 1
    );
    expect(vForP5).toBeDefined();
    expect(vForP5?.status).toBe("confirmed");
  });

  it("contains 2 demands (one new, one quoted with quoteTotal)", () => {
    const state = createSeedState();
    expect(state.demands).toHaveLength(2);

    const newDemand = state.demands.find((d) => d.status === "new");
    expect(newDemand).toBeDefined();

    const quotedDemand = state.demands.find((d) => d.status === "quoted");
    expect(quotedDemand).toBeDefined();
    expect(quotedDemand?.quoteTotal).toBeGreaterThan(0);
    expect(quotedDemand?.assignedContractorId).toBeDefined();
  });

  it("contains 2 public progress records with 4 milestones each and no prices", () => {
    const state = createSeedState();
    expect(state.progress).toHaveLength(2);

    for (const p of state.progress) {
      expect(p.milestones).toHaveLength(4);
      for (const m of p.milestones) {
        expect(m).toHaveProperty("id");
        expect(m).toHaveProperty("label");
        expect(m).toHaveProperty("date");
        expect(m).toHaveProperty("done");
        expect(m).toHaveProperty("note");
        // No price field
        expect((m as unknown as Record<string, unknown>).price).toBeUndefined();
        expect((m as unknown as Record<string, unknown>).cost).toBeUndefined();
        expect((m as unknown as Record<string, unknown>).amount).toBeUndefined();
      }
    }
  });

  it("createSeedState returns fresh independent state objects every call", () => {
    const state1 = createSeedState();
    const state2 = createSeedState();

    expect(state1).not.toBe(state2);
    expect(state1.contractors).not.toBe(state2.contractors);
    expect(state1.posts).not.toBe(state2.posts);
    expect(state1.comments).not.toBe(state2.comments);
    expect(state1.verifications).not.toBe(state2.verifications);
    expect(state1.progress).not.toBe(state2.progress);
    expect(state1.demands).not.toBe(state2.demands);
    expect(state1.favoritesByAccount).not.toBe(state2.favoritesByAccount);

    // Mutating state1 does not affect state2
    state1.contractors.pop();
    expect(state1.contractors.length).toBe(3);
    expect(state2.contractors.length).toBe(4);
  });
});
