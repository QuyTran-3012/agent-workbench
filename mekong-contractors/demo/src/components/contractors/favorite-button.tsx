"use client";

import * as React from "react";
import Link from "next/link";
import { useDemo } from "@/lib/demo-provider";
import { addFavorite, removeFavorite } from "@/lib/actions";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

export interface FavoriteButtonProps {
  contractorId: string;
  className?: string;
}

function HeartIcon({ filled = false }: { filled?: boolean }) {
  if (filled) {
    return (
      <svg
        className="size-5 text-action-primary"
        viewBox="0 0 24 24"
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
      </svg>
    );
  }
  return (
    <svg
      className="size-5"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
      />
    </svg>
  );
}

export function FavoriteButton({
  contractorId,
  className,
}: FavoriteButtonProps) {
  const { account, state, update } = useDemo();

  // If visitor is not signed in: render link to /sign-in?returnTo=/contractors/<id>
  // Does NOT save anything by itself!
  if (!account) {
    return (
      <Link
        href={`/sign-in?returnTo=/contractors/${contractorId}`}
        className={cn(
          "inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-2 rounded-control border border-border-control bg-surface-default px-4 py-2 text-sm font-medium text-text-primary transition-colors hover:bg-surface-page hover:border-action-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring focus-visible:ring-offset-2",
          className
        )}
      >
        <HeartIcon filled={false} />
        <span>Lưu yêu thích</span>
      </Link>
    );
  }

  // If role is contractor or admin: hide the button completely
  if (account.role !== "customer") {
    return null;
  }

  const favorites = state.favoritesByAccount[account.id] ?? [];
  const isFavorited = favorites.includes(contractorId);

  const handleToggle = () => {
    update((prev) => {
      const result = isFavorited
        ? removeFavorite(prev, account.id, contractorId)
        : addFavorite(prev, account.id, contractorId);

      return result.ok ? result.state : prev;
    });
  };

  return (
    <Button
      type="button"
      variant="secondary"
      onClick={handleToggle}
      className={cn(
        "min-h-[44px] text-sm",
        isFavorited &&
          "border-action-primary bg-surface-selected text-action-primary hover:bg-surface-selected/80",
        className
      )}
    >
      <HeartIcon filled={isFavorited} />
      <span>{isFavorited ? "Đã lưu yêu thích" : "Lưu yêu thích"}</span>
    </Button>
  );
}
