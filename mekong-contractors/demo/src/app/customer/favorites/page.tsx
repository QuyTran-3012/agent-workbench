"use client";

import * as React from "react";
import Link from "next/link";
import { useDemo } from "@/lib/demo-provider";
import { favoritesOf } from "@/lib/queries";
import { removeFavorite } from "@/lib/actions";
import { RequireAccount } from "@/components/auth/require-account";
import { Badge } from "@/components/ui/badge";
import { Banner } from "@/components/ui/banner";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

function FavoritesContent() {
  const { account, state, update } = useDemo();
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  if (!account) {
    return null;
  }

  // Favorites are strictly private to the current account
  const favorites = favoritesOf(state, account.id);

  const handleRemove = (contractorId: string) => {
    setErrorMessage(null);
    update((prev) => {
      const res = removeFavorite(prev, account.id, contractorId);
      if (!res.ok) {
        setErrorMessage(res.message);
        return prev;
      }
      return res.state;
    });
  };

  return (
    <div className="space-y-6 py-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight text-text-primary sm:text-3xl">
          Nhà thầu yêu thích
        </h1>
        <p className="text-sm text-text-secondary">
          Danh sách nhà thầu do bạn lưu để theo dõi và liên hệ thuận tiện.
        </p>
      </div>

      {errorMessage && (
        <Banner tone="danger" title="Lỗi thao tác">
          {errorMessage}
        </Banner>
      )}

      {favorites.length === 0 ? (
        <EmptyState
          title="Chưa có nhà thầu yêu thích"
          description="Bạn chưa lưu nhà thầu nào vào danh sách yêu thích cá nhân."
          action={
            <Link
              href="/contractors"
              className="inline-flex min-h-[44px] items-center justify-center rounded-control bg-action-primary px-5 py-2.5 text-sm font-medium text-action-primary-text transition-colors hover:bg-action-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring focus-visible:ring-offset-2"
            >
              Khám phá danh sách nhà thầu
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {favorites.map(({ contractor, available }) => (
            <div
              key={contractor.id}
              className="flex flex-col justify-between gap-4 rounded-card border border-border-subtle bg-surface-default p-5 shadow-xs"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-lg font-bold text-text-primary">
                      {contractor.name}
                    </h3>
                    <div className="mt-1 flex items-center gap-2 text-xs text-text-secondary">
                      <span>Khu vực: <strong>{contractor.area}</strong></span>
                    </div>
                  </div>

                  {!available ? (
                    <Badge tone="danger">Không còn khả dụng</Badge>
                  ) : (
                    <Badge tone="success">Đang hoạt động</Badge>
                  )}
                </div>

                <p className="text-sm text-text-secondary leading-relaxed line-clamp-2">
                  {contractor.summary}
                </p>

                {contractor.services && contractor.services.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {contractor.services.map((service) => (
                      <span
                        key={service}
                        className="rounded-control bg-surface-page px-2 py-0.5 text-xs text-text-secondary"
                      >
                        {service}
                      </span>
                    ))}
                  </div>
                )}

                {!available && (
                  <div className="rounded-control bg-status-danger-bg p-3 text-xs text-status-danger-text">
                    Nhà thầu này hiện đang tạm ngưng hoặc không còn khả dụng trên hệ thống. Hồ sơ công khai không thể truy cập.
                  </div>
                )}
              </div>

              {/* Actions footer */}
              <div className="flex items-center justify-between gap-3 border-t border-border-subtle pt-3">
                <div>
                  {available ? (
                    <Link
                      href={`/contractors/${contractor.id}`}
                      className="inline-flex min-h-[44px] items-center text-sm font-medium text-action-primary hover:text-action-primary-hover hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring rounded-control px-2"
                    >
                      Xem hồ sơ →
                    </Link>
                  ) : (
                    <span className="text-xs text-text-secondary italic">
                      Không thể xem hồ sơ
                    </span>
                  )}
                </div>

                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => handleRemove(contractor.id)}
                  className="min-h-[44px] text-xs text-action-destructive hover:bg-status-danger-bg hover:text-action-destructive-hover"
                >
                  Bỏ lưu
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function CustomerFavoritesPage() {
  return (
    <RequireAccount roles={["customer"]}>
      <FavoritesContent />
    </RequireAccount>
  );
}
