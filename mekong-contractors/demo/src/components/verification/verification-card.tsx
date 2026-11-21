import * as React from "react";
import Link from "next/link";
import type { Contractor, Post, VerificationRequest } from "@/lib/types";
import { Badge } from "@/components/ui/badge";

export interface VerificationCardProps {
  request: VerificationRequest;
  post?: Post;
  contractor?: Contractor;
}

export function VerificationRequestCard({
  request,
  post,
  contractor,
}: VerificationCardProps) {
  const isPending = request.status === "pending";
  const isConfirmed = request.status === "confirmed";
  const isDeclined = request.status === "declined";

  // Check if post revision has changed since verification request was issued
  const isOutdated = Boolean(post && request.revision !== post.revision);

  return (
    <div className="flex flex-col justify-between gap-4 rounded-card border border-border-subtle bg-surface-default p-5 shadow-xs transition-shadow hover:shadow-sm">
      <div className="space-y-3">
        {/* Status header */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {isPending && <Badge tone="warning">Chờ phản hồi</Badge>}
            {isConfirmed && <Badge tone="success">Đã xác nhận</Badge>}
            {isDeclined && <Badge tone="danger">Đã từ chối</Badge>}
            {isOutdated && (
              <Badge tone="warning">Bài viết đã đổi phiên bản</Badge>
            )}
          </div>
          <span className="text-xs font-mono text-text-secondary">
            Mã yêu cầu: {request.id}
          </span>
        </div>

        {/* Contractor and Post info */}
        <div>
          <h3 className="text-base font-semibold text-text-primary">
            {post?.title ?? "Bài viết công trình"}
          </h3>
          <p className="mt-1 text-sm text-text-secondary">
            Nhà thầu: <strong className="text-text-primary">{contractor?.name ?? "Nhà thầu"}</strong>
            {contractor?.area && ` (${contractor.area})`}
          </p>
        </div>

        {/* Revision info */}
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-text-secondary">
          <span>Phiên bản yêu cầu: <strong>rev {request.revision}</strong></span>
          {post && <span>Phiên bản bài viết: <strong>rev {post.revision}</strong></span>}
        </div>
      </div>

      {/* Action link */}
      <div className="pt-2 border-t border-border-subtle flex justify-end">
        <Link
          href={`/customer/verifications/${request.id}`}
          className="inline-flex min-h-[44px] items-center justify-center rounded-control bg-surface-default px-4 py-2 text-sm font-medium text-action-primary border border-border-control hover:bg-surface-selected hover:border-action-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring focus-visible:ring-offset-2 transition-colors"
        >
          {isPending && !isOutdated ? "Xem & phản hồi đề nghị" : "Xem chi tiết đề nghị"}
        </Link>
      </div>
    </div>
  );
}
