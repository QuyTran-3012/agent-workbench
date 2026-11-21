"use client";

import * as React from "react";
import Link from "next/link";
import { useDemo } from "@/lib/demo-provider";
import { commentsOf, verificationBadgeFor } from "@/lib/queries";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { MediaGallery } from "@/components/media/media-gallery";
import { VerificationBadge } from "@/components/posts/verification-badge";
import { CommentCard } from "@/components/posts/comment-card";
import { CommentForm } from "@/components/posts/comment-form";

export default function PostDetailPage({
  params,
}: {
  params: Promise<{ id: string; postId: string }>;
}) {
  const { id, postId } = React.use(params);
  const { state, account, ready } = useDemo();

  if (!ready) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-48 rounded-control" />
        <Skeleton className="h-64 w-full rounded-card" />
        <Skeleton className="h-48 w-full rounded-card" />
      </div>
    );
  }

  const contractor = state.contractors.find((c) => c.id === id);
  if (!contractor || contractor.approval !== "approved") {
    return (
      <div className="py-8">
        <EmptyState
          title="Không tìm thấy bài viết"
          description="Nhà thầu này không tồn tại hoặc hiện không khả dụng trên hệ thống."
          action={
            <Link
              href="/contractors"
              className="inline-flex min-h-[44px] items-center justify-center rounded-control bg-action-primary px-4 py-2 text-sm font-medium text-action-primary-text transition-colors hover:bg-action-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring focus-visible:ring-offset-2"
            >
              Quay lại danh sách nhà thầu
            </Link>
          }
        />
      </div>
    );
  }

  const post = state.posts.find(
    (p) => p.id === postId && p.contractorId === id
  );
  if (!post) {
    return (
      <div className="py-8">
        <EmptyState
          title="Không tìm thấy bài viết"
          description="Bài viết bạn đang tìm kiếm không tồn tại hoặc đã bị xóa."
          action={
            <Link
              href={`/contractors/${contractor.id}`}
              className="inline-flex min-h-[44px] items-center justify-center rounded-control bg-action-primary px-4 py-2 text-sm font-medium text-action-primary-text transition-colors hover:bg-action-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring focus-visible:ring-offset-2"
            >
              Quay lại hồ sơ nhà thầu
            </Link>
          }
        />
      </div>
    );
  }

  const verifyStatus = verificationBadgeFor(state, post.id);
  const comments = commentsOf(state, post.id);

  // Check if post has a pending verification request
  const pendingVerification = state.verifications.find(
    (v) => v.postId === post.id && v.status === "pending"
  );

  const verificationHref = pendingVerification
    ? account?.role === "customer"
      ? `/customer/verifications/${pendingVerification.id}`
      : `/sign-in?returnTo=${encodeURIComponent(`/customer/verifications/${pendingVerification.id}`)}`
    : null;

  return (
    <div className="space-y-8">
      {/* Back link */}
      <div>
        <Link
          href={`/contractors/${contractor.id}`}
          className="inline-flex min-h-[44px] items-center text-sm font-medium text-action-primary hover:text-action-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring rounded-control px-2"
        >
          ← Quay lại hồ sơ {contractor.name}
        </Link>
      </div>

      {/* Post header and content */}
      <article className="rounded-card border border-border-subtle bg-surface-default p-6 shadow-xs sm:p-8 space-y-6">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-3">
            {/* Publication badge */}
            <Badge tone="neutral">Đã xuất bản</Badge>

            {/* Project verification badge */}
            <VerificationBadge state={verifyStatus} />

            <span className="text-xs font-medium text-text-secondary">
              Nhà thầu: <strong className="text-text-primary">{contractor.name}</strong> ({contractor.area})
            </span>

            <span className="text-xs text-text-secondary">
              • Phiên bản #{post.revision}
            </span>
          </div>

          <h1 className="text-2xl font-bold text-text-primary sm:text-3xl">
            {post.title}
          </h1>

          <p className="mt-4 text-base leading-relaxed text-text-primary whitespace-pre-wrap">
            {post.detail}
          </p>
        </div>

        {/* Media gallery */}
        <MediaGallery media={post.media} />

        {/* Verification invitation banner if pending request exists */}
        {pendingVerification && verificationHref && (
          <div className="rounded-card border border-status-info-text/30 bg-status-info-bg p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h4 className="text-sm font-semibold text-status-info-text">
                Xác nhận công trình từ chủ nhà
              </h4>
              <p className="text-xs text-text-secondary mt-0.5">
                Bài viết này đang có đề nghị xác thực từ chủ nhà thực tế của công trình.
              </p>
            </div>
            <Link
              href={verificationHref}
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-control bg-action-primary px-4 py-2 text-sm font-medium text-action-primary-text transition-colors hover:bg-action-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring"
            >
              Tôi được mời xác thực công trình này →
            </Link>
          </div>
        )}
      </article>

      {/* Comments section */}
      <section aria-label="Bình luận công trình" className="space-y-6">
        <h2 className="text-xl font-bold text-text-primary">
          Bình luận ({comments.length})
        </h2>

        {comments.length === 0 ? (
          <EmptyState
            title="Chưa có bình luận nào"
            description="Hãy là người đầu tiên chia sẻ cảm nhận hoặc đặt câu hỏi về công trình này."
          />
        ) : (
          <div className="space-y-4">
            {comments.map((comment) => (
              <CommentCard key={comment.id} comment={comment} />
            ))}
          </div>
        )}

        {/* Comment form */}
        <CommentForm postId={post.id} />
      </section>
    </div>
  );
}
