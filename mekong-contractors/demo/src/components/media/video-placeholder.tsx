"use client";

import * as React from "react";
import type { MediaItem } from "@/lib/types";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";

export interface VideoPlaceholderProps {
  item: MediaItem;
  className?: string;
}

export function VideoPlaceholder({ item, className }: VideoPlaceholderProps) {
  const [showNotice, setShowNotice] = React.useState(false);
  const posterUrl = item.poster || "/media/video-poster.svg";

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-card border border-border-subtle bg-surface-default shadow-xs",
        className
      )}
    >
      <div className="relative aspect-video w-full bg-status-neutral-bg flex items-center justify-center">
        {/* Poster image */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={posterUrl}
          alt={item.alt || "Video placeholder"}
          className="h-full w-full object-cover"
        />

        {/* Play button overlay */}
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-text-primary/30 p-4 transition-colors">
          <Button
            type="button"
            variant="secondary"
            onClick={() => setShowNotice(true)}
            className="shadow-md"
            aria-label="Phát video mẫu"
          >
            <svg
              className="size-5 text-action-primary mr-1"
              fill="currentColor"
              viewBox="0 0 24 24"
              aria-hidden="true"
            >
              <path d="M8 5v14l11-7z" />
            </svg>
            Phát video mẫu
          </Button>

          {showNotice && (
            <p
              role="status"
              className="mt-3 rounded-control bg-surface-default/95 px-3 py-1.5 text-xs font-medium text-text-primary shadow-sm"
            >
              Video mẫu — chưa có tệp thật
            </p>
          )}
        </div>
      </div>

      {item.name && (
        <div className="p-3 text-xs text-text-secondary border-t border-border-subtle truncate">
          {item.name}
        </div>
      )}
    </div>
  );
}
