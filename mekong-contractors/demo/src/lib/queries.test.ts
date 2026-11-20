import { describe, expect, it } from "vitest";
import {
  commentsOf,
  contractorAreaAccess,
  favoritesOf,
  filterContractors,
  publicContractors,
  publishedPostsOf,
  verificationBadgeFor,
  verificationsOf,
} from "./queries";
import { setContractorApproval } from "./actions";
import { ACCOUNTS, createSeedState } from "../data/seed";

describe("queries", () => {
  describe("publicContractors", () => {
    it("returns only approved contractors initially (3 approved, excludes pending ct-moi)", () => {
      const state = createSeedState();
      const list = publicContractors(state);

      expect(list.length).toBe(3);
      expect(list.map((c) => c.id).sort()).toEqual(["ct-hoa", "ct-nam", "ct-tam"].sort());
      expect(list.some((c) => c.id === "ct-moi")).toBe(false);
    });

    it("excludes suspended contractor after setContractorApproval", () => {
      const state = createSeedState();
      const suspended = setContractorApproval(state, "ct-hoa", "suspended");
      const list = publicContractors(suspended);

      expect(list.length).toBe(2);
      expect(list.map((c) => c.id).sort()).toEqual(["ct-nam", "ct-tam"].sort());
      expect(list.some((c) => c.id === "ct-hoa")).toBe(false);
    });
  });

  describe("filterContractors", () => {
    it("returns all items when filter criteria are empty strings", () => {
      const state = createSeedState();
      const list = publicContractors(state);
      const filtered = filterContractors(list, { query: "", area: "", service: "" });
      expect(filtered.length).toBe(list.length);
    });

    it("filters by area exactly or ignoring whitespace", () => {
      const state = createSeedState();
      const list = publicContractors(state);
      const filtered = filterContractors(list, { query: "", area: "Cần Thơ", service: "" });

      expect(filtered.length).toBe(1);
      expect(filtered[0]?.id).toBe("ct-hoa");
    });

    it("filters by service", () => {
      const state = createSeedState();
      const list = publicContractors(state);
      const filtered = filterContractors(list, {
        query: "",
        area: "",
        service: "Xây nhà trọn gói",
      });

      expect(filtered.length).toBe(1);
      expect(filtered[0]?.id).toBe("ct-hoa");
    });

    it("filters by query matching name or summary case-insensitively and accent-insensitively", () => {
      const state = createSeedState();
      const list = publicContractors(state);

      // Accent-less query matching accented name "Hòa"
      const resHoa = filterContractors(list, { query: "hoa", area: "", service: "" });
      expect(resHoa.some((c) => c.id === "ct-hoa")).toBe(true);

      // Accented query matching "Hòa"
      const resHoaAccented = filterContractors(list, { query: "Hòa", area: "", service: "" });
      expect(resHoaAccented.some((c) => c.id === "ct-hoa")).toBe(true);

      // Query matching summary "bảo hành"
      const resBaoHanh = filterContractors(list, {
        query: "bao hanh",
        area: "",
        service: "",
      });
      expect(resBaoHanh.some((c) => c.id === "ct-hoa")).toBe(true);
    });
  });

  describe("publishedPostsOf", () => {
    it("returns posts of approved contractor", () => {
      const state = createSeedState();
      const posts = publishedPostsOf(state, "ct-hoa");
      expect(posts.length).toBe(2);
      expect(posts.map((p) => p.id).sort()).toEqual(["p1", "p2"].sort());
    });

    it("returns empty array for pending contractor", () => {
      const state = createSeedState();
      const posts = publishedPostsOf(state, "ct-moi");
      expect(posts).toEqual([]);
    });

    it("returns empty array for suspended contractor", () => {
      const state = createSeedState();
      const suspended = setContractorApproval(state, "ct-hoa", "suspended");
      const posts = publishedPostsOf(suspended, "ct-hoa");
      expect(posts).toEqual([]);
    });
  });

  describe("commentsOf", () => {
    it("returns comments sorted oldest to newest (createdAt asc)", () => {
      const state = createSeedState();
      const comments = commentsOf(state, "p1");
      expect(comments.length).toBe(2);
      expect(comments[0]?.id).toBe("c1");
      expect(comments[1]?.id).toBe("c2");
      expect(new Date(comments[0]!.createdAt).getTime()).toBeLessThan(
        new Date(comments[1]!.createdAt).getTime()
      );
    });

    it("returns empty array when post has no comments", () => {
      const state = createSeedState();
      const comments = commentsOf(state, "p2");
      expect(comments).toEqual([]);
    });
  });

  describe("verificationBadgeFor", () => {
    it("returns 'verified' when confirmed verification matches current post revision", () => {
      const state = createSeedState();
      // p1 is rev 1, v1 is rev 1 confirmed
      expect(verificationBadgeFor(state, "p1")).toBe("verified");
    });

    it("returns 'needs-reverify' when confirmed verification is on older revision", () => {
      const state = createSeedState();
      // p5 is rev 2, v4 is rev 1 confirmed
      expect(verificationBadgeFor(state, "p5")).toBe("needs-reverify");
    });

    it("returns 'none' when only pending verification exists", () => {
      const state = createSeedState();
      // p2 only has v2 (pending)
      expect(verificationBadgeFor(state, "p2")).toBe("none");
    });

    it("returns 'none' when declined or no verifications exist", () => {
      const state = createSeedState();
      // p4 has v3 (declined)
      expect(verificationBadgeFor(state, "p4")).toBe("none");
      // p3 has no verifications
      expect(verificationBadgeFor(state, "p3")).toBe("none");
    });
  });

  describe("favoritesOf", () => {
    it("returns favorites with available: true for approved contractor", () => {
      const state = createSeedState();
      // cus-lan has ct-hoa
      const favs = favoritesOf(state, "cus-lan");
      expect(favs.length).toBe(1);
      expect(favs[0]?.contractor.id).toBe("ct-hoa");
      expect(favs[0]?.available).toBe(true);
    });

    it("returns available: false when contractor is suspended", () => {
      const state = createSeedState();
      const suspended = setContractorApproval(state, "ct-hoa", "suspended");
      const favs = favoritesOf(suspended, "cus-lan");
      expect(favs.length).toBe(1);
      expect(favs[0]?.contractor.id).toBe("ct-hoa");
      expect(favs[0]?.available).toBe(false);
    });

    it("returns empty array for account with no favorites", () => {
      const state = createSeedState();
      const favs = favoritesOf(state, "cus-minh");
      expect(favs).toEqual([]);
    });
  });

  describe("verificationsOf", () => {
    it("returns verifications for given customerId", () => {
      const state = createSeedState();
      const cusLan = verificationsOf(state, "cus-lan");
      expect(cusLan.map((v) => v.id).sort()).toEqual(["v1", "v3"].sort());

      const cusMinh = verificationsOf(state, "cus-minh");
      expect(cusMinh.map((v) => v.id).sort()).toEqual(["v2", "v4"].sort());

      const unknown = verificationsOf(state, "unknown-id");
      expect(unknown).toEqual([]);
    });
  });

  describe("contractorAreaAccess", () => {
    it("returns signed-out when account is null", () => {
      const state = createSeedState();
      expect(contractorAreaAccess(null, state)).toEqual({
        allowed: false,
        reason: "signed-out",
      });
    });

    it("returns wrong-role for customer accounts", () => {
      const state = createSeedState();
      const cusLan = ACCOUNTS.find((a) => a.id === "cus-lan")!;
      expect(contractorAreaAccess(cusLan, state)).toEqual({
        allowed: false,
        reason: "wrong-role",
      });
    });

    it("returns wrong-role for admin accounts", () => {
      const state = createSeedState();
      const admin = ACCOUNTS.find((a) => a.id === "acc-admin")!;
      expect(contractorAreaAccess(admin, state)).toEqual({
        allowed: false,
        reason: "wrong-role",
      });
    });

    it("returns pending for contractor with pending approval (acc-moi)", () => {
      const state = createSeedState();
      const accMoi = ACCOUNTS.find((a) => a.id === "acc-moi")!;
      expect(contractorAreaAccess(accMoi, state)).toEqual({
        allowed: false,
        reason: "pending",
      });
    });

    it("returns suspended for suspended contractor", () => {
      const state = createSeedState();
      const suspended = setContractorApproval(state, "ct-hoa", "suspended");
      const accHoa = ACCOUNTS.find((a) => a.id === "acc-hoa")!;
      expect(contractorAreaAccess(accHoa, suspended)).toEqual({
        allowed: false,
        reason: "suspended",
      });
    });

    it("returns allowed for approved contractor (acc-hoa)", () => {
      const state = createSeedState();
      const accHoa = ACCOUNTS.find((a) => a.id === "acc-hoa")!;
      const access = contractorAreaAccess(accHoa, state);
      expect(access.allowed).toBe(true);
      if (access.allowed) {
        expect(access.contractor.id).toBe("ct-hoa");
      }
    });
  });
});
