import * as React from "react";
import { SignInForm } from "@/components/auth/sign-in-form";
import { Skeleton } from "@/components/ui/skeleton";

export default function SignInPage() {
  return (
    <div className="py-8 space-y-6">
      <div className="text-center space-y-2">
        <h1 className="text-2xl font-bold tracking-tight text-text-primary sm:text-3xl">
          Đăng nhập mô phỏng
        </h1>
        <p className="text-sm text-text-secondary max-w-md mx-auto">
          Chọn tài khoản mẫu để trải nghiệm đầy đủ các tính năng của nền tảng Nhà Thầu Miền Tây.
        </p>
      </div>

      <React.Suspense
        fallback={
          <div className="mx-auto max-w-xl space-y-4">
            <Skeleton className="h-20 w-full rounded-card" />
            <Skeleton className="h-64 w-full rounded-card" />
          </div>
        }
      >
        <SignInForm />
      </React.Suspense>
    </div>
  );
}
