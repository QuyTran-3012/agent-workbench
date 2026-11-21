"use client";

import * as React from "react";
import type { MediaKind } from "@/lib/types";
import { countMedia, LIMITS } from "@/lib/media-limits";
import { MediaQuotaCounter } from "./media-quota-counter";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

export interface AttachmentItem {
  file: File;
  kind: MediaKind;
  previewUrl: string;
}

export interface AttachmentPickerProps {
  scope: "comment" | "post";
  value: AttachmentItem[];
  onChange: (items: AttachmentItem[]) => void;
  error?: React.ReactNode;
  disabled?: boolean;
  className?: string;
}

export function AttachmentPicker({
  scope,
  value,
  onChange,
  error,
  disabled = false,
  className,
}: AttachmentPickerProps) {
  const [pickerMessage, setPickerMessage] = React.useState<string | null>(null);
  const imageInputRef = React.useRef<HTMLInputElement | null>(null);
  const videoInputRef = React.useRef<HTMLInputElement | null>(null);
  const createdUrlsRef = React.useRef<Set<string>>(new Set());

  // Track created URLs and revoke them when unmounted or removed
  React.useEffect(() => {
    const currentUrls = new Set(value.map((v) => v.previewUrl));
    for (const url of createdUrlsRef.current) {
      if (!currentUrls.has(url)) {
        URL.revokeObjectURL(url);
        createdUrlsRef.current.delete(url);
      }
    }
  }, [value]);

  React.useEffect(() => {
    const urls = createdUrlsRef.current;
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  const handleFiles = (files: FileList | null, expectedKind: MediaKind) => {
    if (!files || files.length === 0) return;

    const currentKinds = value.map((v) => v.kind);
    const counts = countMedia(currentKinds);
    let imageCount = counts.image;
    let videoCount = counts.video;
    const limits = LIMITS[scope];
    const scopeName = scope === "comment" ? "bình luận" : "bài viết";

    const newValidItems: AttachmentItem[] = [];
    const rejected: string[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const isVideo = file.type.startsWith("video/") || expectedKind === "video";
      const kind: MediaKind = isVideo ? "video" : "image";

      if (kind === "image") {
        if (imageCount + 1 > limits.image) {
          rejected.push(
            `Mỗi ${scopeName} tối đa ${limits.image} ảnh (đã từ chối tệp ảnh thứ ${imageCount + 1}: "${file.name}").`
          );
          continue;
        }
        imageCount++;
      } else {
        if (videoCount + 1 > limits.video) {
          rejected.push(
            `Mỗi ${scopeName} tối đa ${limits.video} video (đã từ chối tệp video thứ ${videoCount + 1}: "${file.name}").`
          );
          continue;
        }
        videoCount++;
      }

      const previewUrl = URL.createObjectURL(file);
      createdUrlsRef.current.add(previewUrl);
      newValidItems.push({ file, kind, previewUrl });
    }

    if (newValidItems.length > 0) {
      onChange([...value, ...newValidItems]);
    }

    if (rejected.length > 0) {
      setPickerMessage(rejected.join(" "));
    } else {
      setPickerMessage(null);
    }
  };

  const handleRemove = (index: number) => {
    const item = value[index];
    if (item) {
      URL.revokeObjectURL(item.previewUrl);
      createdUrlsRef.current.delete(item.previewUrl);
      onChange(value.filter((_, i) => i !== index));
    }
  };

  const kinds = value.map((v) => v.kind);
  const currentCounts = countMedia(kinds);
  const limits = LIMITS[scope];
  const canAddImage = currentCounts.image < limits.image && !disabled;
  const canAddVideo = currentCounts.video < limits.video && !disabled;

  return (
    <div className={cn("space-y-3", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium text-text-primary">
          Tệp đính kèm
        </span>
        <MediaQuotaCounter scope={scope} kinds={kinds} />
      </div>

      <div className="flex flex-wrap gap-2">
        {/* Hidden inputs */}
        <input
          ref={imageInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          disabled={!canAddImage}
          onChange={(e) => {
            handleFiles(e.target.files, "image");
            e.target.value = "";
          }}
        />
        <input
          ref={videoInputRef}
          type="file"
          accept="video/*"
          multiple
          className="hidden"
          disabled={!canAddVideo}
          onChange={(e) => {
            handleFiles(e.target.files, "video");
            e.target.value = "";
          }}
        />

        <Button
          type="button"
          variant="secondary"
          disabled={!canAddImage}
          onClick={() => imageInputRef.current?.click()}
          className="text-sm"
        >
          <svg
            className="size-4 text-action-primary mr-1"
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
          Thêm ảnh
        </Button>

        <Button
          type="button"
          variant="secondary"
          disabled={!canAddVideo}
          onClick={() => videoInputRef.current?.click()}
          className="text-sm"
        >
          <svg
            className="size-4 text-action-primary mr-1"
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
          Thêm video
        </Button>
      </div>

      {pickerMessage && (
        <p role="alert" className="text-xs font-medium text-status-danger-text">
          {pickerMessage}
        </p>
      )}

      {error && (
        <p role="alert" className="text-xs font-medium text-status-danger-text">
          {error}
        </p>
      )}

      {/* Attachments preview list */}
      {value.length > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
          {value.map((item, index) => (
            <div
              key={item.previewUrl}
              className="relative group overflow-hidden rounded-control border border-border-subtle bg-surface-default p-2 text-xs"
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

              <div className="mt-1.5 flex items-center justify-between gap-1">
                <span className="truncate text-text-secondary max-w-[100px]" title={item.file.name}>
                  {item.file.name}
                </span>
                <button
                  type="button"
                  onClick={() => handleRemove(index)}
                  className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-control text-status-danger-text hover:bg-status-danger-bg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring"
                  aria-label={`Xóa tệp ${item.file.name}`}
                >
                  Xóa
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
