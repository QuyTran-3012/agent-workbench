"use client";

import * as React from "react";
import { useDemo } from "@/lib/demo-provider";
import { addComment } from "@/lib/actions";
import type { MediaItem } from "@/lib/types";
import { AttachmentPicker, type AttachmentItem } from "@/components/media/attachment-picker";
import { FormField } from "@/components/ui/form-field";
import { Button } from "@/components/ui/button";
import { Banner } from "@/components/ui/banner";
import { cn } from "@/lib/cn";

export interface CommentFormProps {
  postId: string;
  className?: string;
}

export function CommentForm({ postId, className }: CommentFormProps) {
  const { state, update } = useDemo();
  const [author, setAuthor] = React.useState("");
  const [text, setText] = React.useState("");
  const [attachments, setAttachments] = React.useState<AttachmentItem[]>([]);
  const [submissionId, setSubmissionId] = React.useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSubmitting) return;

    // Create the comment id once per submission attempt and keep it on retry
    const currentId =
      submissionId ||
      `cm-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    if (!submissionId) {
      setSubmissionId(currentId);
    }

    setErrorMessage(null);
    setIsSubmitting(true);

    // Simulate 600ms latency
    await new Promise((resolve) => setTimeout(resolve, 600));

    const mediaItems: MediaItem[] = attachments.map((att, index) => ({
      id: `${currentId}-m${index + 1}`,
      kind: att.kind,
      src: "", // Comment media stored as src: "" with name (never file contents)
      name: att.file.name,
      alt: att.file.name,
    }));

    const result = addComment(state, {
      id: currentId,
      postId,
      author: author.trim() || "Khách",
      text,
      media: mediaItems,
      createdAt: new Date().toISOString(),
    });

    if (!result.ok) {
      // Keep typed text, valid files, and keep currentId on retry
      setErrorMessage(result.message);
      setIsSubmitting(false);
      return;
    }

    // Success: apply new state, clear form and reset submission attempt ID
    update(() => result.state);
    setText("");
    setAuthor("");
    setAttachments([]);
    setSubmissionId(null);
    setErrorMessage(null);
    setIsSubmitting(false);
  };

  return (
    <form
      onSubmit={handleSubmit}
      className={cn(
        "rounded-card border border-border-subtle bg-surface-default p-5 shadow-xs space-y-4",
        className
      )}
    >
      <h3 className="text-base font-semibold text-text-primary">
        Gửi bình luận (không cần đăng nhập)
      </h3>

      {errorMessage && (
        <Banner tone="danger" title="Lỗi khi gửi bình luận">
          {errorMessage}
        </Banner>
      )}

      <FormField
        label="Tên hiển thị"
        htmlFor={`author-${postId}`}
        optional
        helper="Để trống sẽ hiển thị là 'Khách'"
      >
        <input
          id={`author-${postId}`}
          type="text"
          value={author}
          onChange={(e) => setAuthor(e.target.value)}
          placeholder="Khách"
          disabled={isSubmitting}
          className="w-full rounded-control border border-border-control bg-surface-default px-3 py-2 text-sm text-text-primary placeholder:text-text-secondary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring"
        />
      </FormField>

      <FormField
        label="Nội dung bình luận"
        htmlFor={`comment-text-${postId}`}
      >
        <textarea
          id={`comment-text-${postId}`}
          rows={3}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Nhập nhận xét, ý kiến của bạn về công trình..."
          required
          disabled={isSubmitting}
          className="w-full rounded-control border border-border-control bg-surface-default px-3 py-2 text-sm text-text-primary placeholder:text-text-secondary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring resize-y"
        />
      </FormField>

      <AttachmentPicker
        scope="comment"
        value={attachments}
        onChange={setAttachments}
        disabled={isSubmitting}
      />

      <div className="flex items-center justify-end pt-2">
        <Button
          type="submit"
          variant="primary"
          loading={isSubmitting}
          className="min-w-[140px]"
        >
          Gửi bình luận
        </Button>
      </div>
    </form>
  );
}
