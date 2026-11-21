"use client";

import * as React from "react";
import Link from "next/link";
import { useDemo } from "@/lib/demo-provider";
import { publishedPostsOf } from "@/lib/queries";
import { Badge } from "@/components/ui/badge";
import { FavoriteButton } from "@/components/contractors/favorite-button";
import { PostCard } from "@/components/contractors/post-card";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";

export default function ContractorDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = React.use(params);
  const { state, ready } = useDemo();

  if (!ready) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-48 rounded-control" />
        <Skeleton className="h-48 w-full rounded-card" />
        <Skeleton className="h-64 w-full rounded-card" />
      </div>
    );
  }

  const contractor = state.contractors.find((c) => c.id === id);

  // Missing or non-approved contractor shows "Không tìm thấy nhà thầu" without leaking the hidden profile
  if (!contractor || contractor.approval !== "approved") {
    return (
      <div className="py-8">
        <EmptyState
          title="Không tìm thấy nhà thầu"
          description="Nhà thầu bạn đang tìm kiếm không tồn tại hoặc hiện không khả dụng trên hệ thống."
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

  const posts = publishedPostsOf(state, contractor.id);

  return (
    <div className="space-y-8">
      {/* Breadcrumb / Back link */}
      <div>
        <Link
          href="/contractors"
          className="inline-flex min-h-[44px] items-center text-sm font-medium text-action-primary hover:text-action-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring rounded-control px-2"
        >
          ← Quay lại danh sách nhà thầu
        </Link>
      </div>

      {/* Contractor Profile Card */}
      <section
        aria-label="Thông tin hồ sơ nhà thầu"
        className="rounded-card border border-border-subtle bg-surface-default p-6 shadow-xs sm:p-8"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              {/* Admin approval badge */}
              <Badge tone="info">Nhà thầu được Admin duyệt</Badge>
              <span className="text-xs font-medium text-text-secondary">
                Khu vực:{" "}
                <strong className="text-text-primary">{contractor.area}</strong>
              </span>
            </div>

            <h1 className="mt-3 text-2xl font-bold text-text-primary sm:text-3xl">
              {contractor.name}
            </h1>

            <p className="mt-3 text-base leading-relaxed text-text-secondary max-w-2xl">
              {contractor.summary}
            </p>

            {contractor.services.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2">
                {contractor.services.map((service) => (
                  <Badge key={service} tone="neutral">
                    {service}
                  </Badge>
                ))}
              </div>
            )}
          </div>

          <div className="flex flex-col sm:items-end gap-3 pt-2">
            <FavoriteButton contractorId={contractor.id} />
          </div>
        </div>

        {/* Contact actions */}
        <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-border-subtle pt-6">
          <a
            href={`tel:${contractor.phone}`}
            className="inline-flex min-h-[44px] items-center justify-center rounded-control bg-action-primary px-5 py-2.5 text-base font-medium text-action-primary-text transition-colors hover:bg-action-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring focus-visible:ring-offset-2"
          >
            Gọi điện thoại: {contractor.phone}
          </a>

          <a
            href={contractor.zaloUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center justify-center rounded-control border border-border-control bg-surface-default px-5 py-2.5 text-base font-medium text-text-primary transition-colors hover:bg-surface-page hover:border-action-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring focus-visible:ring-offset-2"
          >
            Nhắn qua Zalo
          </a>
        </div>
      </section>

      {/* Showcase Posts */}
      <section aria-labelledby="showcase-posts-title" className="space-y-4">
        <div className="flex items-center justify-between">
          <h2
            id="showcase-posts-title"
            className="text-xl font-bold text-text-primary sm:text-2xl"
          >
            Công trình tiêu biểu ({posts.length})
          </h2>
        </div>

        {posts.length === 0 ? (
          <EmptyState
            title="Chưa có công trình nào"
            description="Nhà thầu chưa đăng bài viết công trình nào trên trang cá nhân."
          />
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {posts.map((post) => (
              <PostCard key={post.id} post={post} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
