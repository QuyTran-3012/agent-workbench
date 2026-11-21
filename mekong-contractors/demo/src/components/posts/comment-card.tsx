import * as React from "react";
import type { Comment } from "@/lib/types";
import { cn } from "@/lib/cn";

export interface CommentCardProps {
  comment: Comment;
  className?: string;
}

export function CommentCard({ comment, className }: CommentCardProps) {
  const formattedDate = React.useMemo(() => {
    try {
      const d = new Date(comment.createdAt);
      return d.toLocaleDateString("vi-VN", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return comment.createdAt;
    }
  }, [comment.createdAt]);

  return (
    <article
      className={cn(
        "rounded-card border border-border-subtle bg-surface-default p-4 shadow-xs",
        className
      )}
    >
      <div className="flex items-center justify-between border-b border-border-subtle pb-2 mb-3">
        <span className="font-semibold text-text-primary text-sm">
          {comment.author || "Khách"}
        </span>
        <time
          dateTime={comment.createdAt}
          className="text-xs text-text-secondary"
        >
          {formattedDate}
        </time>
      </div>

      <p className="text-sm leading-relaxed text-text-primary whitespace-pre-wrap">
        {comment.text}
      </p>

      {comment.media && comment.media.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2 pt-2 border-t border-border-subtle">
          {comment.media.map((m) => (
            <div
              key={m.id}
              className="inline-flex items-center gap-1.5 rounded-control border border-border-subtle bg-surface-page px-2.5 py-1 text-xs text-text-secondary"
            >
              {m.kind === "image" ? (
                <svg
                  className="size-3.5 text-text-secondary shrink-0"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"
                  />
                </svg>
              ) : (
                <svg
                  className="size-3.5 text-text-secondary shrink-0"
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
              )}
              <span className="truncate max-w-[200px]">
                {m.name || m.alt || (m.kind === "image" ? "Ảnh đính kèm" : "Video đính kèm")}
              </span>
            </div>
          ))}
        </div>
      )}
    </article>
  );
}
