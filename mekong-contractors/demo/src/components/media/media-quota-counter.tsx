import * as React from "react";
import { countMedia, LIMITS } from "@/lib/media-limits";
import type { MediaKind } from "@/lib/types";
import { cn } from "@/lib/cn";

export interface MediaQuotaCounterProps {
  scope: "comment" | "post";
  kinds: MediaKind[];
  className?: string;
}

export function MediaQuotaCounter({
  scope,
  kinds,
  className,
}: MediaQuotaCounterProps) {
  const { image, video } = countMedia(kinds);
  const limits = LIMITS[scope];

  return (
    <span
      className={cn("text-xs font-medium text-text-secondary", className)}
      aria-label={`Giới hạn tệp: Ảnh ${image}/${limits.image}, Video ${video}/${limits.video}`}
    >
      Ảnh {image}/{limits.image} · Video {video}/{limits.video}
    </span>
  );
}
