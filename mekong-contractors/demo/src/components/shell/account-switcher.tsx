"use client";

import * as React from "react";
import { ACCOUNTS } from "@/data/seed";
import { useDemo } from "@/lib/demo-provider";
import { cn } from "@/lib/cn";

export interface AccountSwitcherProps {
  className?: string;
}

export function AccountSwitcher({ className }: AccountSwitcherProps) {
  const { account, signIn, signOut, state } = useDemo();

  const handleChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const value = e.target.value;
    if (!value) {
      signOut();
    } else {
      signIn(value);
    }
  };

  return (
    <div className={cn("inline-flex items-center gap-2", className)}>
      <label htmlFor="demo-account-switcher" className="sr-only">
        Chọn vai trò mô phỏng
      </label>
      <select
        id="demo-account-switcher"
        aria-label="Chọn vai trò mô phỏng"
        value={account?.id ?? ""}
        onChange={handleChange}
        className="min-h-[44px] cursor-pointer rounded-control border border-border-control bg-surface-default px-3 py-2 text-sm text-text-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring focus-visible:ring-offset-2"
      >
        <option value="">Khách vãng lai (Chưa đăng nhập)</option>
        <optgroup label="Khách hàng">
          {ACCOUNTS.filter((a) => a.role === "customer").map((a) => (
            <option key={a.id} value={a.id}>
              {a.name} (Khách hàng)
            </option>
          ))}
        </optgroup>
        <optgroup label="Nhà thầu">
          {ACCOUNTS.filter((a) => a.role === "contractor").map((a) => (
            <option key={a.id} value={a.id}>
              {a.name} (Nhà thầu{state.contractors.find((c) => c.id === a.contractorId)?.approval === "pending" ? " - Chờ duyệt" : ""})
            </option>
          ))}
        </optgroup>
        <optgroup label="Quản trị">
          {ACCOUNTS.filter((a) => a.role === "admin").map((a) => (
            <option key={a.id} value={a.id}>
              {a.name} (Admin)
            </option>
          ))}
        </optgroup>
      </select>
    </div>
  );
}
