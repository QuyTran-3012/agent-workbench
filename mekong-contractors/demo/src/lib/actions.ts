import { checkMediaLimit } from "./media-limits";
import type {
  ApprovalStatus,
  Comment,
  DemoState,
  MediaItem,
  Post,
} from "./types";

export type ActionError =
  | "EMPTY_TEXT"
  | "MEDIA_LIMIT"
  | "NOT_FOUND"
  | "NOT_ALLOWED"
  | "REVISION_CHANGED"
  | "ALREADY_ANSWERED";

export type ActionResult =
  | { ok: true; state: DemoState }
  | { ok: false; error: ActionError; message: string };

export function addComment(
  state: DemoState,
  input: {
    id: string;
    postId: string;
    author: string;
    text: string;
    media: MediaItem[];
    createdAt: string;
  }
): ActionResult {
  const trimmedText = input.text.trim();
  if (!trimmedText) {
    return {
      ok: false,
      error: "EMPTY_TEXT",
      message: "Nội dung bình luận không được để trống.",
    };
  }

  const postExists = state.posts.some((p) => p.id === input.postId);
  if (!postExists) {
    return {
      ok: false,
      error: "NOT_FOUND",
      message: "Không tìm thấy bài viết.",
    };
  }

  const mediaCheck = checkMediaLimit(
    "comment",
    input.media.map((m) => m.kind)
  );
  if (!mediaCheck.ok) {
    return {
      ok: false,
      error: "MEDIA_LIMIT",
      message: mediaCheck.message,
    };
  }

  if (state.comments.some((c) => c.id === input.id)) {
    return { ok: true, state };
  }

  const newComment: Comment = {
    id: input.id,
    postId: input.postId,
    author: input.author.trim() || "Khách",
    text: trimmedText,
    media: [...input.media],
    createdAt: input.createdAt,
  };

  return {
    ok: true,
    state: {
      ...state,
      comments: [...state.comments, newComment],
    },
  };
}

export function addPost(
  state: DemoState,
  input: {
    id: string;
    contractorId: string;
    title: string;
    detail: string;
    media: MediaItem[];
    createdAt: string;
  }
): ActionResult {
  const trimmedTitle = input.title.trim();
  if (!trimmedTitle) {
    return {
      ok: false,
      error: "EMPTY_TEXT",
      message: "Tiêu đề bài viết không được để trống.",
    };
  }

  const contractor = state.contractors.find((c) => c.id === input.contractorId);
  if (!contractor) {
    return {
      ok: false,
      error: "NOT_FOUND",
      message: "Không tìm thấy nhà thầu.",
    };
  }

  if (contractor.approval !== "approved") {
    return {
      ok: false,
      error: "NOT_ALLOWED",
      message: "Chỉ nhà thầu đã được duyệt mới có thể đăng bài viết.",
    };
  }

  const mediaCheck = checkMediaLimit(
    "post",
    input.media.map((m) => m.kind)
  );
  if (!mediaCheck.ok) {
    return {
      ok: false,
      error: "MEDIA_LIMIT",
      message: mediaCheck.message,
    };
  }

  if (state.posts.some((p) => p.id === input.id)) {
    return { ok: true, state };
  }

  const newPost: Post = {
    id: input.id,
    contractorId: input.contractorId,
    title: trimmedTitle,
    detail: input.detail.trim(),
    media: [...input.media],
    revision: 1,
    createdAt: input.createdAt,
  };

  return {
    ok: true,
    state: {
      ...state,
      posts: [...state.posts, newPost],
    },
  };
}

export function addFavorite(
  state: DemoState,
  accountId: string,
  contractorId: string
): ActionResult {
  const contractorExists = state.contractors.some((c) => c.id === contractorId);
  if (!contractorExists) {
    return {
      ok: false,
      error: "NOT_FOUND",
      message: "Không tìm thấy nhà thầu.",
    };
  }

  const currentFavorites = state.favoritesByAccount[accountId] ?? [];
  if (currentFavorites.includes(contractorId)) {
    return { ok: true, state };
  }

  return {
    ok: true,
    state: {
      ...state,
      favoritesByAccount: {
        ...state.favoritesByAccount,
        [accountId]: [...currentFavorites, contractorId],
      },
    },
  };
}

export function removeFavorite(
  state: DemoState,
  accountId: string,
  contractorId: string
): ActionResult {
  const contractorExists = state.contractors.some((c) => c.id === contractorId);
  if (!contractorExists) {
    return {
      ok: false,
      error: "NOT_FOUND",
      message: "Không tìm thấy nhà thầu.",
    };
  }

  const currentFavorites = state.favoritesByAccount[accountId] ?? [];
  if (!currentFavorites.includes(contractorId)) {
    return { ok: true, state };
  }

  return {
    ok: true,
    state: {
      ...state,
      favoritesByAccount: {
        ...state.favoritesByAccount,
        [accountId]: currentFavorites.filter((id) => id !== contractorId),
      },
    },
  };
}

export function respondVerification(
  state: DemoState,
  input: {
    requestId: string;
    accountId: string;
    decision: "confirmed" | "declined";
  }
): ActionResult {
  const request = state.verifications.find((v) => v.id === input.requestId);
  if (!request) {
    return {
      ok: false,
      error: "NOT_FOUND",
      message: "Không tìm thấy yêu cầu xác thực.",
    };
  }

  if (request.customerId !== input.accountId) {
    return {
      ok: false,
      error: "NOT_ALLOWED",
      message: "Bạn không có quyền phản hồi yêu cầu xác thực này.",
    };
  }

  if (request.status !== "pending") {
    return {
      ok: false,
      error: "ALREADY_ANSWERED",
      message: "Yêu cầu xác thực này đã được phản hồi trước đó.",
    };
  }

  const post = state.posts.find((p) => p.id === request.postId);
  if (!post) {
    return {
      ok: false,
      error: "NOT_FOUND",
      message: "Không tìm thấy bài viết liên quan.",
    };
  }

  if (request.revision !== post.revision) {
    return {
      ok: false,
      error: "REVISION_CHANGED",
      message: "Bài viết đã được chỉnh sửa so với thời điểm gửi yêu cầu xác thực.",
    };
  }

  const updatedVerifications = state.verifications.map((v) =>
    v.id === input.requestId ? { ...v, status: input.decision } : v
  );

  return {
    ok: true,
    state: {
      ...state,
      verifications: updatedVerifications,
    },
  };
}

export function setContractorApproval(
  state: DemoState,
  contractorId: string,
  approval: ApprovalStatus
): DemoState {
  const updatedContractors = state.contractors.map((c) =>
    c.id === contractorId ? { ...c, approval } : c
  );

  return {
    ...state,
    contractors: updatedContractors,
  };
}
