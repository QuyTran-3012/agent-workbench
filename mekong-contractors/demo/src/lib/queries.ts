import type {
  Comment,
  Contractor,
  DemoAccount,
  DemoState,
  Post,
  VerificationRequest,
} from "./types";

export function publicContractors(state: DemoState): Contractor[] {
  return state.contractors.filter((c) => c.approval === "approved");
}

function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .trim();
}

export function filterContractors(
  list: Contractor[],
  f: { query: string; area: string; service: string }
): Contractor[] {
  const queryTrimmed = f.query ? f.query.trim() : "";
  const areaTrimmed = f.area ? f.area.trim().toLowerCase() : "";
  const serviceTrimmed = f.service ? f.service.trim().toLowerCase() : "";

  const queryNormalized = queryTrimmed ? normalizeText(queryTrimmed) : "";

  return list.filter((c) => {
    if (areaTrimmed && c.area.trim().toLowerCase() !== areaTrimmed) {
      return false;
    }

    if (
      serviceTrimmed &&
      !c.services.some((s) => s.trim().toLowerCase() === serviceTrimmed)
    ) {
      return false;
    }

    if (queryNormalized) {
      const nameNormalized = normalizeText(c.name);
      const summaryNormalized = normalizeText(c.summary || "");
      if (
        !nameNormalized.includes(queryNormalized) &&
        !summaryNormalized.includes(queryNormalized)
      ) {
        return false;
      }
    }

    return true;
  });
}

export function publishedPostsOf(
  state: DemoState,
  contractorId: string
): Post[] {
  const contractor = state.contractors.find((c) => c.id === contractorId);
  if (!contractor || contractor.approval !== "approved") {
    return [];
  }

  return state.posts.filter((p) => p.contractorId === contractorId);
}

export function commentsOf(state: DemoState, postId: string): Comment[] {
  return state.comments
    .filter((c) => c.postId === postId)
    .sort(
      (a, b) =>
        new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );
}

export function verificationBadgeFor(
  state: DemoState,
  postId: string
): "verified" | "needs-reverify" | "none" {
  const post = state.posts.find((p) => p.id === postId);
  if (!post) {
    return "none";
  }

  const postVerifications = state.verifications.filter(
    (v) => v.postId === postId
  );

  const hasConfirmedCurrent = postVerifications.some(
    (v) => v.status === "confirmed" && v.revision === post.revision
  );
  if (hasConfirmedCurrent) {
    return "verified";
  }

  const hasConfirmedOutdated = postVerifications.some(
    (v) => v.status === "confirmed" && v.revision !== post.revision
  );
  if (hasConfirmedOutdated) {
    return "needs-reverify";
  }

  return "none";
}

export function favoritesOf(
  state: DemoState,
  accountId: string
): { contractor: Contractor; available: boolean }[] {
  const ids = state.favoritesByAccount[accountId] ?? [];
  const result: { contractor: Contractor; available: boolean }[] = [];

  for (const id of ids) {
    const contractor = state.contractors.find((c) => c.id === id);
    if (contractor) {
      result.push({
        contractor,
        available: contractor.approval === "approved",
      });
    }
  }

  return result;
}

export function verificationsOf(
  state: DemoState,
  customerId: string
): VerificationRequest[] {
  return state.verifications.filter((v) => v.customerId === customerId);
}

export function contractorAreaAccess(
  account: DemoAccount | null,
  state: DemoState
):
  | { allowed: true; contractor: Contractor }
  | {
      allowed: false;
      reason: "signed-out" | "wrong-role" | "pending" | "suspended";
    } {
  if (!account) {
    return { allowed: false, reason: "signed-out" };
  }

  if (account.role !== "contractor" || !account.contractorId) {
    return { allowed: false, reason: "wrong-role" };
  }

  const contractor = state.contractors.find(
    (c) => c.id === account.contractorId
  );
  if (!contractor) {
    return { allowed: false, reason: "wrong-role" };
  }

  if (contractor.approval === "pending") {
    return { allowed: false, reason: "pending" };
  }

  if (contractor.approval === "suspended") {
    return { allowed: false, reason: "suspended" };
  }

  return { allowed: true, contractor };
}
