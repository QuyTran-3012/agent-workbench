"use client";

import * as React from "react";
import Link from "next/link";
import { useDemo } from "@/lib/demo-provider";
import { RequireAccount } from "@/components/auth/require-account";
import { VerificationResponsePanel } from "@/components/verification/verification-response-panel";
import { EmptyState } from "@/components/ui/empty-state";

function VerificationDetailContent({ id }: { id: string }) {
  const { state } = useDemo();

  const request = state.verifications.find((v) => v.id === id);
  if (!request) {
    return (
      <div className="py-8">
        <EmptyState
          title="Không tìm thấy yêu cầu xác thực"
          description="Đề nghị xác thực này không tồn tại hoặc đã bị gỡ bỏ khỏi hệ thống."
          action={
            <Link
              href="/customer/verifications"
              className="inline-flex min-h-[44px] items-center justify-center rounded-control bg-action-primary px-4 py-2 text-sm font-medium text-action-primary-text transition-colors hover:bg-action-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring focus-visible:ring-offset-2"
            >
              Về danh sách đề nghị xác thực
            </Link>
          }
        />
      </div>
    );
  }

  const post = state.posts.find((p) => p.id === request.postId);
  const contractor = state.contractors.find(
    (c) => c.id === post?.contractorId
  );

  return (
    <div className="space-y-6 py-6">
      {/* Back button */}
      <div>
        <Link
          href="/customer/verifications"
          className="inline-flex min-h-[44px] items-center text-sm font-medium text-action-primary hover:text-action-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring rounded-control px-2"
        >
          ← Quay lại danh sách đề nghị xác thực
        </Link>
      </div>

      <VerificationResponsePanel
        request={request}
        post={post}
        contractor={contractor}
      />
    </div>
  );
}

export default function VerificationDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = React.use(params);

  return (
    <RequireAccount roles={["customer"]}>
      <VerificationDetailContent id={id} />
    </RequireAccount>
  );
}
