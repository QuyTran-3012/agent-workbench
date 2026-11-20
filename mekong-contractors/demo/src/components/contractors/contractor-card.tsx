"use client";

import * as React from "react";
import Link from "next/link";
import type { Contractor } from "@/lib/types";
import { Badge } from "@/components/ui/badge";
import { FavoriteButton } from "./favorite-button";

export interface ContractorCardProps {
  contractor: Contractor;
}

export function ContractorCard({ contractor }: ContractorCardProps) {
  return (
    <article className="flex flex-col justify-between rounded-card border border-border-subtle bg-surface-default p-5 shadow-xs transition-colors hover:border-action-primary">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Admin approval badge (distinct from publication & verification badges) */}
          <Badge tone="info">Nhà thầu được Admin duyệt</Badge>
          <span className="text-xs font-medium text-text-secondary">
            Khu vực: <strong className="text-text-primary">{contractor.area}</strong>
          </span>
        </div>

        <h3 className="mt-3 text-xl font-bold text-text-primary">
          <Link
            href={`/contractors/${contractor.id}`}
            className="hover:text-action-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring rounded-control"
          >
            {contractor.name}
          </Link>
        </h3>

        <p className="mt-2 text-sm leading-relaxed text-text-secondary">
          {contractor.summary}
        </p>

        {contractor.services.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-1.5">
            {contractor.services.map((service) => (
              <Badge key={service} tone="neutral">
                {service}
              </Badge>
            ))}
          </div>
        )}
      </div>

      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border-subtle pt-4">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/contractors/${contractor.id}`}
            className="inline-flex min-h-[44px] items-center justify-center rounded-control bg-action-primary px-4 py-2 text-sm font-medium text-action-primary-text transition-colors hover:bg-action-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring focus-visible:ring-offset-2"
          >
            Xem hồ sơ
          </Link>
          <FavoriteButton contractorId={contractor.id} />
        </div>

        <div className="flex items-center gap-2 text-sm">
          <a
            href={`tel:${contractor.phone}`}
            className="inline-flex min-h-[44px] items-center justify-center rounded-control px-3 py-2 text-text-primary hover:text-action-primary hover:bg-surface-page focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring focus-visible:ring-offset-2"
            title={`Gọi ${contractor.phone}`}
          >
            Gọi: {contractor.phone}
          </a>
        </div>
      </div>
    </article>
  );
}
