import * as React from "react";
import type { MediaItem } from "@/lib/types";
import { VideoPlaceholder } from "./video-placeholder";
import { cn } from "@/lib/cn";

export interface MediaGalleryProps {
  media: MediaItem[];
  className?: string;
}

export function MediaGallery({ media, className }: MediaGalleryProps) {
  const images = media.filter((m) => m.kind === "image");
  const videos = media.filter((m) => m.kind === "video");

  if (media.length === 0) {
    return null;
  }

  return (
    <div className={cn("space-y-6", className)}>
      {/* Images section */}
      {images.length > 0 && (
        <section aria-label="Hình ảnh công trình">
          <h4 className="text-sm font-semibold text-text-secondary uppercase tracking-wider mb-3">
            Hình ảnh ({images.length})
          </h4>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
            {images.map((img) => (
              <div
                key={img.id}
                className="group relative overflow-hidden rounded-card border border-border-subtle bg-surface-default shadow-xs"
              >
                {img.src ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={img.src}
                    alt={img.alt || "Ảnh công trình"}
                    className="aspect-video w-full object-cover transition-transform group-hover:scale-105"
                  />
                ) : (
                  <div className="flex aspect-video w-full flex-col items-center justify-center bg-status-neutral-bg p-4 text-center text-text-secondary">
                    <svg
                      className="size-8 text-text-secondary mb-1"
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
                    <span className="text-xs font-medium">
                      {img.name || img.alt || "Tệp người dùng đính kèm"}
                    </span>
                  </div>
                )}
                {img.alt && img.src && (
                  <div className="p-2.5 text-xs text-text-secondary border-t border-border-subtle truncate">
                    {img.alt}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Videos section */}
      {videos.length > 0 && (
        <section aria-label="Video công trình">
          <h4 className="text-sm font-semibold text-text-secondary uppercase tracking-wider mb-3">
            Video ({videos.length})
          </h4>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {videos.map((vid) => (
              <VideoPlaceholder key={vid.id} item={vid} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
