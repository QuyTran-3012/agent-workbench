"use client";

import * as React from "react";
import { useDemo } from "@/lib/demo-provider";
import { filterContractors, publicContractors } from "@/lib/queries";
import { ContractorCard } from "@/components/contractors/contractor-card";
import { ContractorFilters } from "@/components/contractors/contractor-filters";
import { EmptyState } from "@/components/ui/empty-state";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";

export default function ContractorsPage() {
  const { state, ready } = useDemo();

  const [query, setQuery] = React.useState("");
  const [area, setArea] = React.useState("");
  const [service, setService] = React.useState("");

  const allApproved = React.useMemo(
    () => publicContractors(state),
    [state]
  );

  const areaOptions = React.useMemo(() => {
    const set = new Set<string>();
    for (const c of allApproved) {
      if (c.area) set.add(c.area);
    }
    return Array.from(set).sort();
  }, [allApproved]);

  const serviceOptions = React.useMemo(() => {
    const set = new Set<string>();
    for (const c of allApproved) {
      for (const s of c.services) {
        if (s) set.add(s);
      }
    }
    return Array.from(set).sort();
  }, [allApproved]);

  const filtered = React.useMemo(
    () => filterContractors(allApproved, { query, area, service }),
    [allApproved, query, area, service]
  );

  const handleResetFilters = () => {
    setQuery("");
    setArea("");
    setService("");
  };

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold tracking-tight text-text-primary sm:text-3xl">
          Danh Sách Nhà Thầu Miền Tây
        </h1>
        <p className="mt-1.5 text-sm text-text-secondary sm:text-base">
          Tìm kiếm và liên hệ trực tiếp với các nhà thầu xây dựng uy tín đã được xác thực tại khu vực Đồng bằng sông Cửu Long.
        </p>
      </header>

      {/* Filters */}
      <ContractorFilters
        query={query}
        onQueryChange={setQuery}
        area={area}
        onAreaChange={setArea}
        service={service}
        onServiceChange={setService}
        areaOptions={areaOptions}
        serviceOptions={serviceOptions}
        onReset={handleResetFilters}
      />

      {/* Content states */}
      {!ready ? (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-64 rounded-card" />
          <Skeleton className="h-64 rounded-card" />
          <Skeleton className="h-64 rounded-card" />
        </div>
      ) : allApproved.length === 0 ? (
        <EmptyState
          title="Chưa có nhà thầu nào được duyệt"
          description="Hiện tại chưa có hồ sơ nhà thầu nào ở trạng thái đã phê duyệt trên hệ thống."
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="Không tìm thấy nhà thầu phù hợp"
          description="Không có nhà thầu nào khớp với từ khóa tìm kiếm hoặc các tiêu chí khu vực, dịch vụ bạn đã chọn."
          action={
            <Button
              type="button"
              variant="secondary"
              onClick={handleResetFilters}
              className="min-h-[44px]"
            >
              Xóa tiêu chí lọc
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((contractor) => (
            <ContractorCard key={contractor.id} contractor={contractor} />
          ))}
        </div>
      )}
    </div>
  );
}
