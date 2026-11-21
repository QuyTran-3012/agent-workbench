"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useDemo } from "@/lib/demo-provider";
import { ACCOUNTS } from "@/data/seed";
import { safeReturnTo } from "@/lib/safe-redirect";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import type { Role } from "@/lib/types";

function roleLabel(role: Role): string {
  switch (role) {
    case "customer":
      return "Khách hàng";
    case "contractor":
      return "Nhà thầu";
    case "admin":
      return "Quản trị viên";
  }
}

function roleTone(role: Role): "info" | "warning" | "neutral" {
  switch (role) {
    case "customer":
      return "info";
    case "contractor":
      return "warning";
    case "admin":
      return "neutral";
  }
}

function roleDescription(role: Role, contractorId?: string): string {
  switch (role) {
    case "customer":
      return "Lưu danh sách nhà thầu yêu thích và phản hồi đề nghị xác thực công trình.";
    case "contractor":
      return contractorId === "ct-moi"
        ? "Tài khoản nhà thầu mới tạo, đang ở trạng thái chờ Admin duyệt."
        : "Đăng bài công trình, quản lý hình ảnh và gửi đề nghị xác thực.";
    case "admin":
      return "Phê duyệt hoặc đình chỉ nhà thầu, quản trị nội dung hệ thống.";
  }
}

export function SignInForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const returnToParam = searchParams.get("returnTo");

  const { signIn, account: currentAccount, signOut } = useDemo();
  const [activeTab, setActiveTab] = React.useState<"sign-in" | "sign-up">("sign-in");
  const [mockCustomerName, setMockCustomerName] = React.useState("");

  const handleSelectAccount = (accountId: string) => {
    // Perform mock sign-in then navigate to safe return target
    signIn(accountId);
    const target = safeReturnTo(returnToParam);
    router.push(target);
  };

  const handleMockRegister = (e: React.FormEvent) => {
    e.preventDefault();
    // Mock registration selects a default sample customer account
    // Sign-in never performs favorite or verification by itself!
    signIn("cus-lan");
    const target = safeReturnTo(returnToParam);
    router.push(target);
  };

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <Banner tone="info" title="Môi trường Demo mô phỏng">
        Hệ thống không sử dụng mật khẩu. Vui lòng chọn một tài khoản mẫu bên dưới để trải nghiệm các tính năng theo từng vai trò.
      </Banner>

      {currentAccount && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-border-subtle bg-surface-default p-4 text-sm">
          <div>
            Đang đăng nhập: <strong className="text-text-primary">{currentAccount.name}</strong> ({roleLabel(currentAccount.role)})
          </div>
          <Button variant="ghost" className="min-h-[44px] text-xs" onClick={signOut}>
            Đăng xuất
          </Button>
        </div>
      )}

      {/* Mock Tabs */}
      <div className="flex rounded-control border border-border-subtle bg-surface-default p-1" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "sign-in"}
          onClick={() => setActiveTab("sign-in")}
          className={`flex-1 min-h-[44px] rounded-control px-4 py-2 text-sm font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring ${
            activeTab === "sign-in"
              ? "bg-action-primary text-action-primary-text font-semibold shadow-xs"
              : "text-text-secondary hover:text-text-primary hover:bg-surface-page"
          }`}
        >
          Đăng nhập mô phỏng
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "sign-up"}
          onClick={() => setActiveTab("sign-up")}
          className={`flex-1 min-h-[44px] rounded-control px-4 py-2 text-sm font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring ${
            activeTab === "sign-up"
              ? "bg-action-primary text-action-primary-text font-semibold shadow-xs"
              : "text-text-secondary hover:text-text-primary hover:bg-surface-page"
          }`}
        >
          Đăng ký mô phỏng
        </button>
      </div>

      {activeTab === "sign-in" ? (
        <div className="space-y-4">
          <div className="text-sm font-medium text-text-primary">
            Chọn tài khoản mẫu:
          </div>

          <div className="space-y-3" role="list">
            {ACCOUNTS.map((acc) => (
              <button
                key={acc.id}
                type="button"
                onClick={() => handleSelectAccount(acc.id)}
                className="w-full text-left flex flex-col gap-2 rounded-card border border-border-subtle bg-surface-default p-4 transition-colors hover:border-action-primary hover:bg-surface-selected focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring focus-visible:ring-offset-2 min-h-[44px] cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-text-primary text-base">
                    {acc.name}
                  </span>
                  <Badge tone={roleTone(acc.role)}>
                    {roleLabel(acc.role)}
                  </Badge>
                </div>
                <p className="text-xs text-text-secondary leading-relaxed">
                  {roleDescription(acc.role, acc.contractorId)}
                </p>
                <div className="text-[11px] font-mono text-text-secondary">
                  Mã tài khoản: {acc.id}
                </div>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <form onSubmit={handleMockRegister} className="space-y-5 rounded-card border border-border-subtle bg-surface-default p-6">
          <div className="space-y-1">
            <h3 className="font-semibold text-text-primary text-base">
              Đăng ký tài khoản khách hàng mới (mô phỏng)
            </h3>
            <p className="text-xs text-text-secondary leading-relaxed">
              Hệ thống demo không lưu trữ cơ sở dữ liệu tài khoản thật. Đăng ký mô phỏng sẽ đưa bạn vào vai khách hàng mẫu để trải nghiệm tính năng yêu thích và xác thực.
            </p>
          </div>

          <FormField
            label="Họ và tên hiển thị (mô phỏng)"
            htmlFor="mock-name-input"
            optional
            helper="Tên này dùng cho mục đích trình diễn giao diện."
          >
            <input
              id="mock-name-input"
              type="text"
              value={mockCustomerName}
              onChange={(e) => setMockCustomerName(e.target.value)}
              placeholder="Ví dụ: Nguyễn Văn Khách"
              className="w-full min-h-[44px] rounded-control border border-border-control bg-surface-default px-3 py-2 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring focus-visible:ring-offset-2"
            />
          </FormField>

          <Button type="submit" variant="primary" className="w-full min-h-[44px]">
            Đăng ký &amp; trải nghiệm vai trò Khách hàng
          </Button>
        </form>
      )}

      {/* Cancel action */}
      <div className="pt-2 text-center">
        <Link
          href="/contractors"
          className="inline-flex min-h-[44px] items-center justify-center text-sm font-medium text-action-primary hover:text-action-primary-hover hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring rounded-control px-3"
        >
          Tiếp tục xem công khai
        </Link>
      </div>
    </div>
  );
}
