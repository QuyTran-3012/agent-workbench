"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";

export interface ContractorFiltersProps {
  query: string;
  onQueryChange: (query: string) => void;
  area: string;
  onAreaChange: (area: string) => void;
  service: string;
  onServiceChange: (service: string) => void;
  areaOptions: string[];
  serviceOptions: string[];
  onReset: () => void;
}

export function ContractorFilters({
  query,
  onQueryChange,
  area,
  onAreaChange,
  service,
  onServiceChange,
  areaOptions,
  serviceOptions,
  onReset,
}: ContractorFiltersProps) {
  const hasActiveFilters = Boolean(query || area || service);

  return (
    <section
      aria-label="Bộ lọc tìm kiếm nhà thầu"
      className="rounded-card border border-border-subtle bg-surface-default p-4 shadow-xs"
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Search query input */}
        <div>
          <label
            htmlFor="contractor-search"
            className="mb-1.5 block text-xs font-semibold text-text-secondary"
          >
            Từ khóa tìm kiếm
          </label>
          <input
            id="contractor-search"
            type="search"
            placeholder="Tên nhà thầu, tóm tắt..."
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            className="w-full min-h-[44px] rounded-control border border-border-control bg-surface-default px-3 py-2 text-sm text-text-primary placeholder:text-text-secondary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring focus-visible:ring-offset-2"
          />
        </div>

        {/* Area dropdown */}
        <div>
          <label
            htmlFor="contractor-area"
            className="mb-1.5 block text-xs font-semibold text-text-secondary"
          >
            Khu vực
          </label>
          <select
            id="contractor-area"
            value={area}
            onChange={(e) => onAreaChange(e.target.value)}
            className="w-full min-h-[44px] cursor-pointer rounded-control border border-border-control bg-surface-default px-3 py-2 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring focus-visible:ring-offset-2"
          >
            <option value="">Tất cả khu vực</option>
            {areaOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>

        {/* Service dropdown */}
        <div>
          <label
            htmlFor="contractor-service"
            className="mb-1.5 block text-xs font-semibold text-text-secondary"
          >
            Dịch vụ
          </label>
          <select
            id="contractor-service"
            value={service}
            onChange={(e) => onServiceChange(e.target.value)}
            className="w-full min-h-[44px] cursor-pointer rounded-control border border-border-control bg-surface-default px-3 py-2 text-sm text-text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action-focus-ring focus-visible:ring-offset-2"
          >
            <option value="">Tất cả dịch vụ</option>
            {serviceOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </div>

        {/* Reset button */}
        <div className="flex items-end">
          {hasActiveFilters ? (
            <Button
              type="button"
              variant="ghost"
              onClick={onReset}
              className="w-full min-h-[44px] text-sm text-text-secondary hover:text-text-primary"
            >
              Xóa bộ lọc
            </Button>
          ) : (
            <div className="hidden lg:block text-xs text-text-secondary p-2">
              Lọc theo tiêu chí để thu hẹp kết quả
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
