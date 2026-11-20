"use client";

import * as React from "react";
import Link from "next/link";
import { useDemo } from "@/lib/demo-provider";
import { verificationBadgeFor } from "@/lib/queries";
import { countMedia } from "@/lib/media-limits";
import { VerificationBadge } from "@/components/posts/verification-badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Badge } from "@/components/ui/badge";

export default function ContractorPostsPage() {
  const { account, state } = useDemo();
  const contractor = state.contractors.find(
    (c) => c.id === account?.contractorId
  );

  if (!contractor) {
    return null;
  }

  // All posts belonging to this contractor
  const ownPosts = state.posts.filter((p) => p.contractorId === contractor.id);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-text-primary sm:text-3xl">
            Bài viết công trình
          </h1>
          <p className="text-sm text-text-secondary mt-1">
            Quản lý các bài viết công trình đã đăng và theo dõi trạng thái xác nhận từ khách hàng.
          </p>
        </div>

        <Link
          href="/contractor/posts/new"
          className="inline-flex min-h-[44px] items-center justify-center rounded-control bg-action-primary px-5 py-2.5 text-sm font-medium text-action-primary-text transition-colors hover:bg-action-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring focus-visible:ring-offset-2 shrink-0"
        >
          Đăng bài mới
        </Link>
      </div>

      {ownPosts.length === 0 ? (
        <EmptyState
          title="Chưa có bài viết công trình nào"
          description="Bạn chưa đăng bài viết nào. Hãy thêm công trình đầu tiên để giới thiệu năng lực thi công tới khách hàng."
          action={
            <Link
              href="/contractor/posts/new"
              className="inline-flex min-h-[44px] items-center justify-center rounded-control bg-action-primary px-5 py-2.5 text-sm font-medium text-action-primary-text transition-colors hover:bg-action-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring focus-visible:ring-offset-2"
            >
              Đăng bài mới
            </Link>
          }
        />
      ) : (
        <div className="space-y-4">
          {ownPosts.map((post) => {
            const badgeState = verificationBadgeFor(state, post.id);
            const { image, video } = countMedia(post.media.map((m) => m.kind));
            const confirmedCount = state.verifications.filter(
              (v) =>
                v.postId === post.id &&
                v.status === "confirmed" &&
                v.revision === post.revision
            ).length;

            const formattedDate = new Date(post.createdAt).toLocaleDateString(
              "vi-VN",
              {
                year: "numeric",
                month: "short",
                day: "numeric",
              }
            );

            return (
              <div
                key={post.id}
                className="flex flex-col justify-between gap-4 rounded-card border border-border-subtle bg-surface-default p-5 shadow-xs transition-shadow hover:shadow-sm"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <h3 className="text-lg font-bold text-text-primary">
                      {post.title}
                    </h3>

                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="neutral">Phiên bản: v{post.revision}</Badge>
                      <VerificationBadge state={badgeState} />
                    </div>
                  </div>

                  <p className="text-sm leading-relaxed text-text-secondary line-clamp-2">
                    {post.detail}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-3 text-xs text-text-secondary">
                  <div className="flex flex-wrap items-center gap-3">
                    <span>Ngày đăng: {formattedDate}</span>
                    <span>&middot;</span>
                    <span>
                      Tệp: {image} ảnh, {video} video
                    </span>
                    <span>&middot;</span>
                    <span className="font-medium text-text-primary">
                      {confirmedCount > 0
                        ? `${confirmedCount} lượt khách xác nhận`
                        : "Chưa có xác nhận của khách"}
                    </span>
                  </div>

                  <Link
                    href={`/contractors/${contractor.id}/posts/${post.id}`}
                    className="inline-flex min-h-[36px] items-center font-medium text-action-primary hover:text-action-primary-hover hover:underline"
                  >
                    Xem trên trang công khai &rarr;
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
