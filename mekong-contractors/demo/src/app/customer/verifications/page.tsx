"use client";

import * as React from "react";
import Link from "next/link";
import { useDemo } from "@/lib/demo-provider";
import { verificationsOf } from "@/lib/queries";
import { RequireAccount } from "@/components/auth/require-account";
import { VerificationRequestCard } from "@/components/verification/verification-card";
import { EmptyState } from "@/components/ui/empty-state";

function VerificationsContent() {
  const { account, state } = useDemo();

  if (!account) {
    return null;
  }

  // Verification requests belonging strictly to the signed-in customer
  const requests = verificationsOf(state, account.id);

  return (
    <div className="space-y-6 py-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-text-primary sm:text-3xl">
          Đề nghị xác thực của tôi
        </h1>
        <p className="text-sm text-text-secondary">
          Danh sách các công trình do nhà thầu gửi đề nghị bạn xác thực thông tin thi công thực tế.
        </p>
      </div>

      {requests.length === 0 ? (
        <EmptyState
          title="Chưa có đề nghị xác thực"
          description="Hiện tại bạn chưa nhận được đề nghị xác thực công trình nào từ nhà thầu."
          action={
            <Link
              href="/contractors"
              className="inline-flex min-h-[44px] items-center justify-center rounded-control bg-action-primary px-5 py-2.5 text-sm font-medium text-action-primary-text transition-colors hover:bg-action-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring focus-visible:ring-offset-2"
            >
              Xem danh sách nhà thầu
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {requests.map((request) => {
            const post = state.posts.find((p) => p.id === request.postId);
            const contractor = state.contractors.find(
              (c) => c.id === post?.contractorId
            );

            return (
              <VerificationRequestCard
                key={request.id}
                request={request}
                post={post}
                contractor={contractor}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function CustomerVerificationsPage() {
  return (
    <RequireAccount roles={["customer"]}>
      <VerificationsContent />
    </RequireAccount>
  );
}
