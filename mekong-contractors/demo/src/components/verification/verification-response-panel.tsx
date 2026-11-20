"use client";

import * as React from "react";
import Link from "next/link";
import { useDemo } from "@/lib/demo-provider";
import { respondVerification } from "@/lib/actions";
import type { Contractor, Post, VerificationRequest } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { MediaGallery } from "@/components/media/media-gallery";

export interface VerificationResponsePanelProps {
  request: VerificationRequest;
  post?: Post;
  contractor?: Contractor;
}

export function VerificationResponsePanel({
  request,
  post,
  contractor,
}: VerificationResponsePanelProps) {
  const { account, update } = useDemo();

  const [confirmDialogOpen, setConfirmDialogOpen] = React.useState(false);
  const [declineDialogOpen, setDeclineDialogOpen] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const confirmTriggerRef = React.useRef<HTMLButtonElement>(null);
  const declineTriggerRef = React.useRef<HTMLButtonElement>(null);
  const confirmCancelBtnRef = React.useRef<HTMLButtonElement>(null);
  const declineCancelBtnRef = React.useRef<HTMLButtonElement>(null);

  // Check eligibility conditions
  const isOwner = Boolean(account && request.customerId === account.id);
  const isPending = request.status === "pending";
  const isRevisionMatch = Boolean(post && request.revision === post.revision);

  // Keyboard close and focus management for Confirm dialog
  React.useEffect(() => {
    if (!confirmDialogOpen) return;

    const timer = setTimeout(() => {
      confirmCancelBtnRef.current?.focus();
    }, 50);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setConfirmDialogOpen(false);
        confirmTriggerRef.current?.focus();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [confirmDialogOpen]);

  // Keyboard close and focus management for Decline dialog
  React.useEffect(() => {
    if (!declineDialogOpen) return;

    const timer = setTimeout(() => {
      declineCancelBtnRef.current?.focus();
    }, 50);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDeclineDialogOpen(false);
        declineTriggerRef.current?.focus();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [declineDialogOpen]);

  const handleDecision = (decision: "confirmed" | "declined") => {
    if (!account) return;
    setErrorMessage(null);

    let failed = false;
    update((prev) => {
      const result = respondVerification(prev, {
        requestId: request.id,
        accountId: account.id,
        decision,
      });

      if (!result.ok) {
        failed = true;
        setErrorMessage(result.message);
        return prev;
      }

      return result.state;
    });

    if (decision === "confirmed") {
      setConfirmDialogOpen(false);
      if (!failed) {
        confirmTriggerRef.current?.focus();
      }
    } else {
      setDeclineDialogOpen(false);
      if (!failed) {
        declineTriggerRef.current?.focus();
      }
    }
  };

  return (
    <div className="space-y-6">
      {errorMessage && (
        <Banner tone="danger" title="Lỗi thao tác">
          {errorMessage}
        </Banner>
      )}

      {/* Content being confirmed */}
      <section className="rounded-card border border-border-subtle bg-surface-default p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-4">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
              Nội dung đề nghị xác thực
            </span>
            <h2 className="text-xl font-bold text-text-primary mt-1">
              {post?.title ?? "Bài viết công trình"}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            {request.status === "pending" && (
              <Badge tone="warning">Chờ phản hồi</Badge>
            )}
            {request.status === "confirmed" && (
              <Badge tone="success">Đã xác nhận</Badge>
            )}
            {request.status === "declined" && (
              <Badge tone="danger">Đã từ chối</Badge>
            )}
          </div>
        </div>

        {/* Contractor details */}
        <div className="rounded-control bg-surface-page p-4 text-sm space-y-1">
          <div className="text-text-secondary text-xs">Nhà thầu gửi đề nghị:</div>
          <div className="font-semibold text-text-primary text-base">
            {contractor?.name ?? "Nhà thầu"}
          </div>
          {contractor?.area && (
            <div className="text-text-secondary">Khu vực: {contractor.area}</div>
          )}
          {contractor && (
            <div className="pt-1">
              <Link
                href={`/contractors/${contractor.id}`}
                className="text-action-primary hover:text-action-primary-hover hover:underline text-xs font-medium"
              >
                Xem hồ sơ nhà thầu →
              </Link>
            </div>
          )}
        </div>

        {/* Post detail and revision info */}
        <div className="space-y-3">
          <div className="flex flex-wrap gap-4 text-xs text-text-secondary">
            <div>
              Phiên bản gửi xác thực: <strong className="text-text-primary">rev {request.revision}</strong>
            </div>
            {post && (
              <div>
                Phiên bản bài viết hiện hành: <strong className="text-text-primary">rev {post.revision}</strong>
              </div>
            )}
            {post?.createdAt && (
              <div>
                Ngày đăng: <span>{new Date(post.createdAt).toLocaleDateString("vi-VN")}</span>
              </div>
            )}
          </div>

          {post?.detail && (
            <div className="rounded-control border border-border-subtle p-4 text-sm leading-relaxed text-text-primary whitespace-pre-line bg-surface-default">
              {post.detail}
            </div>
          )}
        </div>

        {/* Media gallery preview */}
        {post?.media && post.media.length > 0 && (
          <div className="space-y-2 pt-2">
            <div className="text-sm font-medium text-text-primary">
              Hình ảnh &amp; tư liệu công trình ({post.media.length}):
            </div>
            <MediaGallery media={post.media} />
          </div>
        )}
      </section>

      {/* Decision / Status Panel */}
      <section className="rounded-card border border-border-subtle bg-surface-default p-6">
        {!isOwner ? (
          <Banner tone="danger" title="Không có quyền phản hồi">
            Bạn không có quyền phản hồi đề nghị xác thực này. Yêu cầu này được gửi đến tài khoản khách hàng khác.
          </Banner>
        ) : !isPending ? (
          <div>
            {request.status === "confirmed" ? (
              <Banner tone="success" title="Đã xác nhận công trình">
                Bạn đã xác nhận công trình này ở phiên bản <strong>rev {request.revision}</strong>. Cảm ơn bạn đã phản hồi!
              </Banner>
            ) : (
              <Banner tone="neutral" title="Đã từ chối xác nhận">
                Bạn đã từ chối xác nhận công trình này. Đề nghị không còn hiệu lực phản hồi.
              </Banner>
            )}
          </div>
        ) : !isRevisionMatch ? (
          <Banner tone="warning" title="Nội dung bài viết đã thay đổi">
            Nội dung bài viết đã được nhà thầu chỉnh sửa sang phiên bản mới (phiên bản bài viết: <strong>rev {post?.revision}</strong>, phiên bản đề nghị: <strong>rev {request.revision}</strong>). Bạn không thể phản hồi trên phiên bản cũ. Nhà thầu cần gửi lại đề nghị xác thực mới nếu muốn bạn xác nhận nội dung mới.
          </Banner>
        ) : (
          <div className="space-y-4">
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-text-primary">
                Phản hồi của khách hàng
              </h3>
              <p className="text-sm text-text-secondary leading-relaxed">
                Vui lòng đối chiếu hình ảnh và thông tin mô tả ở trên. Bấm &quot;Xác nhận công trình&quot; nếu đúng ngôi nhà/công trình của bạn do nhà thầu thực hiện, hoặc &quot;Từ chối xác nhận&quot; nếu thông tin không chính xác.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                ref={confirmTriggerRef}
                type="button"
                onClick={() => setConfirmDialogOpen(true)}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-2 rounded-control px-4 py-2.5 text-base font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring focus-visible:ring-offset-2 bg-action-primary text-action-primary-text hover:bg-action-primary-hover"
              >
                Xác nhận công trình
              </button>
              <button
                ref={declineTriggerRef}
                type="button"
                onClick={() => setDeclineDialogOpen(true)}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-2 rounded-control px-4 py-2.5 text-base font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring focus-visible:ring-offset-2 bg-surface-default text-text-primary border border-border-control hover:bg-surface-page hover:text-action-destructive hover:border-action-destructive"
              >
                Từ chối xác nhận
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Confirmation Modal Dialog */}
      {confirmDialogOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-dialog-title"
          aria-describedby="confirm-dialog-desc"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-lg rounded-card border border-border-subtle bg-surface-default p-6 shadow-lg space-y-4">
            <div className="space-y-2">
              <h3
                id="confirm-dialog-title"
                className="text-lg font-bold text-text-primary"
              >
                Xác nhận công trình
              </h3>
              <div
                id="confirm-dialog-desc"
                className="space-y-3 text-sm text-text-secondary leading-relaxed"
              >
                <p>
                  Bạn đang xác nhận nhà thầu <strong className="text-text-primary">{contractor?.name}</strong> đã thực hiện công trình theo đúng nội dung và hình ảnh mô tả trong bài viết (phiên bản rev {request.revision}).
                </p>
                <div className="rounded-control border border-status-warning-text/30 bg-status-warning-bg p-3.5 text-xs text-status-warning-text leading-relaxed">
                  <strong className="block font-semibold mb-1">
                    Lưu ý quan trọng:
                  </strong>
                  Xác nhận này chỉ có ý nghĩa tham khảo thông tin thực tế trên nền tảng Nhà Thầu Miền Tây, <strong>KHÔNG PHẢI</strong> là biên bản nghiệm thu xây dựng, nghiệm thu kỹ thuật bàn giao hoặc chứng nhận bảo lãnh chất lượng công trình.
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 pt-3 border-t border-border-subtle">
              <button
                ref={confirmCancelBtnRef}
                type="button"
                onClick={() => {
                  setConfirmDialogOpen(false);
                  confirmTriggerRef.current?.focus();
                }}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-2 rounded-control px-4 py-2.5 text-base font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring focus-visible:ring-offset-2 bg-surface-default text-text-primary border border-border-control hover:bg-surface-page"
              >
                Hủy bỏ
              </button>
              <Button
                type="button"
                variant="primary"
                onClick={() => handleDecision("confirmed")}
                className="min-h-[44px]"
              >
                Đồng ý xác nhận
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Decline Modal Dialog */}
      {declineDialogOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="decline-dialog-title"
          aria-describedby="decline-dialog-desc"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-card border border-border-subtle bg-surface-default p-6 shadow-lg space-y-4">
            <div className="space-y-2">
              <h3
                id="decline-dialog-title"
                className="text-lg font-bold text-text-primary"
              >
                Từ chối xác nhận công trình
              </h3>
              <p
                id="decline-dialog-desc"
                className="text-sm text-text-secondary leading-relaxed"
              >
                Bạn có chắc chắn muốn từ chối đề nghị xác thực công trình này từ nhà thầu <strong className="text-text-primary">{contractor?.name}</strong> không? Sau khi từ chối, trạng thái sẽ không thể hoàn tác.
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 pt-3 border-t border-border-subtle">
              <button
                ref={declineCancelBtnRef}
                type="button"
                onClick={() => {
                  setDeclineDialogOpen(false);
                  declineTriggerRef.current?.focus();
                }}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-2 rounded-control px-4 py-2.5 text-base font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring focus-visible:ring-offset-2 bg-surface-default text-text-primary border border-border-control hover:bg-surface-page"
              >
                Hủy bỏ
              </button>
              <Button
                type="button"
                variant="destructive"
                onClick={() => handleDecision("declined")}
                className="min-h-[44px]"
              >
                Xác nhận từ chối
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
