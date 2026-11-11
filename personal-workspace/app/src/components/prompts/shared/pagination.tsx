import Link from "next/link"
import { ChevronLeft, ChevronRight } from "lucide-react"
import { buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export function PaginationControl({
  currentPage,
  pageSize,
  totalItems,
  baseUrl,
  searchParamsRecord,
  isVi,
}: {
  currentPage: number
  pageSize: number
  totalItems: number
  baseUrl: string
  searchParamsRecord: Record<string, string | undefined>
  isVi: boolean
}) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize))
  const hasPrev = currentPage > 1
  const hasNext = currentPage < totalPages

  const buildUrl = (page: number) => {
    const params = new URLSearchParams()
    for (const [k, v] of Object.entries(searchParamsRecord)) {
      if (v !== undefined && v !== "" && k !== "page") {
        params.set(k, v)
      }
    }
    params.set("page", String(page))
    params.set("limit", String(pageSize))
    return `${baseUrl}?${params.toString()}`
  }

  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-4 py-4 text-sm text-muted-foreground border-t">
      <div>
        {isVi ? (
          <>
            Hiển thị mục{" "}
            <span className="font-semibold text-foreground">
              {totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1}
            </span>{" "}
            -{" "}
            <span className="font-semibold text-foreground">
              {Math.min(currentPage * pageSize, totalItems)}
            </span>{" "}
            trên tổng số{" "}
            <span className="font-semibold text-foreground">{totalItems}</span>
          </>
        ) : (
          <>
            Showing{" "}
            <span className="font-semibold text-foreground">
              {totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1}
            </span>{" "}
            to{" "}
            <span className="font-semibold text-foreground">
              {Math.min(currentPage * pageSize, totalItems)}
            </span>{" "}
            of{" "}
            <span className="font-semibold text-foreground">{totalItems}</span>{" "}
            results
          </>
        )}
      </div>

      <div className="flex items-center space-x-2">
        <span className="text-xs">
          {isVi
            ? `Trang ${currentPage} / ${totalPages}`
            : `Page ${currentPage} of ${totalPages}`}
        </span>

        {hasPrev ? (
          <Link
            href={buildUrl(currentPage - 1)}
            scroll={false}
            className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
            aria-label={isVi ? "Trang trước" : "Previous page"}
          >
            <ChevronLeft className="h-4 w-4 mr-1" />
            {isVi ? "Trước" : "Previous"}
          </Link>
        ) : (
          <span
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "opacity-50 pointer-events-none"
            )}
          >
            <ChevronLeft className="h-4 w-4 mr-1" />
            {isVi ? "Trước" : "Previous"}
          </span>
        )}

        {hasNext ? (
          <Link
            href={buildUrl(currentPage + 1)}
            scroll={false}
            className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
            aria-label={isVi ? "Trang sau" : "Next page"}
          >
            {isVi ? "Sau" : "Next"}
            <ChevronRight className="h-4 w-4 ml-1" />
          </Link>
        ) : (
          <span
            className={cn(
              buttonVariants({ variant: "outline", size: "sm" }),
              "opacity-50 pointer-events-none"
            )}
          >
            {isVi ? "Sau" : "Next"}
            <ChevronRight className="h-4 w-4 ml-1" />
          </span>
        )}
      </div>
    </div>
  )
}
