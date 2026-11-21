import { describe, expect, it } from "vitest";
import {
  addComment,
  addFavorite,
  addPost,
  removeFavorite,
  respondVerification,
  setContractorApproval,
} from "./actions";
import { createSeedState } from "../data/seed";
import type { MediaItem } from "./types";

describe("actions", () => {
  describe("addComment", () => {
    it("rejects empty text or whitespace with EMPTY_TEXT", () => {
      const state = createSeedState();
      const res = addComment(state, {
        id: "c-test-1",
        postId: "p1",
        author: "Khách",
        text: "   ",
        media: [],
        createdAt: "2026-11-20T10:00:00Z",
      });

      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.error).toBe("EMPTY_TEXT");
      }
    });

    it("rejects 6 images with MEDIA_LIMIT and message containing '5 ảnh'", () => {
      const state = createSeedState();
      const media: MediaItem[] = Array.from({ length: 6 }, (_, i) => ({
        id: `m-${i}`,
        kind: "image",
        src: "/media/site-1.svg",
        alt: `Ảnh ${i}`,
      }));

      const res = addComment(state, {
        id: "c-test-2",
        postId: "p1",
        author: "Khách",
        text: "Bình luận nhiều ảnh",
        media,
        createdAt: "2026-11-20T10:00:00Z",
      });

      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.error).toBe("MEDIA_LIMIT");
        expect(res.message).toContain("5 ảnh");
      }
    });

    it("accepts 5 images + 1 video and adds comment to the target post", () => {
      const state = createSeedState();
      const initialCommentCount = state.comments.length;
      const initialP3Comments = state.comments.filter((c) => c.postId === "p3").length;

      const media: MediaItem[] = [
        ...Array.from({ length: 5 }, (_, i) => ({
          id: `m-img-${i}`,
          kind: "image" as const,
          src: "/media/site-1.svg",
          alt: `Ảnh ${i}`,
        })),
        {
          id: "m-vid-1",
          kind: "video" as const,
          src: "",
          poster: "/media/video-poster.svg",
          alt: "Video mẫu",
        },
      ];

      const res = addComment(state, {
        id: "c-test-ok",
        postId: "p1",
        author: "Khách",
        text: "Bình luận hợp lệ",
        media,
        createdAt: "2026-11-20T10:00:00Z",
      });

      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.state.comments.length).toBe(initialCommentCount + 1);
        const added = res.state.comments.find((c) => c.id === "c-test-ok");
        expect(added).toBeDefined();
        expect(added?.postId).toBe("p1");
        expect(added?.media.length).toBe(6);

        // Other posts comments count unchanged
        const p3Comments = res.state.comments.filter((c) => c.postId === "p3").length;
        expect(p3Comments).toBe(initialP3Comments);
      }
    });

    it("calling twice with the same id increments comment count only once", () => {
      const state = createSeedState();
      const input = {
        id: "c-test-idempotent",
        postId: "p1",
        author: "Khách",
        text: "Gửi trùng id",
        media: [],
        createdAt: "2026-11-20T10:00:00Z",
      };

      const res1 = addComment(state, input);
      expect(res1.ok).toBe(true);
      if (res1.ok) {
        const countAfterFirst = res1.state.comments.length;
        const res2 = addComment(res1.state, input);
        expect(res2.ok).toBe(true);
        if (res2.ok) {
          expect(res2.state.comments.length).toBe(countAfterFirst);
        }
      }
    });

    it("returns NOT_FOUND when postId does not exist", () => {
      const state = createSeedState();
      const res = addComment(state, {
        id: "c-test-notfound",
        postId: "post-khong-ton-tai",
        author: "Khách",
        text: "Bình luận bài không tồn tại",
        media: [],
        createdAt: "2026-11-20T10:00:00Z",
      });

      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.error).toBe("NOT_FOUND");
      }
    });

    it("does not mutate the input state", () => {
      const state = createSeedState();
      const stateBeforeJson = JSON.stringify(state);

      addComment(state, {
        id: "c-test-pure",
        postId: "p1",
        author: "Khách",
        text: "Kiểm tra tính thuần",
        media: [],
        createdAt: "2026-11-20T10:00:00Z",
      });

      expect(JSON.stringify(state)).toBe(stateBeforeJson);
    });
  });

  describe("addPost", () => {
    it("rejects 11 images with MEDIA_LIMIT and message containing '10 ảnh'", () => {
      const state = createSeedState();
      const media: MediaItem[] = Array.from({ length: 11 }, (_, i) => ({
        id: `m-post-${i}`,
        kind: "image",
        src: "/media/site-1.svg",
        alt: `Ảnh ${i}`,
      }));

      const res = addPost(state, {
        id: "p-test-limit",
        contractorId: "ct-hoa",
        title: "Bài viết quá nhiều ảnh",
        detail: "Chi tiết",
        media,
        createdAt: "2026-11-20T10:00:00Z",
      });

      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.error).toBe("MEDIA_LIMIT");
        expect(res.message).toContain("10 ảnh");
      }
    });

    it("accepts post with 10 images + 2 videos with revision: 1", () => {
      const state = createSeedState();
      const media: MediaItem[] = [
        ...Array.from({ length: 10 }, (_, i) => ({
          id: `m-img-${i}`,
          kind: "image" as const,
          src: "/media/site-1.svg",
          alt: `Ảnh ${i}`,
        })),
        {
          id: "m-vid-1",
          kind: "video" as const,
          src: "",
          poster: "/media/video-poster.svg",
          alt: "Video 1",
        },
        {
          id: "m-vid-2",
          kind: "video" as const,
          src: "",
          poster: "/media/video-poster.svg",
          alt: "Video 2",
        },
      ];

      const res = addPost(state, {
        id: "p-test-max",
        contractorId: "ct-hoa",
        title: "Công trình tiêu biểu 10 ảnh 2 video",
        detail: "Mô tả chi tiết công trình",
        media,
        createdAt: "2026-11-20T10:00:00Z",
      });

      expect(res.ok).toBe(true);
      if (res.ok) {
        const created = res.state.posts.find((p) => p.id === "p-test-max");
        expect(created).toBeDefined();
        expect(created?.revision).toBe(1);
        expect(created?.media.length).toBe(12);
      }
    });

    it("rejects post from pending contractor ct-moi with NOT_ALLOWED", () => {
      const state = createSeedState();
      const res = addPost(state, {
        id: "p-test-pending",
        contractorId: "ct-moi",
        title: "Bài viết của nhà thầu đang chờ duyệt",
        detail: "Mô tả",
        media: [],
        createdAt: "2026-11-20T10:00:00Z",
      });

      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.error).toBe("NOT_ALLOWED");
      }
    });

    it("rejects empty title with EMPTY_TEXT", () => {
      const state = createSeedState();
      const res = addPost(state, {
        id: "p-test-empty-title",
        contractorId: "ct-hoa",
        title: "    ",
        detail: "Mô tả",
        media: [],
        createdAt: "2026-11-20T10:00:00Z",
      });

      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.error).toBe("EMPTY_TEXT");
      }
    });

    it("does not duplicate post when called twice with same id", () => {
      const state = createSeedState();
      const input = {
        id: "p-test-idempotent",
        contractorId: "ct-hoa",
        title: "Bài viết gửi 2 lần",
        detail: "Chi tiết",
        media: [],
        createdAt: "2026-11-20T10:00:00Z",
      };

      const res1 = addPost(state, input);
      expect(res1.ok).toBe(true);
      if (res1.ok) {
        const countAfterFirst = res1.state.posts.length;
        const res2 = addPost(res1.state, input);
        expect(res2.ok).toBe(true);
        if (res2.ok) {
          expect(res2.state.posts.length).toBe(countAfterFirst);
        }
      }
    });

    it("returns NOT_FOUND if contractorId does not exist", () => {
      const state = createSeedState();
      const res = addPost(state, {
        id: "p-test-no-ct",
        contractorId: "ct-khong-ton-tai",
        title: "Tiêu đề",
        detail: "Mô tả",
        media: [],
        createdAt: "2026-11-20T10:00:00Z",
      });

      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.error).toBe("NOT_FOUND");
      }
    });

    it("does not mutate the input state", () => {
      const state = createSeedState();
      const stateBeforeJson = JSON.stringify(state);

      addPost(state, {
        id: "p-test-pure",
        contractorId: "ct-hoa",
        title: "Kiểm tra tính thuần",
        detail: "Chi tiết",
        media: [],
        createdAt: "2026-11-20T10:00:00Z",
      });

      expect(JSON.stringify(state)).toBe(stateBeforeJson);
    });
  });

  describe("addFavorite & removeFavorite", () => {
    it("addFavorite is idempotent when called twice with same pair", () => {
      const state = createSeedState();
      const res1 = addFavorite(state, "cus-lan", "ct-nam");
      expect(res1.ok).toBe(true);
      if (res1.ok) {
        const list1 = res1.state.favoritesByAccount["cus-lan"];
        expect(list1).toContain("ct-nam");

        const res2 = addFavorite(res1.state, "cus-lan", "ct-nam");
        expect(res2.ok).toBe(true);
        if (res2.ok) {
          const list2 = res2.state.favoritesByAccount["cus-lan"];
          expect(list2.filter((id) => id === "ct-nam").length).toBe(1);
        }
      }
    });

    it("adding favorite for cus-lan does not modify cus-minh favorites", () => {
      const state = createSeedState();
      const cusMinhBefore = state.favoritesByAccount["cus-minh"];

      const res = addFavorite(state, "cus-lan", "ct-tam");
      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.state.favoritesByAccount["cus-minh"]).toEqual(cusMinhBefore);
        expect(res.state.favoritesByAccount["cus-lan"]).toContain("ct-tam");
      }
    });

    it("addFavorite returns NOT_FOUND if contractor does not exist", () => {
      const state = createSeedState();
      const res = addFavorite(state, "cus-lan", "ct-khong-ton-tai");
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.error).toBe("NOT_FOUND");
      }
    });

    it("removeFavorite for an un-favorited item returns ok without changing list", () => {
      const state = createSeedState();
      const res = removeFavorite(state, "cus-lan", "ct-tam");
      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.state.favoritesByAccount["cus-lan"]).toEqual(
          state.favoritesByAccount["cus-lan"]
        );
      }
    });

    it("removeFavorite removes existing favorite item", () => {
      const state = createSeedState();
      // cus-lan has ct-hoa in seed
      expect(state.favoritesByAccount["cus-lan"]).toContain("ct-hoa");

      const res = removeFavorite(state, "cus-lan", "ct-hoa");
      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.state.favoritesByAccount["cus-lan"]).not.toContain("ct-hoa");
      }
    });

    it("removeFavorite returns NOT_FOUND if contractor does not exist", () => {
      const state = createSeedState();
      const res = removeFavorite(state, "cus-lan", "ct-khong-ton-tai");
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.error).toBe("NOT_FOUND");
      }
    });

    it("addFavorite and removeFavorite do not mutate original state", () => {
      const state = createSeedState();
      const stateBeforeJson = JSON.stringify(state);

      addFavorite(state, "cus-minh", "ct-hoa");
      expect(JSON.stringify(state)).toBe(stateBeforeJson);

      removeFavorite(state, "cus-lan", "ct-hoa");
      expect(JSON.stringify(state)).toBe(stateBeforeJson);
    });
  });

  describe("respondVerification", () => {
    it("allows owner to respond to pending request and updates only that request", () => {
      const state = createSeedState();
      // v2 in seed: customerId: "cus-minh", postId: "p2", revision: 1, status: "pending"
      const res = respondVerification(state, {
        requestId: "v2",
        accountId: "cus-minh",
        decision: "confirmed",
      });

      expect(res.ok).toBe(true);
      if (res.ok) {
        const v2 = res.state.verifications.find((v) => v.id === "v2");
        expect(v2?.status).toBe("confirmed");

        // Other verifications untouched
        const v1 = res.state.verifications.find((v) => v.id === "v1");
        expect(v1?.status).toBe("confirmed");
        const v3 = res.state.verifications.find((v) => v.id === "v3");
        expect(v3?.status).toBe("declined");
      }
    });

    it("rejects non-owner with NOT_ALLOWED", () => {
      const state = createSeedState();
      // v2 belongs to cus-minh, cus-lan attempts to respond
      const res = respondVerification(state, {
        requestId: "v2",
        accountId: "cus-lan",
        decision: "confirmed",
      });

      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.error).toBe("NOT_ALLOWED");
      }
    });

    it("rejects already answered request with ALREADY_ANSWERED", () => {
      const state = createSeedState();
      // v1 is already confirmed
      const resConfirmed = respondVerification(state, {
        requestId: "v1",
        accountId: "cus-lan",
        decision: "confirmed",
      });
      expect(resConfirmed.ok).toBe(false);
      if (!resConfirmed.ok) {
        expect(resConfirmed.error).toBe("ALREADY_ANSWERED");
      }

      // v3 is already declined
      const resDeclined = respondVerification(state, {
        requestId: "v3",
        accountId: "cus-lan",
        decision: "declined",
      });
      expect(resDeclined.ok).toBe(false);
      if (!resDeclined.ok) {
        expect(resDeclined.error).toBe("ALREADY_ANSWERED");
      }
    });

    it("rejects request when post revision has changed (REVISION_CHANGED)", () => {
      const state = createSeedState();
      // v4 points to p5 revision 1, but post p5 is revision 2
      // Let's create a pending request with mismatched revision to test
      const stateWithPendingOldRev = {
        ...state,
        verifications: [
          ...state.verifications,
          {
            id: "v-old-rev",
            postId: "p5",
            revision: 1, // p5 in seed is revision 2
            customerId: "cus-minh",
            status: "pending" as const,
          },
        ],
      };

      const res = respondVerification(stateWithPendingOldRev, {
        requestId: "v-old-rev",
        accountId: "cus-minh",
        decision: "confirmed",
      });

      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.error).toBe("REVISION_CHANGED");
      }
    });

    it("returns NOT_FOUND if request does not exist", () => {
      const state = createSeedState();
      const res = respondVerification(state, {
        requestId: "v-khong-ton-tai",
        accountId: "cus-lan",
        decision: "confirmed",
      });

      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.error).toBe("NOT_FOUND");
      }
    });

    it("does not mutate input state", () => {
      const state = createSeedState();
      const stateBeforeJson = JSON.stringify(state);

      respondVerification(state, {
        requestId: "v2",
        accountId: "cus-minh",
        decision: "confirmed",
      });

      expect(JSON.stringify(state)).toBe(stateBeforeJson);
    });
  });

  describe("setContractorApproval", () => {
    it("updates contractor approval status immutably", () => {
      const state = createSeedState();
      const stateBeforeJson = JSON.stringify(state);

      const next = setContractorApproval(state, "ct-moi", "approved");
      expect(JSON.stringify(state)).toBe(stateBeforeJson);

      const ctMoi = next.contractors.find((c) => c.id === "ct-moi");
      expect(ctMoi?.approval).toBe("approved");

      // Others unchanged
      const ctHoa = next.contractors.find((c) => c.id === "ct-hoa");
      expect(ctHoa?.approval).toBe("approved");
    });
  });
});
