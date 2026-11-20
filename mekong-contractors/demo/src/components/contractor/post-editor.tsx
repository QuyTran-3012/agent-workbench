"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useDemo } from "@/lib/demo-provider";
import { addPost } from "@/lib/actions";
import type { MediaItem } from "@/lib/types";
import {
  AttachmentPicker,
  type AttachmentItem,
} from "@/components/media/attachment-picker";
import { FormField } from "@/components/ui/form-field";
import { Button } from "@/components/ui/button";
import { Banner } from "@/components/ui/banner";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/cn";

export interface PostEditorProps {
  contractorId?: string;
  className?: string;
}

export function PostEditor({ contractorId, className }: PostEditorProps) {
  const router = useRouter();
  const { state, account, update } = useDemo();

  const [title, setTitle] = React.useState("");
  const [detail, setDetail] = React.useState("");
  const [attachments, setAttachments] = React.useState<AttachmentItem[]>([]);
  const [submissionId, setSubmissionId] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [showPreview, setShowPreview] = React.useState(false);

  const effectiveContractorId = contractorId || account?.contractorId || "";

  const handleSubmit = async (e?: React.FormEvent<HTMLFormElement>) => {
    if (e) {
      e.preventDefault();
    }
    if (isSubmitting) return;

    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setErrorMessage("Tiêu đề bài viết không được để trống.");
      return;
    }

    const trimmedDetail = detail.trim();
    if (!trimmedDetail) {
      setErrorMessage("Chi tiết bài viết không được để trống.");
      return;
    }

    // Keep submissionId across failed retries of the same attempt
    const currentId =
      submissionId ||
      `p-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    if (!submissionId) {
      setSubmissionId(currentId);
    }

    setErrorMessage(null);
    setIsSubmitting(true);

    // Simulate 500ms network delay
    await new Promise((resolve) => setTimeout(resolve, 500));

    const mediaItems: MediaItem[] = attachments.map((att, index) => ({
      id: `${currentId}-m${index + 1}`,
      kind: att.kind,
      src: "", // Mock files have src: "" with name/alt (stored in localStorage without binary blobs)
      name: att.file.name,
      alt: att.file.name,
      poster: att.kind === "video" ? "/media/video-poster.svg" : undefined,
    }));

    const result = addPost(state, {
      id: currentId,
      contractorId: effectiveContractorId,
      title: trimmedTitle,
      detail: trimmedDetail,
      media: mediaItems,
      createdAt: new Date().toISOString(),
    });

    if (!result.ok) {
      // Keep input text, attachments, and keep currentId on retry
      setErrorMessage(result.message);
      setIsSubmitting(false);
      return;
    }

    // Success: apply updated state, reset submission ID, and navigate to post list
    update(() => result.state);
    setSubmissionId(null);
    setIsSubmitting(false);
    router.push("/contractor/posts");
  };

  const imageAttachments = attachments.filter((a) => a.kind === "image");
  const videoAttachments = attachments.filter((a) => a.kind === "video");

  return (
    <div
      className={cn(
        "rounded-card border border-border-subtle bg-surface-default p-5 shadow-xs space-y-6 sm:p-6",
        className
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-4">
        <div>
          <h2 className="text-lg font-bold text-text-primary">
            Soạn bài viết công trình
          </h2>
          <p className="text-xs text-text-secondary mt-0.5">
            Bài viết sẽ được đăng với Phiên bản 1 (v1). Trần media: tối đa 10 ảnh và 2 video.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => setShowPreview(!showPreview)}
            className="text-sm min-h-[38px]"
          >
            {showPreview ? "Quay lại chỉnh sửa" : "Xem trước bài viết"}
          </Button>
        </div>
      </div>

      {errorMessage && (
        <Banner tone="danger" title="Không thể đăng bài viết">
          {errorMessage}
        </Banner>
      )}

      {showPreview ? (
        /* Preview mode */
        <div className="space-y-6 rounded-card border border-border-subtle bg-surface-page p-5">
          <div className="flex items-center justify-between border-b border-border-subtle pb-3">
            <span className="text-xs font-semibold uppercase tracking-wider text-action-primary">
              Bản xem trước công trình
            </span>
            <Badge tone="info">Phiên bản: v1</Badge>
          </div>

          <div className="space-y-2">
            <h3 className="text-xl font-bold text-text-primary sm:text-2xl">
              {title.trim() || "(Chưa có tiêu đề)"}
            </h3>
            <p className="text-xs text-text-secondary">
              Thời gian: Vừa xong
            </p>
          </div>

          <div className="whitespace-pre-line text-sm leading-relaxed text-text-primary">
            {detail.trim() || "(Chưa có nội dung chi tiết)"}
          </div>

          {attachments.length > 0 && (
            <div className="space-y-4 pt-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                Tệp đính kèm ({imageAttachments.length} ảnh, {videoAttachments.length} video)
              </h4>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                {attachments.map((item) => (
                  <div
                    key={item.previewUrl}
                    className="overflow-hidden rounded-control border border-border-subtle bg-surface-default p-2 text-xs"
                  >
                    <div className="aspect-square w-full overflow-hidden rounded-control bg-status-neutral-bg flex items-center justify-center">
                      {item.kind === "image" ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={item.previewUrl}
                          alt={item.file.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex flex-col items-center justify-center p-2 text-text-secondary text-center">
                          <svg
                            className="size-8 text-action-primary mb-1"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                            aria-hidden="true"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth={2}
                              d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"
                            />
                          </svg>
                          <span className="text-[10px] uppercase font-semibold">Video</span>
                        </div>
                      )}
                    </div>
                    <p className="mt-1.5 truncate text-text-secondary" title={item.file.name}>
                      {item.file.name}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border-subtle pt-4">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setShowPreview(false)}
            >
              Chỉnh sửa thêm
            </Button>
            <Button
              type="button"
              loading={isSubmitting}
              onClick={() => handleSubmit()}
            >
              Xác nhận và đăng bài
            </Button>
          </div>
        </div>
      ) : (
        /* Edit mode */
        <form onSubmit={handleSubmit} className="space-y-5">
          <FormField
            label="Tiêu đề công trình"
            htmlFor="post-title"
            helper="Tên công trình, quy mô hoặc địa điểm tiêu biểu (bắt buộc)"
          >
            <input
              id="post-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ví dụ: Thi công biệt thự vườn 2 tầng tại Cần Thơ"
              disabled={isSubmitting}
              className="w-full rounded-control border border-border-control bg-surface-default px-3 py-2 text-sm text-text-primary placeholder:text-text-secondary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring"
            />
          </FormField>

          <FormField
            label="Chi tiết công trình"
            htmlFor="post-detail"
            helper="Mô tả kỹ thuật, diện tích, vật liệu, các hạng mục chính đã thực hiện (bắt buộc)"
          >
            <textarea
              id="post-detail"
              required
              rows={6}
              value={detail}
              onChange={(e) => setDetail(e.target.value)}
              placeholder="Ví dụ: Công trình hoàn thành trong 6 tháng gồm móng băng, khung bê tông cốt thép, lợp ngói và hoàn thiện nội thất..."
              disabled={isSubmitting}
              className="w-full rounded-control border border-border-control bg-surface-default px-3 py-2 text-sm text-text-primary placeholder:text-text-secondary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring"
            />
          </FormField>

          <AttachmentPicker
            scope="post"
            value={attachments}
            onChange={setAttachments}
            disabled={isSubmitting}
          />

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-4">
            <Link
              href="/contractor/posts"
              className="inline-flex min-h-[44px] items-center justify-center rounded-control border border-border-control bg-surface-default px-4 py-2 text-sm font-medium text-text-primary transition-colors hover:bg-surface-page focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring focus-visible:ring-offset-2"
            >
              Hủy bỏ
            </Link>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => setShowPreview(true)}
                disabled={isSubmitting}
              >
                Xem lại
              </Button>
              <Button
                type="submit"
                loading={isSubmitting}
              >
                Đăng bài viết
              </Button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
