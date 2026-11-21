"use client";

import * as React from "react";
import Link from "next/link";
import { useDemo } from "@/lib/demo-provider";
import { PostEditor } from "@/components/contractor/post-editor";

export default function NewPostPage() {
  const { account } = useDemo();

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2 text-sm text-text-secondary">
          <Link
            href="/contractor/posts"
            className="hover:text-action-primary hover:underline"
          >
            Bài công trình
          </Link>
          <span>/</span>
          <span className="text-text-primary">Đăng bài mới</span>
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-text-primary sm:text-3xl">
          Đăng bài viết công trình mới
        </h1>
        <p className="text-sm text-text-secondary">
          Chia sẻ hình ảnh, video và thông tin thực tế về công trình bạn đã hoặc đang thi công.
        </p>
      </div>

      <PostEditor contractorId={account?.contractorId || ""} />
    </div>
  );
}
