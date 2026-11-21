"use client";

import * as React from "react";
import Link from "next/link";
import type { Post } from "@/lib/types";
import { useDemo } from "@/lib/demo-provider";
import { verificationBadgeFor } from "@/lib/queries";
import { Badge } from "@/components/ui/badge";

export interface PostCardProps {
  post: Post;
}

export function PostCard({ post }: PostCardProps) {
  const { state } = useDemo();
  const verifyStatus = verificationBadgeFor(state, post.id);

  const imagesCount = post.media.filter((m) => m.kind === "image").length;
  const videosCount = post.media.filter((m) => m.kind === "video").length;

  return (
    <article className="group flex flex-col justify-between rounded-card border border-border-subtle bg-surface-default p-5 shadow-xs transition-colors hover:border-action-primary">
      <div>
        <div className="flex flex-wrap items-center gap-2 mb-3">
          {/* Publication status badge */}
          <Badge tone="neutral">Đã xuất bản</Badge>

          {/* Project verification badge (distinct from publication & admin approval) */}
          {verifyStatus === "verified" && (
            <Badge tone="success">Công trình được khách xác nhận</Badge>
          )}
          {verifyStatus === "needs-reverify" && (
            <Badge tone="warning">Cần xác nhận lại</Badge>
          )}
        </div>

        <h3 className="text-lg font-semibold text-text-primary group-hover:text-action-primary transition-colors">
          <Link
            href={`/contractors/${post.contractorId}/posts/${post.id}`}
            className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring rounded-control"
          >
            {post.title}
          </Link>
        </h3>

        <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-text-secondary">
          {post.detail}
        </p>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between border-t border-border-subtle pt-4 text-xs text-text-secondary">
        <div className="flex items-center gap-3">
          <span>{imagesCount} ảnh</span>
          {videosCount > 0 && <span>• {videosCount} video</span>}
        </div>
        <Link
          href={`/contractors/${post.contractorId}/posts/${post.id}`}
          className="inline-flex min-h-[44px] items-center text-sm font-medium text-action-primary hover:text-action-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring rounded-control px-2"
        >
          Xem chi tiết →
        </Link>
      </div>
    </article>
  );
}
