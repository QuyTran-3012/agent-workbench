"use client";

import * as React from "react";
import { useDemo } from "@/lib/demo-provider";
import { Button } from "@/components/ui/button";
import { AccountSwitcher } from "./account-switcher";

export function DemoBar() {
  const { account, resetDemo } = useDemo();

  const handleReset = () => {
    const ok = window.confirm(
      "Khôi phục toàn bộ dữ liệu mẫu ban đầu? Mọi bình luận, bài viết và yêu thích đã lưu sẽ được hoàn tác về dữ liệu khởi tạo."
    );
    if (ok) {
      resetDemo();
    }
  };

  const roleLabel = !account
    ? "Khách vãng lai"
    : account.role === "admin"
      ? "Quản trị viên"
      : account.role === "contractor"
        ? "Nhà thầu"
        : "Khách hàng";

  return (
    <aside
      aria-label="Thanh điều khiển mô phỏng"
      className="w-full border-b border-border-subtle bg-status-warning-bg px-4 py-2.5 text-xs text-status-warning-text"
    >
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 font-medium">
          <span className="font-semibold">
            Demo — dữ liệu và đăng nhập mô phỏng
          </span>
          <span className="hidden sm:inline" aria-hidden="true">
            •
          </span>
          <span className="text-text-secondary">
            Đang đóng vai:{" "}
            <strong className="text-status-warning-text">
              {account ? `${account.name} (${roleLabel})` : "Khách vãng lai"}
            </strong>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <AccountSwitcher />
          <Button
            type="button"
            variant="secondary"
            onClick={handleReset}
            className="min-h-[44px] px-3 py-1.5 text-xs font-medium"
          >
            Khôi phục dữ liệu mẫu
          </Button>
        </div>
      </div>
    </aside>
  );
}
